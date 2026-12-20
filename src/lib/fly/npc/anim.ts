// src/lib/fly/npc/anim.ts
// Walking and standing for the game's people, after the owner's v_me avatars: a footstep planner (gait.ts) so feet plant and
// never slide, two-joint leg IK (leg-rig.ts), arms and chest moving against the legs, and a living idle (breathing, sway,
// weight shifts, looking round). Every turn is worked out from where the bones are, never from their own axes, so it is right
// whichever way the person, the room or the world is turned.
import type * as T from 'three';
import { Gait } from './gait';

type Three = typeof import('three');
export interface Mover {
	/** `x`, `z`: where the person is on their own floor, metres; `facing`: 0 = +z, growing toward +x. */
	update(dt: number, t: number, x: number, z: number, facing: number, run: boolean): void;
}

const NAMES = ['Hip', 'Waist', 'Spine01', 'Spine02', 'NeckTwist01', 'Head', 'L_Clavicle', 'R_Clavicle', 'L_Upperarm', 'R_Upperarm', 'L_Forearm', 'R_Forearm', 'L_Thigh', 'R_Thigh', 'L_Calf', 'R_Calf', 'L_Foot', 'R_Foot'] as const;
type Name = (typeof NAMES)[number];

/** `holder` faces +z, its origin between the feet on the floor. Its bones are found by name (CC_Base_*). */
export function createMover(THREE: Three, holder: T.Object3D, seed = 1): Mover {
	const bones = new Map<Name, T.Object3D>(), rest = new Map<Name, T.Quaternion>();
	for (const n of NAMES) { const b = holder.getObjectByName(`CC_Base_${n}`); if (b) { bones.set(n, b); rest.set(n, b.quaternion.clone()); } }
	const hip = bones.get('Hip'), hipRest = hip?.position.clone();
	const q = () => new THREE.Quaternion(), v = () => new THREE.Vector3();
	const world = (o: T.Object3D) => o.getWorldPosition(v());
	const local = (o: T.Object3D) => holder.worldToLocal(world(o));
	holder.updateMatrixWorld(true);

	const legs = (['L', 'R'] as const).map((s) => ({ up: bones.get(`${s}_Thigh`), lo: bones.get(`${s}_Calf`), foot: bones.get(`${s}_Foot`), flat: q() }));
	const complete = !!hip && legs.every((l) => l.up && l.lo && l.foot);
	let thigh = 0.42, shin = 0.42;
	const gait = new Gait({ step: 0.6, halfWidth: 0.09, ankle: 0.08 });
	if (complete) {
		const a = local(legs[0]!.up!), b = local(legs[0]!.lo!), c = local(legs[0]!.foot!), r = local(legs[1]!.up!);
		thigh = a.distanceTo(b); shin = b.distanceTo(c);
		/* the authored rest pose stands on tiptoe (heels about 10 cm up, sole 32 degrees off the floor): turn each foot flat, and plant the ankle only a sole's depth up */
			const flatten = c.y > 0.1;
			gait.p = { step: 0.72 * (thigh + shin), halfWidth: Math.max(0.05, (Math.abs(a.x - r.x) / 2) * 0.95), ankle: flatten ? 0.052 : Math.max(0.03, c.y) };
		const inv = holder.getWorldQuaternion(q()).invert();
		for (const l of legs) { l.flat.copy(inv).multiply(l.foot!.getWorldQuaternion(q())); if (flatten) l.flat.premultiply(q().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.565)); }
	}

	/** Turn a bone from its rest pose about one of the person's own axes (x = sideways, y = up, z = ahead). */
	const turn = (name: Name, x: number, y: number, z: number) => {
		const b = bones.get(name); if (!b) return;
		b.quaternion.copy(rest.get(name)!);
		const parent = b.parent!.getWorldQuaternion(q()).invert(), own = holder.getWorldQuaternion(q());
		const into = parent.multiply(own);
		for (const [ax, ay, az, angle] of [[1, 0, 0, x], [0, 1, 0, y], [0, 0, 1, z]] as const) if (angle) b.quaternion.premultiply(q().setFromAxisAngle(v().set(ax, ay, az).applyQuaternion(into), angle));
		b.updateMatrixWorld(true);
	};
	/** Point a bone so that its child lies along `to` (world). */
	const aim = (b: T.Object3D, child: T.Object3D, to: T.Vector3) => {
		const from = world(child).sub(world(b)); if (from.lengthSq() < 1e-8 || to.lengthSq() < 1e-8) return;
		const d = q().setFromUnitVectors(from.normalize(), to.clone().normalize());
		b.quaternion.copy(b.parent!.getWorldQuaternion(q()).invert().multiply(d.multiply(b.getWorldQuaternion(q()))));
		b.updateMatrixWorld(true);
	};
	let speed = 0, lx = 0, lz = 0, seen = false;

	return {
		update(dt, t, x, z, facing, run) {
			const moved = seen ? Math.hypot(x - lx, z - lz) : 0; lx = x; lz = z; seen = true;
			speed += ((dt > 0 && moved < 1 ? moved / dt : 0) - speed) * Math.min(1, dt * 8);
			gait.update({ x, z }, facing, run, dt);
			const walk = Math.min(1, speed / 1.2), still = 1 - walk, ph = gait.strides * Math.PI * 2, s = seed * 1.7;
			const breath = Math.sin(t * (run ? 3.4 : 1.5) + s), sway = Math.sin(t * 0.76 + s) * 0.6 + Math.sin(t * 0.31 + s * 2) * 0.4;
			const look = Math.sin(t * 0.86 + s) * 0.035 + Math.sin(t * 2.03 + s) * 0.02 + Math.max(0, Math.sin(t * 0.17 + s)) ** 8 * 0.5 * (seed % 2 ? 1 : -1);
			holder.updateMatrixWorld(true);

			/* body: the chest turns against the hips, leans into a run, and breathes */
			const swing = Math.cos(ph) * walk * (run ? 1.5 : 1);
			turn('Waist', (run ? 0.12 : 0.04) * walk, 0.07 * swing, 0.012 * sway * still);
			turn('Spine01', 0.012 * breath, 0.02 * swing, 0);
			turn('Spine02', 0.022 * breath, 0, 0);
			turn('NeckTwist01', 0, look * 0.4 * still - 0.03 * swing, 0);
			turn('Head', (0.025 * Math.sin(t * 1.1 + s) - 0.008 * breath) * still, look * still - 0.05 * swing, 0.02 * Math.sin(t * 0.69 + s) * still);
			turn('L_Clavicle', 0, 0, 0.014 * breath); turn('R_Clavicle', 0, 0, -0.014 * breath);
			/* arms swing fore and aft, each with the opposite leg */
			const arm = (run ? 0.75 : 0.38) * Math.cos(ph) * walk, bend = run ? 1.2 : 0.18, idle = 0.012 * breath * still;
			turn('L_Upperarm', arm, 0, idle); turn('R_Upperarm', -arm, 0, -idle);
			turn('L_Forearm', -(bend * walk + Math.max(0, -arm) * 0.5 + 0.04 * still), 0, 0); turn('R_Forearm', -(bend * walk + Math.max(0, arm) * 0.5 + 0.04 * still), 0, 0);

			if (!complete) return;
			/* legs: ankles go where the planner says, knees bend forward, hips dip just enough to reach */
			hip!.position.copy(hipRest!); hip!.quaternion.copy(rest.get('Hip')!); holder.updateMatrixWorld(true);
			const c = Math.cos(facing), sn = Math.sin(facing), feet = gait.feetPose(run);
			const targets = feet.map((f) => { const dx = f.x - x, dz = f.z - z; return v().set(dx * c - dz * sn, f.y, dx * sn + dz * c); });
			const reach = (thigh + shin) * 0.985;
			let drop = 0;
			legs.forEach((l, i) => { const h = local(l.up!), tg = targets[i]!, flat = Math.hypot(tg.x - h.x, tg.z - h.z); drop = Math.min(drop, Math.sqrt(Math.max(0, reach * reach - flat * flat)) - (h.y - tg.y)); });
			drop = Math.max(-0.24, drop) - 0.006 * still * (1 + breath) + 0.018 * Math.abs(Math.sin(ph)) * walk;
			const at = local(hip!); at.y += drop; at.x += 0.018 * sway * still;
			hip!.position.copy(hip!.parent!.worldToLocal(holder.localToWorld(at)));
			holder.updateMatrixWorld(true);
			const hq = holder.getWorldQuaternion(q()), ahead = v().set(0, 0, 1).applyQuaternion(hq), upW = v().set(0, 1, 0).applyQuaternion(hq), leftW = v().set(1, 0, 0).applyQuaternion(hq);
			legs.forEach((l, i) => {
				const target = holder.localToWorld(targets[i]!.clone()), hp = world(l.up!), d = target.clone().sub(hp), D = Math.min(reach, Math.max(0.05, d.length())), dir = d.normalize();
				const a = Math.acos(Math.max(-1, Math.min(1, (thigh * thigh + D * D - shin * shin) / (2 * thigh * D))));
				const pole = ahead.clone().addScaledVector(upW, 0.3); pole.addScaledVector(dir, -pole.dot(dir)).normalize();
				const knee = hp.clone().addScaledVector(dir.clone().multiplyScalar(Math.cos(a)).addScaledVector(pole, Math.sin(a)), thigh);
				aim(l.up!, l.lo!, knee.clone().sub(hp));
				aim(l.lo!, l.foot!, target.clone().sub(world(l.lo!)));
				const want = q().setFromAxisAngle(leftW, -feet[i]!.pitch).multiply(hq.clone().multiply(l.flat));
				l.foot!.quaternion.copy(l.foot!.parent!.getWorldQuaternion(q()).invert().multiply(want));
				l.foot!.updateMatrixWorld(true);
			});
		},
	};
}
