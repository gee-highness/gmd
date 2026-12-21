// Everything that happens around the ship: traffic control and hangars, contracts, the mining beam, missiles and
// countermeasures, the law, and the concourse you can step into. SpaceFlight feeds it each frame.
import type * as T from 'three';
import { createWorldLife } from './worldLife';
import { HALL_START, counterAt, hallStep, type Counter, type Spot } from '@/lib/fly/base/hall';
import { ZONE_M, call, hangar, newTower, watch, type Tower } from '@/lib/fly/game/control';
import { accept, offers, progress, type Job, type JobEvent } from '@/lib/fly/game/jobs';
import { newDrill, stepDrill, type Drill } from '@/lib/fly/game/mining';
import { LOSE_M, escape, fineFor, patrolsFor, payFine } from '@/lib/fly/game/law';
import { commitCrime, stars, type Crime } from '@/lib/fly/game/factions';
import { fooledBy, launch, stepMissile, type Missile } from '@/lib/fly/sim/missiles';
import { loadGame, logEvent, saveGame } from '@/lib/fly/game/store';
import type { Save } from '@/lib/fly/game/career';
import { SITES, type Site } from '@/lib/fly/worlds/sites';
import { heightAt } from '@/lib/fly/worlds/terrain';
import { PLACES } from '@/lib/fly/earth/places';
import { surfacePoint, surfaceOf, type SpaceState } from '@/lib/fly/sim/spaceflight';
import { ROSTER } from '@/lib/fly/ships/roster';
import type { Contact } from '@/lib/fly/sim/contacts';

export const ORE_PRICE = 6;
/** The Earth's launch docks are settlements too (tower, concourse, contracts), so the one scene treats them like any other port. */
const EARTH_DOCKS: Site[] = PLACES.filter((p) => p.id.endsWith('-dock')).map((p) => ({ id: p.id, name: p.name, body: 'Earth' as Site['body'], lat: p.lat, lon: p.lon, blurb: p.blurb, pop: 1_000_000 }));
const ALL_PORTS: Site[] = [...SITES, ...EARTH_DOCKS];
const MAG = 4, DECOYS = 12, PORT_SEE = 20_000;
type V3 = [number, number, number];
const C = (v: readonly number[]): V3 => [v[0]!, v[2]!, -v[1]!];

export interface OpsView {
	/** the Earth flight has no guns or mining beam */ earth?: boolean;
	place: string | null; range: number; tower: { name: string; phase: Tower['phase']; pad: number } | null;
	stars: number; fine: number; missiles: number; decoys: number; incoming: number;
	landed: boolean; drilling: boolean; drill: { heat: number; rock: number; hot: boolean }; ore: number;
	jobs: Job[]; offers: Job[]; canBoard: boolean; inHall: boolean; counter: Counter | null; credits: number;
}
export interface OpsCtx { s: SpaceState; landed: boolean; crashed: boolean; contacts: Contact[]; station: { name: string; rel: V3; docked: boolean } | null; foot: number }

