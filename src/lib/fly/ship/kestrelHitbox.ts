// src/lib/fly/ship/kestrelHitbox.ts
// The Kestrel's collision spheres, fitted once from its real mesh (hitbox.ts) and cached. Built without textures at low tessellation: the
// hitbox depends on the geometry's extent, not its smoothness (tested in hitbox.test.ts).
import { buildKestrel } from './kestrel';
import { type Hitbox, fitHitbox } from './hitbox';

let cached: Hitbox | null = null;

export function kestrelHitbox(): Hitbox {
	if (cached) return cached;
	const m = buildKestrel({ glass: 'simple', textures: false, detail: 24, cheap: true });
	cached = fitHitbox(m.root, (g) => m.setGear(g));
	m.dispose();
	return cached;
}
