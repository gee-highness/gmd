// What Juno remembers and what she warns about unprompted. Pure: feed it the ship's numbers each second, it returns at most one thing to say.
export interface Mem { landings: Record<string, number>; hardLandings: number; crashes: number; dockings: number; lastSite: string | null; fuelWarned: boolean; hullWarned: boolean; descentWarnAt: number; driftWarnAt: number; greeted: boolean }
export const newMem = (): Mem => ({ landings: {}, hardLandings: 0, crashes: 0, dockings: 0, lastSite: null, fuelWarned: false, hullWarned: false, descentWarnAt: -1e9, driftWarnAt: -1e9, greeted: false });

export interface Snap { t: number; fuel: number; hull: number; agl: number; down: number; drift: number; speed: number; landed: boolean; gearDown: boolean; inAtmosphere: boolean; overheated: boolean }

/** The one warning (if any) for this moment. Each fires once, or at most every 20 s while the danger lasts. */
export function warn(m: Mem, s: Snap): string | null {
	if (s.fuel > 0.3) m.fuelWarned = false; if (s.hull > 0.5) m.hullWarned = false;
	if (s.fuel < 0.1 && !m.fuelWarned) { m.fuelWarned = true; return 'Fuel is under ten percent. We should dock or land and refuel soon.'; }
	if (s.hull < 0.35 && !m.hullWarned) { m.hullWarned = true; return 'Hull is badly damaged. Find a station for repairs before anything else.'; }
	if (!s.landed && s.agl < 400 && s.down > 20 && s.t - m.descentWarnAt > 20) { m.descentWarnAt = s.t; return s.agl < 120 ? 'Pull up, sinking too fast!' : 'You are coming down fast. Slow the descent.'; }
	if (!s.landed && s.agl < 60 && s.agl > 4 && s.down > 2 && !s.gearDown && s.t - m.descentWarnAt > 10) { m.descentWarnAt = s.t; return 'Gear is not down.'; }
	if (!s.landed && s.agl < 150 && s.drift > 8 && s.t - m.driftWarnAt > 20) { m.driftWarnAt = s.t; return 'You are drifting sideways. Cancel it before touchdown.'; }
	if (s.overheated && s.t - m.driftWarnAt > 20) { m.driftWarnAt = s.t; return 'The ship is overheating. Ease the throttle.'; }
	return null;
}

/** She notes where you land, and comments when it means something. */
export function landed(m: Mem, site: string, down: number): string | null {
	const n = (m.landings[site] = (m.landings[site] ?? 0) + 1), first = !Object.keys(m.landings).some((k) => k !== site) && n === 1, prev = m.lastSite; m.lastSite = site;
	if (down > 4) m.hardLandings++;
	if (down > 4) return `That was a hard landing at ${site}. That is ${m.hardLandings} so far, so let's go easier.`;
	if (n === 1) return first ? `First touchdown at ${site}. Logged.` : `New place: ${site}. I have added it to the log.`;
	if (n === 5) return `Fifth landing at ${site}. You know this place.`;
	if (prev && prev !== site && n > 1) return `Back at ${site}, landing number ${n}.`;
	return null;
}
export const crashed = (m: Mem): string => { m.crashes++; return m.crashes === 1 ? 'That one hurt. I will keep a closer eye on the descent.' : `Crash number ${m.crashes}. Slower on the approach next time.`; };
export const docked = (m: Mem): string | null => { m.dockings++; return m.dockings === 1 ? 'First dock. Clean work.' : m.dockings % 5 === 0 ? `Dock number ${m.dockings}. You are getting good at this.` : null; };

export const toJSON = (m: Mem): string => JSON.stringify(m);
export function fromJSON(s: string | null): Mem { try { return s ? { ...newMem(), ...(JSON.parse(s) as Partial<Mem>) } : newMem(); } catch { return newMem(); } }