export function createSpaceOps(d: { THREE: typeof T; scene: T.Scene; say(text: string): void; hit(from: V3, damage: number): void }) {
	const life = createWorldLife(d.THREE, d.scene);
	let tower: Tower | null = null, site: Site | null = null, range = Infinity, sitePos: V3 = [0, 0, 0];
	let shots: Missile[] = [], nextShot = 1, rack = MAG, decoys = DECOYS, patrolSeq = 0;
	let drill: Drill = newDrill(), drilling = false, rockAt = '', landedAt = '', inHall = false, you: Spot = HALL_START, scan = 0, patrolClock = 0, heatClock = 0, oreBuffer = 0;
	let cached: Save | null = null, cachedAt = -1e9;
	/* the save is read at most twice a second here, and straight after any change */
	const loadCached = (): Save | null => { const t = performance.now(); if (t - cachedAt > 500) { cachedAt = t; try { cached = loadGame(); } catch { cached = null; } } return cached; };
	let ctx: OpsCtx | null = null;
	const now = () => performance.now() / 1000 + 1_000_000;
	const edit = <R>(fn: (g: Save) => R): R | null => { try { const g = loadGame(), r = fn(g); saveGame(g); cachedAt = -1e9; return r; } catch { return null; } };
	const pay = (e: JobEvent) => edit((g) => { const r = progress(g.jobs ?? [], e); g.jobs = r.jobs; for (const j of r.paid) { g.credits += j.pay; g.earned += j.pay; logEvent('contract', j.id); d.say(`Contract done: ${j.title} · +${j.pay.toLocaleString()} cr`); } });
	const offence = (crime: Crime) => edit((g) => { if (g.flags.noHeat) return; const was = stars(g.wanted); commitCrime(g.wanted, g.rep, crime, 0.8); if (stars(g.wanted) > was) d.say(`Wanted level ${stars(g.wanted)}: the Authority has you on file`); });
	const here = () => (ctx?.station?.docked ? 'aegis-ring' : site && range < ZONE_M ? site.id : null);
	const nameOf = () => (ctx?.station?.docked ? ctx.station.name : site?.name ?? '');

	return {
		event: pay, offence,
		get inHall() { return inHall; },
		get you() { return you; },
		/** A hostile looses a missile at the ship. */
		incoming(from: V3, name: string) { shots.push(launch(nextShot++, from, [0, 0, 0], [-from[0], -from[1], -from[2]], Math.random() < 0.5 ? 'ir' : 'em', 'me')); d.say(`Missile from ${name}! = drops countermeasures`); },
		/** Countermeasures out: each missile rolls for whether it chases them instead. */
		decoy(back: T.Vector3) {
			if (decoys <= 0) { d.say('No countermeasures left'); return; }
			if (!loadCached()?.flags.unlimitedAmmo) decoys--; life.decoy(back); let off = 0;
			shots = shots.map((m) => { if (m.target !== 'me' || m.fooled) return m; const r = Math.hypot(...m.pos); const fooled = fooledBy(m.seeker, 'flare', r, Math.random()) || fooledBy(m.seeker, 'chaff', r, Math.random()); if (fooled) off++; return { ...m, fooled }; });
			d.say(off ? `${off} missile${off > 1 ? 's' : ''} gone after the decoys` : 'Flares and chaff away');
		},
		fire(target: Contact | undefined, nose: V3) {
			if (rack <= 0) { d.say('Missile rack empty: dock or land at a settlement'); return; }
			if (!loadCached()?.flags.unlimitedAmmo) rack--; shots.push(launch(nextShot++, [0, 0, 0], [0, 0, 0], nose, 'em', target?.locked ? target.id : '')); d.say(target?.locked ? `Missile away at ${target.ship.name}` : 'Missile away, unguided');
			if (target?.locked && !target.hostile) offence('assault');
		},
		/** A contact was destroyed, by guns or missile. */
		destroyed(c: Contact) { if (c.hostile) pay({ type: 'kill' }); else offence('piracy'); },

		call() { if (!tower) { d.say('No traffic control in range'); return; } const r = call(tower, now(), 1); tower = r.tower; d.say(r.say); },
		hangar() { if (!tower) return; const r = hangar(tower); tower = r.tower; d.say(r.say); },
		mine(on: boolean) { drilling = on; },
		accept(job: Job) { const err = edit((g) => { const r = accept(g.jobs ?? [], job); g.jobs = r.jobs; return r.error ?? null; }); d.say(err ?? `Contract taken: ${job.title}`); },
		drop(id: string) { edit((g) => { g.jobs = (g.jobs ?? []).filter((j) => j.id !== id); }); },
		loadCrate() { pay({ type: 'load' }); d.say('Crate stowed'); },
		sellOre() { edit((g) => { const kg = Math.floor(g.ore ?? 0); if (!kg) return; g.ore = 0; g.credits += kg * ORE_PRICE; g.earned += kg * ORE_PRICE; d.say(`Sold ${kg} kg of ore for ${(kg * ORE_PRICE).toLocaleString()} cr`); }); },
		payFine() { edit((g) => { const r = payFine(g.wanted, g.credits); g.credits = r.credits; d.say(r.error ?? `Fine paid: ${r.paid} cr. Your record is clear`); }); },
		rearm() { const cost = (MAG - rack) * 300 + (DECOYS - decoys) * 40; if (!cost) { d.say('Racks are full'); return; } edit((g) => { if (g.credits < cost) { d.say(`Rearming costs ${cost} cr`); return; } g.credits -= cost; rack = MAG; decoys = DECOYS; d.say(`Rearmed for ${cost} cr`); }); },

		enter() { if (!here()) { d.say('Dock, or land at a settlement, to go inside'); return false; } inHall = true; you = HALL_START; life.enterHall(); return true; },
		leave() { inHall = false; life.leaveHall(); },
		/** Where the concourse stands: well above the ground, in scene axes. */
		place(up: V3): V3 { const at: V3 = [up[0] * 3000, up[1] * 3000, up[2] * 3000]; life.placeHall(at[0], at[1], at[2]); return at; },
		walk(yaw: number, forward: number, side: number, dt: number) { you = hallStep(you, yaw, forward, side, dt); return you; },

		frame(c: OpsCtx, dt: number, t: number): { contacts: Contact[] } {
			ctx = c; const s = c.s; let contacts = c.contacts;
			const sf = s.ref === 'Sun' ? null : surfaceOf(s);
			if ((scan -= dt) <= 0) { // the nearest settlement on this world
				scan = 0.5; let best: Site | null = null, bd = PORT_SEE;
				for (const x of ALL_PORTS) { if (x.body !== s.ref) continue; const p = surfacePoint(s.ref, s.jd, x.lat, x.lon, 0), r = Math.hypot(p[0] - s.pos[0], p[1] - s.pos[1], p[2] - s.pos[2]); if (r < bd) { bd = r; best = x; } }
				if (best?.id !== site?.id) { site = best; tower = best ? newTower(best.id, best.name, now()) : c.station ? tower : null; if (tower && c.landed && bd < ZONE_M) tower = { ...tower, phase: 'down', pad: 1 }; /* already parked: nothing to answer for */ }
			}
			if (site) {
				const p = surfacePoint(s.ref, s.jd, site.lat, site.lon, heightAt(site.body, site.lat, site.lon));
				{ const pl = Math.hypot(p[0], p[1], p[2]) || 1, k = 1 - (c.foot - 0.3) / pl; /* the drawn ground hangs `foot` below the ship's origin (its gear stands on it): the pad goes there too, or you walk underneath it */ sitePos = [p[0] * k - s.pos[0], p[1] * k - s.pos[1], p[2] * k - s.pos[2]]; }
				const up = [p[0], p[1], p[2]] as V3, ul = Math.hypot(...up) || 1, u: V3 = [up[0] / ul, up[1] / ul, up[2] / ul];
				const height = sitePos[0] * u[0] + sitePos[1] * u[1] + sitePos[2] * u[2];
				range = Math.hypot(sitePos[0] - u[0] * height, sitePos[1] - u[1] * height, sitePos[2] - u[2] * height, sf ? sf.agl : 0);
				life.port(!inHall && range < 6000 ? new d.THREE.Vector3(...C(sitePos)) : null, new d.THREE.Vector3(...C(u)), tower?.phase === 'cleared' || tower?.phase === 'hangared');
				life.traffic(!inHall && range < 8000 ? new d.THREE.Vector3(...C(sitePos)) : null, new d.THREE.Vector3(...C(u)));
			} else {
				range = c.station ? Math.hypot(...c.station.rel) : Infinity; life.port(null, null, false);
				life.traffic(!inHall && c.station && range < 8000 ? new d.THREE.Vector3(...C(c.station.rel)) : null, new d.THREE.Vector3(0, 1, 0));
			}
			if (tower && site) {
				const w = watch(tower, now(), { range, landed: c.landed }); tower = w.tower; if (w.say) d.say(w.say); if (w.offence) offence('restricted-zone');
			}
			// a delivery is made by setting down at its settlement
			const down = c.landed && site && range < ZONE_M ? site.id : '';
			if (down && down !== landedAt) pay({ type: 'landed', site: down });
			landedAt = down;
			/* missiles, both ways */
			const kept: Missile[] = [];
			for (const m of shots) {
				let tgt = m.target === 'me' ? null : contacts.find((x) => x.id === m.target && x.hull > 0);
				if (m.target && m.target !== 'me' && !tgt) continue;
				/* unguided: it flies straight and goes off against whatever it meets */
				if (!m.target) tgt = contacts.find((x) => x.hull > 0 && Math.hypot(x.pos[0] - m.pos[0], x.pos[1] - m.pos[1], x.pos[2] - m.pos[2]) < 60 + Math.hypot(...m.vel) * dt);
				const r = !m.target && tgt ? { missile: null, hit: true } : stepMissile(m.target ? m : { ...m, fooled: true }, (tgt?.pos ?? [0, 0, 0]) as V3, (tgt ? tgt.vel : [0, 0, 0]) as V3, dt);
				if (!m.target && r.missile) r.missile = { ...r.missile, fooled: false };
				if (r.hit) {
					if (tgt) { const hull = Math.max(0, tgt.hull - 0.65); contacts = contacts.map((x) => (x.id === tgt.id ? { ...x, hull } : x)); d.say(hull <= 0 ? `${tgt.ship.name} destroyed` : `Missile hit on ${tgt.ship.name}`); if (hull <= 0) this.destroyed(tgt); }
					else { d.hit(m.pos, 140); d.say('Missile hit'); }
				} else if (r.missile) kept.push(r.missile);
			}
			shots = kept;
			life.missiles(inHall ? [] : shots.map((m) => ({ pos: new d.THREE.Vector3(...C(m.pos)), vel: new d.THREE.Vector3(...C(m.vel)) })));
			/* the law: patrols come looking; out of their sight the heat cools */
			const g = loadCached();
			if (g && stars(g.wanted) > 0 && !c.crashed) {
				const out = contacts.filter((x) => x.id.startsWith('patrol') && x.hull > 0);
				if (out.length < patrolsFor(g.wanted) && patrolClock <= 0) {
					patrolClock = 25; const a = Math.random() * Math.PI * 2, ship = ROSTER[(patrolSeq * 7) % ROSTER.length]!;
					contacts = [...contacts, { id: `patrol${patrolSeq++}`, ship: { ...ship, name: 'Authority patrol' }, pos: [Math.cos(a) * 6000, Math.sin(a) * 6000, 800] as V3, vel: [0, 0, 0] as V3, heat: 0.6, power: 0.6, hostile: true, hull: 1, lock: 0, locked: false }];
					d.say('Authority patrol: cut your engines and pay, or run');
				}
				/* patrols fly the way a player would: they burn toward you with a limited acceleration, brake so as to arrive matched on you rather than ram, then circle at a stand-off. Positions and velocities are relative to your ship. */
				contacts = contacts.map((x) => { if (!x.id.startsWith('patrol') || x.hull <= 0) return x; const r = Math.hypot(...x.pos); if (r < 1) return x; const aMax = 30 / (1 + 0.35 * x.ship.size), vMax = 220 - 20 * x.ship.size, STAND = 380;
					const dir: V3 = [-x.pos[0] / r, -x.pos[1] / r, -x.pos[2] / r], gap = r - STAND, vClose = gap > 0 ? Math.min(vMax, Math.sqrt(2 * aMax * 0.7 * gap)) : -Math.min(20, -gap * 0.2), side: V3 = [-x.pos[1] / r, x.pos[0] / r, 0], orbit = gap < 120 ? 16 : 0;
					const want: V3 = [dir[0] * vClose + side[0] * orbit, dir[1] * vClose + side[1] * orbit, dir[2] * vClose + side[2] * orbit], dv: V3 = [want[0] - x.vel[0], want[1] - x.vel[1], want[2] - x.vel[2]], dl = Math.hypot(...dv), cap = aMax * dt, k = dl > cap ? cap / dl : 1;
					const vel: V3 = [x.vel[0] + dv[0] * k, x.vel[1] + dv[1] * k, x.vel[2] + dv[2] * k]; return { ...x, vel, pos: [x.pos[0] + vel[0] * dt, x.pos[1] + vel[1] * dt, x.pos[2] + vel[2] * dt] as V3 }; });
				const nearest = Math.min(Infinity, ...contacts.filter((x) => x.id.startsWith('patrol') && x.hull > 0).map((x) => Math.hypot(...x.pos)));
				heatClock += dt; if (heatClock > 1) { const hidden = c.landed || nearest > LOSE_M; edit((sv) => { if (hidden && escape(sv.wanted, LOSE_M + 1, heatClock)) d.say(stars(sv.wanted) ? `Wanted level down to ${stars(sv.wanted)}` : 'They have given up: you are clear'); }); heatClock = 0; }
			} else if (contacts.some((x) => x.id.startsWith('patrol'))) contacts = contacts.filter((x) => !x.id.startsWith('patrol'));
			patrolClock -= dt;
			/* the mining beam works while you are down on open ground */
			const spot = c.landed && sf ? `${s.ref}:${sf.lat.toFixed(2)}:${sf.lon.toFixed(2)}` : '';
			if (spot !== rockAt) { rockAt = spot; drill = newDrill(); drilling = false; }
			if (spot) {
				const r = stepDrill(drill, drilling ? 0.95 : 0, dt); drill = r.drill;
				if (r.overheated) { drilling = false; d.say('Beam overheated: let it cool'); }
				if (r.gained) oreBuffer += r.gained;
				if (oreBuffer >= 10 || (!drilling && oreBuffer > 0)) { const kg = oreBuffer; oreBuffer = 0; edit((sv) => { sv.ore = (sv.ore ?? 0) + kg; }); pay({ type: 'ore', kg }); }
			}
			life.update(dt, t); if (inHall) life.crowd(dt, t, you);
			return { contacts };
		},
		view(): OpsView {
			const g = loadCached(), place = here(), c = ctx;
			return {
				place, range, tower: tower && site && range < 15_000 ? { name: tower.name, phase: tower.phase, pad: tower.pad } : null,
				stars: g ? stars(g.wanted) : 0, fine: g ? fineFor(g.wanted) : 0, missiles: rack, decoys, incoming: shots.filter((m) => m.target === 'me' && !m.fooled).length,
				landed: !!c?.landed, drilling, drill: { heat: drill.heat, rock: drill.rockKg, hot: drill.lockout > 0 }, ore: Math.floor(g?.ore ?? 0),
				jobs: g?.jobs ?? [], offers: place && g ? offers(place, g.day, g.rep.authority, stars(g.wanted), place.endsWith('-dock') ? { kinds: ['delivery'], places: EARTH_DOCKS.filter((x) => x.id !== place) } : undefined).filter((o) => !(g.jobs ?? []).some((j) => j.id === o.id)) : [],
				canBoard: !!place, inHall, counter: inHall ? counterAt(you) : null, credits: g?.credits ?? 0,
			};
		},
		name: nameOf,
		dispose() { life.dispose(); },
	};
}
