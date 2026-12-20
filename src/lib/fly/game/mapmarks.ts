// src/lib/fly/game/mapmarks.ts - what the Earth–Moon map pins on each route node: stations you can dock at and where your active jobs end. Pure.
import { LOCATIONS } from '../wrist/callship';
import type { Mission } from './missions';
import { prettyPlace } from './missions';

/** Route node that hosts each call-ship location (locations outside the Earth–Moon neighbourhood are not on this map). */
const STATION_NODE: Record<string, string> = { 'vault-base': 'earth', 'aegis-ring': 'leo', 'leo-sat-7': 'leo', 'tycho-station': 'moon-orbit', 'moon-tycho': 'moon' };

export const stationsAt = (node: string): string[] => LOCATIONS.filter((l) => STATION_NODE[l.id] === node).map((l) => l.name);

/** Node a job destination belongs to. City docks are on Earth; anything lunar is on the Moon. */
export const nodeOfPlace = (placeId: string): string => (/moon|tycho|selene|shackleton|tranquility/i.test(placeId) ? 'moon' : 'earth');

export interface Marker { node: string; jobs: string[] }
export function missionMarkers(active: Pick<Mission, 'title' | 'to'>[]): Marker[] {
	const by = new Map<string, string[]>();
	for (const m of active) {
		const n = nodeOfPlace(m.to);
		by.set(n, [...(by.get(n) ?? []), `${m.title} (${prettyPlace(m.to)})`]);
	}
	return [...by].map(([node, jobs]) => ({ node, jobs }));
}
