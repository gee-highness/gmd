// src/lib/fly/npc/gait.ts
// Taken from the owner's own v_me project (src/app/performer/gait.ts).
/**
 * Footstep planner: where each foot is, so walking never slides.
 *
 * A foot in stance stays exactly where it landed while the body moves over it. A foot in swing travels
 * in an arc to the spot it will land on, worked out from the body's speed and direction, so it touches
 * down at the right place at the right moment. The gait phase is driven by distance walked (not time),
 * so a faster walk takes longer steps at a higher cadence, as people do.
 * When the body stops or turns on the spot, feet that are out of place take small steps back under the hips.
 */

export interface V2 { x: number; z: number }

interface Swing { from: V2; to: V2; u: number; qStart: number; timed: boolean }
interface Foot { plant: V2; swing: Swing | null; side: 1 | -1 }

export interface FootPose {
  x: number;
  z: number;
  /** Height of the ankle above the floor. */
  y: number;
  /** Extra toe-up pitch (radians) for heel strike and toe-off. */
  pitch: number;
  /** 0..1 swing progress, or -1 when planted. */
  swing: number;
}

export interface GaitParams {
  /** Length of one step (m). */
  step: number;
  /** Half the distance between the feet (m). */
  halfWidth: number;
  /** Ankle height when standing (m). */
  ankle: number;
}

const smooth = (u: number) => u * u * (3 - 2 * u);

export class Gait {
  private feet: Foot[] = [];
  /** Gait phase in strides (one stride = two steps). Left foot lands at 0, right at 0.5. */
  private phase = 0.3;
  private moving = false;
  private speedAvg = 0;
  private lastRoot: V2 | null = null;
  /** Steps taken (landings) since `resetCount()`. */
  landings = 0;
  /** How much the footstep IK drives the legs (0 = animation as authored). */
  weight = 0;
  /** Keep the IK on while standing too (planted feet); off lets authored leg animation through. */
  grounded = true;

  constructor(public p: GaitParams) {}

  reset(root: V2, facing: number): void {
    const r = this.right(facing);
    this.feet = ([1, -1] as const).map((side) => ({
      side,
      plant: { x: root.x - r.x * side * this.p.halfWidth, z: root.z - r.z * side * this.p.halfWidth },
      swing: null,
    }));
    this.phase = 0.3;
    this.moving = false;
    this.lastRoot = { ...root };
    this.landings = 0;
    this.weight = 0;
  }

  resetCount(): void {
    this.landings = 0;
  }

  /** Avatar's right-hand direction for a facing (0 = +Z). */
  private right(facing: number): V2 {
    return { x: -Math.cos(facing), z: Math.sin(facing) };
  }

  /** Where a foot stands when the avatar stands still (side 1 = left). */
  neutral(root: V2, facing: number, side: number): V2 {
    const r = this.right(facing);
    return { x: root.x - r.x * side * this.p.halfWidth, z: root.z - r.z * side * this.p.halfWidth };
  }

  /** True while any foot is in the air or out of place, i.e. the IK must hold the legs. */
  get busy(): boolean {
    return this.moving || this.feet.some((f) => f.swing);
  }

