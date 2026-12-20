// src/lib/fly/npc/body.ts
// The player's own body, seen when the view on foot is third person (V).
import type * as T from 'three';
import { createCharacter, type Character } from './character';
import { loadLook } from './look';
type Three = typeof import('three');

export function createPlayerBody(THREE: Three) {
	const group = new THREE.Group(); group.visible = false;
	let person: Character | null = null, asked = false, gone = false;
	return {
		group,
		/** Stand at `x`, `y`, `z` in the group's parent; `walkX`, `walkZ` is how far the walker has got on the floor (drives the legs). */
		show(dt: number, t: number, x: number, y: number, z: number, yaw: number, run: boolean, walkX = x, walkZ = z) {
			if (!asked) { asked = true; void createCharacter(THREE, loadLook(localStorage), undefined, { hairDetail: 1 }).then((c) => { if (!c) return; if (gone) { c.dispose(); return; } person = c; group.add(c.group); }).catch(() => {}); }
			const facing = Math.PI - yaw;
			group.visible = true; group.position.set(x, y, z); group.rotation.set(0, facing, 0);
			person?.move(dt, t, walkX, walkZ, facing, run);
		},
		hide() { group.visible = false; },
		dispose() { gone = true; person?.dispose(); group.removeFromParent(); },
	};
}
