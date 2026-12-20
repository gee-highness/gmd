// The Earth flight's side of the ops: contracts taken at a landing place, the concourse with its counters, the wanted level.
import type * as T from 'three';
import { createWorldLife } from './worldLife';
import { HALL_START, counterAt, hallStep, type Spot } from '@/lib/fly/base/hall';
import { accept, offers, progress, type Job, type JobEvent } from '@/lib/fly/game/jobs';
import { fineFor, payFine } from '@/lib/fly/game/law';
import { stars } from '@/lib/fly/game/factions';
import { loadGame, logEvent, saveGame } from '@/lib/fly/game/store';
import type { Save } from '@/lib/fly/game/career';
import { ORE_PRICE, type OpsView } from './spaceOps';

export interface EarthOpsCtx { landed: boolean; place: { id: string; name: string; body?: string } | null; near: boolean }

export function createEarthOps(d: { THREE: typeof T; scene: T.Scene; say(text: string): void; places: { id: string; name: string }[]; refuel(): void }) {
	const life = createWorldLife(d.THREE, d.scene);
	let inHall = false, you: Spot = HALL_START, ctx: EarthOpsCtx = { landed: false, place: null, near: false }, landedAt = '', cached: Save | null = null, cachedAt = -1e9;
	const read = (): Save | null => { const t = performance.now(); if (t - cachedAt > 500) { cachedAt = t; try { cached = loadGame(); } catch { cached = null; } } return cached; };
	const edit = <R>(fn: (g: Save) => R): R | null => { try { const g = loadGame(), r = fn(g); saveGame(g); cachedAt = -1e9; return r; } catch { return null; } };
	const pay = (e: JobEvent) => edit((g) => { const r = progress(g.jobs ?? [], e); g.jobs = r.jobs; for (const j of r.paid) { g.credits += j.pay; g.earned += j.pay; logEvent('contract', j.id); d.say(`Contract done: ${j.title} · +${j.pay.toLocaleString()} cr`); } });
	const mine = () => ctx.landed && ctx.near && ctx.place ? ctx.place : null;
	return {
		get inHall() { return inHall; },
		accept: (job: Job) => { const err = edit((g) => { const r = accept(g.jobs ?? [], job); g.jobs = r.jobs; return r.error ?? null; }); d.say(err ?? `Contract taken: ${job.title}`); },
		drop: (id: string) => { edit((g) => { g.jobs = (g.jobs ?? []).filter((j) => j.id !== id); }); },
		loadCrate: () => { pay({ type: 'load' }); d.say('Crate stowed'); },
		payFine: () => { edit((g) => { const r = payFine(g.wanted, g.credits); g.credits = r.credits; d.say(r.error ?? `Fine paid: ${r.paid} cr. Your record is clear`); }); },
		sellOre: () => { edit((g) => { const kg = Math.floor(g.ore ?? 0); if (!kg) return; g.ore = 0; g.credits += kg * ORE_PRICE; g.earned += kg * ORE_PRICE; d.say(`Sold ${kg} kg of ore`); }); },
		enter(): boolean { if (!mine()) { d.say('Land at a settlement to go inside'); return false; } inHall = true; you = HALL_START; life.enterHall(); return true; },
		leave() { inHall = false; life.leaveHall(); },
		walk(yaw: number, f: number, s: number, dt: number) { you = hallStep(you, yaw, f, s, dt); return you; },
		/** Where the concourse stands: well above the ground, in scene axes. */
		place(shipAt: T.Vector3, up: T.Vector3): [number, number, number] { const at: [number, number, number] = [shipAt.x + up.x * 3000, shipAt.y + up.y * 3000, shipAt.z + up.z * 3000]; life.placeHall(...at); return at; },
		frame(c: EarthOpsCtx, dt: number, t: number) {
			ctx = c; const here = mine(), down = here ? here.id : '';
			if (down && down !== landedAt) pay({ type: 'landed', site: down });
			landedAt = down; life.update(dt, t); if (inHall) life.crowd(dt, t, you);
		},
		view(): OpsView {
			const g = read(), p = mine();
			return {
				earth: true, place: p?.id ?? null, range: 0, tower: null, stars: g ? stars(g.wanted) : 0, fine: g ? fineFor(g.wanted) : 0, missiles: 0, decoys: 0, incoming: 0, landed: ctx.landed, drilling: false,
				drill: { heat: 0, rock: 0, hot: false }, ore: Math.floor(g?.ore ?? 0), jobs: g?.jobs ?? [],
				offers: p && g ? offers(p.id, g.day, g.rep.authority, stars(g.wanted), { kinds: ['delivery'], places: d.places }).filter((o) => !(g.jobs ?? []).some((j) => j.id === o.id)) : [],
				canBoard: !!p, inHall, counter: inHall ? counterAt(you) : null, credits: g?.credits ?? 0,
			};
		},
		refuel: d.refuel,
		dispose() { life.dispose(); },
	};
}