  update(root: V2, facing: number, run: boolean, dt: number): void {
    if (!this.feet.length || !this.lastRoot) this.reset(root, facing);
    const dx = root.x - this.lastRoot!.x;
    const dz = root.z - this.lastRoot!.z;
    const dist = Math.hypot(dx, dz);
    this.lastRoot = { ...root };
    const speed = dt > 0 ? dist / dt : 0;
    const nowMoving = speed > 0.15 && dist < 1; // a jump of a metre or more is a teleport, not a step
    if (dist >= 1) {
      this.reset(root, facing);
      return;
    }
    const stance = run ? 0.42 : 0.62;
    // slower walking takes shorter steps; faster takes longer ones (and a run lengthens them more)
    this.speedAvg += (speed - this.speedAvg) * Math.min(1, dt * 6);
    const stride = 2 * this.p.step * (run ? 1.5 : 1) * Math.max(0.42, Math.min(1.15, 0.4 + (0.6 * this.speedAvg) / 1.2));
    const dir: V2 = dist > 1e-5 ? { x: dx / dist, z: dz / dist } : { x: Math.sin(facing), z: Math.cos(facing) };

    if (nowMoving && !this.moving) {
      // start with the foot that is further back, so the first step is natural
      const n = this.feet.map((f) => (f.plant.x - root.x) * dir.x + (f.plant.z - root.z) * dir.z);
      this.phase = n[0] <= n[1] ? 0.5 + 0.3 : 0.3; // the foot further back swings first
    }
    this.moving = nowMoving;

    if (this.moving) {
      this.phase += dist / stride;
      for (const f of this.feet) {
        const q = (((this.phase + (f.side === 1 ? 0 : 0.5)) % 1) + 1) % 1;
        const inSwing = q >= stance;
        if (inSwing) {
          // land ahead of the hips by half the stance length, at the moment the swing ends
          const left = (1 - q) * stride;
          const land = { x: root.x + dir.x * (left + stance * stride * 0.5), z: root.z + dir.z * (left + stance * stride * 0.5) };
          const r = this.right(Math.atan2(dir.x, dir.z));
          const to = { x: land.x - r.x * f.side * this.p.halfWidth, z: land.z - r.z * f.side * this.p.halfWidth };
          if (!f.swing || f.swing.timed) f.swing = { from: { ...f.plant }, to, u: 0, qStart: Math.max(stance, q), timed: false };
          f.swing.to = to;
          f.swing.u = Math.min(1, (q - f.swing.qStart) / Math.max(1e-3, 1 - f.swing.qStart));
        } else if (f.swing && !f.swing.timed) {
          f.plant = { ...f.swing.to };
          f.swing = null;
          this.landings++;
        }
      }
    } else {
      // standing: finish any step, then bring feet that are out of place back under the hips, one at a time
      for (const f of this.feet) {
        if (!f.swing) continue;
        const to = this.neutral(root, facing, f.side);
        if (!f.swing.timed) f.swing = { from: this.footXZ(f), to, u: 0, qStart: 0, timed: true };
        f.swing.to = to;
        f.swing.u = Math.min(1, f.swing.u + dt / 0.3);
        if (f.swing.u >= 1) {
          f.plant = { ...to };
          f.swing = null;
          this.landings++;
        }
      }
      if (!this.feet.some((f) => f.swing)) {
        const off = this.feet.map((f) => {
          const n = this.neutral(root, facing, f.side);
          return Math.hypot(f.plant.x - n.x, f.plant.z - n.z);
        });
        const worst = off[0] >= off[1] ? 0 : 1;
        if (off[worst] > 0.1) {
          const f = this.feet[worst];
          f.swing = { from: { ...f.plant }, to: this.neutral(root, facing, f.side), u: 0, qStart: 0, timed: true };
        }
      }
    }
    // the IK holds the legs while stepping and lets go once both feet are back in place
    // feet stay grounded all the time: standing sways bend the knees instead of sliding the feet
    const target = this.grounded || this.busy ? 1 : 0;
    this.weight += (target - this.weight) * Math.min(1, dt * (target ? 14 : 5));
  }

  private footXZ(f: Foot): V2 {
    if (!f.swing) return { ...f.plant };
    const k = smooth(f.swing.u);
    return { x: f.swing.from.x + (f.swing.to.x - f.swing.from.x) * k, z: f.swing.from.z + (f.swing.to.z - f.swing.from.z) * k };
  }

  /** Both feet (left first) for this frame. */
  feetPose(run = false): FootPose[] {
    const lift = run ? 0.16 : 0.085;
    return this.feet.map((f) => {
      const p = this.footXZ(f);
      if (!f.swing) return { ...p, y: this.p.ankle, pitch: 0, swing: -1 };
      const u = f.swing.u;
      const len = Math.hypot(f.swing.to.x - f.swing.from.x, f.swing.to.z - f.swing.from.z);
      const h = lift * Math.min(1, len / 0.25 + 0.3); // small shuffles barely lift the foot
      // toe-off at the start of the swing, heel strike (toes up) at the end
      const pitch = u < 0.35 ? -0.35 * Math.sin((u / 0.35) * Math.PI) : 0.22 * Math.sin(((u - 0.35) / 0.65) * Math.PI) * (u > 0.85 ? (1 - u) / 0.15 : 1);
      return { ...p, y: this.p.ankle + h * Math.sin(Math.PI * u), pitch: pitch * Math.min(1, len / 0.3), swing: u };
    });
  }

  /** The gait phase (strides), for syncing the arm swing and torso with the steps. */
  get strides(): number {
    return this.phase;
  }
}
