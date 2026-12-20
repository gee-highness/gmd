// Own every ship in the fleet, fuelled. Used by the installed copy (`?allships=1`); the save is marked as sandbox like any other unlock.
import type { Save } from './career';
import { FLEET } from './fleet';

export function unlockFleet(s: Save): boolean {
	const missing = FLEET.filter((f) => !s.hangar.owned.includes(f.id));
	if (!missing.length) return false;
	for (const f of missing) { s.hangar.owned.push(f.id); s.hangar.fuel[f.id] = f.fuelCapacity; }
	return true;
}
