// Pure mapping from flight telemetry to what each HUD widget shows. Renderers (HudRoot) only draw this.
export interface Tele {
	ref: string; alt: number; speed: number; vspeed: number; fuel: number; dv: number; throttle: number; gforce: number; warp: number;
	hull: number; shield: number; heat: number; overheated: boolean; power: [number, number, number]; cabinKpa: number; cargoSecured: boolean; cargoLoose: number;
	date: string; landed?: boolean; crashed?: boolean; lowFuel?: boolean; mode: 'SCM' | 'NAV'; spool: number;
	threat?: { name: string; tca: number; miss: number } | null; contacts: { name: string; dist: number; hostile: boolean; hull: number; sel: boolean }[];
	target?: { name: string; dist: number; hull?: number } | null; objective?: string | null; route?: string[]; credits?: number; subtitle?: string | null; alerts?: string[]; /** shield strength per quadrant: front, back, left, right (0..1) */ quad?: [number, number, number, number];
}
export type Tone = 'ok' | 'warn' | 'crit';
export interface Readout { title: string; value: string; sub?: string; frac?: number; tone: Tone; rows?: string[] }
export const dist = (m: number) => !Number.isFinite(m) ? '—' : Math.abs(m) < 1e4 ? `${m.toFixed(0)} m` : Math.abs(m) < 1e7 ? `${(m / 1000).toFixed(1)} km` : Math.abs(m) < 1.5e10 ? `${(m / 1e6).toFixed(1)} Mm` : `${(m / 1.495978707e11).toFixed(2)} AU`;
export const speed = (v: number) => Math.abs(v) < 1e4 ? `${v.toFixed(1)} m/s` : `${(v / 1000).toFixed(1)} km/s`;
const tone = (v: number, warn: number, crit: number, invert = false): Tone => (invert ? v >= crit ? 'crit' : v >= warn ? 'warn' : 'ok' : v <= crit ? 'crit' : v <= warn ? 'warn' : 'ok');
const pct = (v: number) => `${Math.round(Math.max(0, Math.min(1, v)) * 100)}%`;
/** What a widget shows right now; null means nothing to show (the renderer draws an empty frame or hides it). */
export function readout(id: string, t: Tele): Readout | null {
	switch (id) {
		case 'speed': return { title: 'SPEED', value: speed(t.speed), sub: t.ref === 'Interplanetary' ? undefined : `vertical ${t.vspeed.toFixed(1)} m/s`, tone: 'ok' };
		case 'altitude': return { title: t.landed ? 'LANDED' : t.crashed ? 'DESTROYED' : t.ref === 'Interplanetary' ? 'FROM SUN' : 'HEIGHT', value: dist(t.alt), sub: t.ref.toUpperCase(), tone: t.crashed ? 'crit' : 'ok' };
		case 'throttle': return { title: 'THROTTLE', value: pct(t.throttle), frac: t.throttle, tone: 'ok' };
		case 'gforce': return { title: 'G', value: t.gforce.toFixed(1), tone: tone(t.gforce, 4, 8, true) };
		case 'fuel': return { title: 'FUEL', value: pct(t.fuel), sub: `Δv ${speed(t.dv)}`, frac: t.fuel, tone: t.lowFuel ? 'warn' : tone(t.fuel, 0.2, 0.08) };
		case 'hull': return { title: 'HULL', value: pct(t.hull), sub: `shield ${pct(t.shield)}`, frac: t.hull, tone: tone(t.hull, 0.5, 0.25) };
		case 'arcs': return { title: 'SHIELD / HULL', value: `${pct(t.shield)} / ${pct(t.hull)}`, frac: t.hull, rows: [String(t.shield)], tone: tone(Math.min(t.hull, 1), 0.5, 0.25) };
		case 'wire': return { title: 'SHIP STATUS', value: pct(t.hull), sub: t.quad ? `shields F${pct(t.quad[0])} B${pct(t.quad[1])} L${pct(t.quad[2])} R${pct(t.quad[3])}` : `shield ${pct(t.shield)}`, frac: t.hull, tone: tone(t.hull, 0.5, 0.25) };
		case 'heat': return { title: 'HEAT', value: pct(t.heat), frac: Math.min(1, t.heat), tone: t.overheated ? 'crit' : tone(t.heat, 0.7, 1, true) };
		case 'power': return { title: 'POWER', value: `ENG ${t.power[0]} · SYS ${t.power[1]} · SHD ${t.power[2]}`, tone: 'ok' };
		case 'cabin': return { title: 'CABIN', value: `${t.cabinKpa.toFixed(0)} kPa`, tone: tone(t.cabinKpa, 70, 50) };
		case 'cargo': return { title: 'CARGO', value: t.cargoSecured ? 'secured' : t.cargoLoose ? 'SHIFTING' : 'loose', tone: t.cargoSecured ? 'ok' : 'warn' };
		case 'threat': return t.threat ? { title: 'COLLISION WARNING', value: t.threat.name, sub: `in ${Math.round(t.threat.tca)} s · miss ${dist(t.threat.miss)}`, tone: 'crit' } : null;
		case 'radar': return { title: 'CONTACTS', value: String(t.contacts.length), rows: t.contacts.slice(0, 4).map((c) => `${c.sel ? '▶ ' : ''}${c.name} · ${dist(c.dist)} · ${pct(c.hull)}`), tone: t.contacts.some((c) => c.hostile) ? 'warn' : 'ok' };
		case 'target': return t.target ? { title: 'TARGET', value: t.target.name, sub: dist(t.target.dist), frac: t.target.hull, tone: 'ok' } : null;
		case 'alerts': { const a = [...(t.alerts ?? [])]; if (t.overheated) a.push('OVERHEATING'); if (t.lowFuel) a.push('LOW FUEL'); if (t.hull < 0.25) a.push('HULL CRITICAL'); return a.length ? { title: 'ALERT', value: a[0], rows: a.slice(1), tone: 'crit' } : null; }
		case 'clock': return { title: 'UT', value: t.date, sub: t.warp > 1 ? `warp ×${t.warp}` : undefined, tone: 'ok' };
		case 'objective': return t.objective ? { title: 'OBJECTIVE', value: t.objective, tone: 'ok' } : null;
		case 'route': return t.route && t.route.length ? { title: 'ROUTE', value: t.route.join(' → '), tone: 'ok' } : null;
		case 'resources': return { title: 'CREDITS', value: t.credits === undefined ? '—' : `${t.credits.toLocaleString('en')} cr`, tone: 'ok' };
		case 'comms': return t.subtitle ? { title: 'COMMS', value: t.subtitle, tone: 'ok' } : null;
		default: return null;
	}
}
/** True when this widget id has a live readout renderer (others are drawn by their own component). */
export const HAS_READOUT = new Set(['speed', 'altitude', 'throttle', 'gforce', 'fuel', 'hull', 'arcs', 'wire', 'heat', 'power', 'cabin', 'cargo', 'threat', 'radar', 'target', 'alerts', 'clock', 'objective', 'route', 'resources', 'comms']);
