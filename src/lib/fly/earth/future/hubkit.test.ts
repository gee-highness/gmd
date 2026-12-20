import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { HUBS, hubById } from '../hubs';
import { buildHubKit, hubKitOptions } from './hubkit';

const spot = (k: ReturnType<typeof buildHubKit>, name: string, i = 0) => { const m = k.group.getObjectByName(name) as THREE.InstancedMesh, M = new THREE.Matrix4(); m.getMatrixAt(i, M); return new THREE.Vector3().setFromMatrixPosition(M); };
describe('hub district kit', () => {
	it('builds every hub with the framework and the futuristic pieces in few draw calls', () => {
		for (const h of HUBS) {
			const k = buildHubKit(THREE, hubKitOptions(h));
			for (const p of ['pads', 'hangars', 'market', 'fuel', 'towers', 'farms', 'maglev', 'massdriver', 'solar', 'rotors', 'drones', 'airships', 'billboards', 'vehicles', 'crowd']) expect(k.parts, `${h.id} ${p}`).toContain(p);
			expect(k.group.children.length).toBeLessThanOrEqual(14); k.dispose();
		}
	});
	it('puts the lift tether only on equatorial hubs and ocean platforms only on coasts', () => {
		const nairobi = buildHubKit(THREE, hubKitOptions(hubById('hub-nairobi')!)), mbabane = buildHubKit(THREE, hubKitOptions(hubById('hub-mbabane')!)), singapore = buildHubKit(THREE, hubKitOptions(hubById('hub-singapore')!));
		expect(nairobi.parts).toContain('tether'); expect(nairobi.parts).not.toContain('platforms'); expect(mbabane.parts).not.toContain('tether'); expect(singapore.parts).toContain('platforms');
	});
	it('moves the train, the crowd and the climbers', () => {
		const k = buildHubKit(THREE, { seed: 1, coastal: false, tether: true });
		const before = ['maglev', 'crowd', 'climbers', 'drones', 'vehicles'].map((n) => spot(k, n)); k.update(10);
		['maglev', 'crowd', 'climbers', 'drones', 'vehicles'].forEach((n, i) => expect(spot(k, n).distanceTo(before[i]), n).toBeGreaterThan(1));
	});
	it('keeps the arrival pad in the middle clear', () => {
		const k = buildHubKit(THREE, { seed: 1, coastal: true, tether: true }), M = new THREE.Matrix4(), p = new THREE.Vector3();
		for (const m of k.group.children as THREE.InstancedMesh[]) for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, M); p.setFromMatrixPosition(M); if (p.y < 100 && m.name !== 'static-box') expect(Math.hypot(p.x, p.z), m.name).toBeGreaterThan(150); }
	});
});
