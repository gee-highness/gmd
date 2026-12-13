// Station traffic control (queue, lanes, flight plans) and services (refuel/repair/resupply/lease).
export interface Request { id: string; kind: 'dock' | 'depart'; size: number; t: number }
export interface Ctl { pads: number; busy: { id: string; until: number }[]; queue: Request[] }
export const newCtl = (pads: number): Ctl => ({ pads, busy: [], queue: [] });
export function request(c: Ctl, r: Request): Ctl { return c.queue.some((q) => q.id === r.id) ? c : { ...c, queue: [...c.queue, r] }; }
/** Grant to the longest-waiting request first; bigger ships jump nothing but need an empty pad. */
export function tick(c: Ctl, now: number, holdS = 60): { ctl: Ctl; granted: Request[] } {
	const busy = c.busy.filter((b) => b.until > now), q = [...c.queue].sort((a, b) => a.t - b.t), granted: Request[] = [], rest: Request[] = [];
	for (const r of q) { if (busy.length < c.pads) { busy.push({ id: r.id, until: now + holdS * (1 + r.size * 0.5) }); granted.push(r); } else rest.push(r); }
	return { ctl: { ...c, busy, queue: rest }, granted };
}
export const lane = (id: string, lanes = 4) => [...id].reduce((a, ch) => a + ch.charCodeAt(0), 0) % lanes;
export const queuePosition = (c: Ctl, id: string) => c.queue.findIndex((q) => q.id === id) + 1;
export interface Services { fuelPerKg: number; repairPerPct: number; supplyPerDay: number; leasePerDay: number }
export const SERVICES: Record<string, Services> = { orbit: { fuelPerKg: 1.4, repairPerPct: 40, supplyPerDay: 30, leasePerDay: 80 }, ground: { fuelPerKg: 0.8, repairPerPct: 25, supplyPerDay: 18, leasePerDay: 40 }, remote: { fuelPerKg: 2.6, repairPerPct: 70, supplyPerDay: 55, leasePerDay: 150 } };
export function refuel(sv: Services, credits: number, needKg: number): { kg: number; cost: number } { const kg = Math.min(needKg, Math.floor(credits / sv.fuelPerKg)); return { kg, cost: Math.round(kg * sv.fuelPerKg) }; }
export const repairCost = (sv: Services, hull: number) => Math.round((1 - hull) * 100 * sv.repairPerPct);
