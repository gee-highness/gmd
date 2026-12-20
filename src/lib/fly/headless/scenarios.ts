// Long-run checks with no graphics: hours of ship systems and flight (soak) and a sky full of AI ships (stress). Used by the tests and tools/headless.
import { rosterById, ROSTER } from '../ships/roster';
import { hit, newSystems, stepSystems, type Quad } from '../ship/systems';
import { spawnContacts, stepLock } from '../sim/contacts';
import { dogfight } from '../npc/ai';
import { newSkin, stepSkin } from '../sim/reentry';
import { marketOf, newSave } from '../game/career';
import { passTime } from '../game/warp';

export function soak(hours: number, dt = 0.5) {
	const ship = rosterById('kestrel') ?? ROSTER[0], save = newSave(); marketOf(save, 'moon-tycho'); marketOf(save, 'zurich');
	let sys = newSystems(ship), skin = newSkin(), steps = 0, bad = 0;
	for (let t = 0; t < hours * 3600; t += dt, steps++) {
		const throttle = 0.5 + 0.5 * Math.sin(t / 90);
		sys = stepSystems(sys, ship, [2, 2, 2], throttle, dt); skin = stepSkin(skin, t % 1800 < 60 ? 3e5 : 0, dt, 0.5);
		if (steps % 4000 === 0) { sys = hit(sys, (['front', 'back', 'left', 'right'] as Quad[])[steps % 4], 40); passTime(save, 0.05); }
		if (![sys.heat, sys.hull, skin.temp, save.day].every(Number.isFinite)) bad++;
	}
	return { steps, bad, hull: sys.hull, day: save.day, simHours: hours };
}
export function stress(ships: number, seconds: number, dt = 1 / 30) {
	const contacts = spawnContacts(99, [0, 0, 0], ships).map((c) => ({ ...c, pos: [...c.pos] as [number, number, number] }));
	let steps = 0, worstMs = 0, bad = 0;
	for (let t = 0; t < seconds; t += dt, steps++) {
		const t0 = performance.now();
		for (let i = 0; i < contacts.length; i++) {
			const me = contacts[i], tgt = contacts[(i + 1) % contacts.length];
			const fwd: [number, number, number] = [1, 0, 0], cmd = dogfight(me.pos, fwd, tgt.pos, fwd);
			for (let k = 0; k < 3; k++) me.pos[k] += cmd.heading[k] * cmd.throttle * 200 * dt;
			contacts[i] = stepLock(me, [0, 0, 0], fwd, dt) as typeof me;
			if (!me.pos.every(Number.isFinite)) bad++;
		}
		worstMs = Math.max(worstMs, performance.now() - t0);
	}
	return { ships: contacts.length, steps, worstMs, bad };
}
