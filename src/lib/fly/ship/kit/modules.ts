// src/lib/fly/ship/kit/modules.ts
// The equipment that says what a ship is for, mounted on top of its family hull. Everything with a joint has a bone.
import { boxAt, dish, dome, mast, shade, DARK, GREY, type Ctx } from './parts';
import type { Family } from './families';

export function mountModules(c: Ctx, family: Family, d: { halfW: number; deck: number; belly: number; W: number }) {
	const { L, kit, rig, THREE, mods } = c, { deck, belly, W } = d, has = (m: string) => mods.has(m);
	const built = (m: string) => (family === 'capital' && ['turret', 'guns', 'dish', 'mast', 'missiles', 'bay'].includes(m)) || (family === 'twinhull' && ['turret', 'dish', 'mast', 'bay'].includes(m)) || (family === 'gunboat' && ['turret', 'guns'].includes(m));
	const want = (m: string) => has(m) && !built(m);
	// freighters have an open spine amidships, so their deck equipment sits on the cab roof
	const onCab = family === 'hauler', mz = (z: number) => (onCab ? L * 0.285 : z);
	if (want('dish')) dish(c, [W * 0.3, deck * (onCab ? 0.96 : 1.05), mz(-L * 0.14)], Math.min(W * 0.35, L * 0.06));
	if (want('mast') && family !== 'hauler' && family !== 'liner' && family !== 'yacht') mast(c, [-W * 0.3, deck, -L * 0.12], L * 0.1);
	if (want('turret')) kit.turret([0, deck * (onCab ? 0.96 : 1.02), mz(-L * 0.04)], Math.min(W * 0.22, L * 0.035), 1, c.base);
	if (want('guns')) for (const sx of [-1, 1]) {
		boxAt(c, 'metal', DARK, W * 0.2, W * 0.16, L * 0.14, [sx * W * 0.95, -belly * 0.45, L * 0.04]);
		for (const k of [-0.05, 0.05]) rig.add('chrome', new THREE.CylinderGeometry(W * 0.028, W * 0.022, L * 0.2, 10).rotateX(Math.PI / 2).translate(sx * W * (0.95 + k), -belly * 0.45, L * 0.2), rig.root, 0x8d96a4);
	}
	if (want('missiles')) for (const sx of [-1, 1]) {
		const u = Math.min(W * 0.34, L * 0.045), x = sx * W * 1.1, y = -belly * 0.4, z = -L * 0.08;
		boxAt(c, 'paint', shade(c.base, 0.7), u, u * 0.7, L * 0.12, [x, y, z]);
		for (let i = 0; i < 6; i++) rig.add('chrome', new THREE.ConeGeometry(u * 0.11, u * 0.3, 10).rotateX(Math.PI / 2).translate(x + ((i % 3) - 1) * u * 0.3, y + (i < 3 ? 0.17 : -0.17) * u, z + L * 0.064), rig.root, i % 2 ? 0xd8dee6 : 0xc8322b);
		const lid = rig.bone(`missile.lid${sx}`, [x, y + u * 0.36, z + L * 0.064]);
		boxAt(c, 'paint', c.base, u, u * 0.7, u * 0.08, [x, y, z + L * 0.074], lid);
		c.mech.on((s) => lid.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -s.bay * 1.9));
	}
	if (want('arms') || has('claws')) for (const sx of [-1, 1]) kit.arm([sx * W * 1.12, -belly * 0.55, L * 0.12], sx, L * (has('arms') ? 0.32 : 0.24), Math.min(W * 0.075, L * 0.014), c.accent);
	if (has('drill')) {
		const r = W * 0.26, y = -belly * 0.55, z = L * 0.52;
		rig.add('metal', new THREE.CylinderGeometry(r * 0.55, r * 0.7, L * 0.14, 16).rotateX(Math.PI / 2).translate(0, y, L * 0.44), rig.root, 0x3a414c);
		for (const sx of [-1, 1]) rig.ram(`drill${sx}`, rig.root, [sx * W * 0.5, -belly * 0.1, L * 0.34], rig.root, [sx * r * 0.6, y, z - r * 0.3], r * 0.14);
		const head = kit.spinner([0, y, z], [0, 0, 1], 9, (s) => s.tool);
		rig.add('metal', new THREE.CylinderGeometry(r, r, r * 0.45, 24).rotateX(Math.PI / 2).translate(0, y, z), head, 0x2b313b);
		for (let ring = 0; ring < 4; ring++) { const rr = r * (0.92 - ring * 0.22), zz = z + r * (0.3 + ring * 0.36); rig.add('chrome', new THREE.CylinderGeometry(rr * 0.75, rr, r * 0.34, 20).rotateX(Math.PI / 2).translate(0, y, zz), head, 0x8d96a4); for (let i = 0; i < 10 - ring; i++) { const a = (i / (10 - ring)) * Math.PI * 2 + ring * 0.3; rig.add('metal', new THREE.ConeGeometry(r * 0.09, r * 0.3, 6).rotateX(Math.PI / 2).translate(Math.cos(a) * rr, y + Math.sin(a) * rr, zz + r * 0.12), head, 0xd4a94f); } }
	}
	if (has('ring')) {
		const R = Math.min(W * 1.05, L * 0.16), r = R * 0.13, y = deck + r * 2.6, z = -L * 0.12;
		rig.add('metal', new THREE.CylinderGeometry(r * 0.9, r * 1.3, r * 2.6, 20).translate(0, deck + r * 1.1, z), rig.root, 0x3a414c);
		const wheel = kit.spinner([0, y, z], [0, 1, 0], Math.sqrt(3.7 / Math.max(3, R)), (s) => 1 - s.gear); // spins up to 0.38 g once the legs are away
		rig.add('paint', new THREE.TorusGeometry(R, r, 16, 64).rotateX(Math.PI / 2).translate(0, y, z), wheel, c.base);
		rig.add('paint', new THREE.TorusGeometry(R + r * 0.92, r * 0.16, 8, 64).rotateX(Math.PI / 2).translate(0, y, z), wheel, c.accent);
		for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; boxAt(c, 'lamp', i % 5 ? 0xffd9a0 : 0x9fd8ff, r * 0.5, r * 0.3, r * 0.12, [Math.cos(a) * R, y + r * 0.96, z + Math.sin(a) * R], wheel, [0, -a, 0]); }
		for (let i = 0; i < 4; i++) rig.add('chrome', new THREE.CylinderGeometry(r * 0.3, r * 0.3, R * 2, 12).rotateZ(Math.PI / 2).rotateY((i * Math.PI) / 4).translate(0, y, z), wheel, 0x8d96a4);
	}
	if (has('dome') && !has('ring')) dome(c, [0, deck * (onCab ? 0.94 : 1.02), mz(-L * 0.14)], Math.min(W * 0.55, L * 0.09));
	else if (has('dome')) dome(c, [0, deck * 1.02, L * 0.13], Math.min(W * 0.4, L * 0.06));
	if (has('solar')) for (const sx of [-1, 1]) kit.radiator([sx * W * 1.05, deck * 0.55, L * 0.02], sx, 4, W * 0.45, L * 0.09, true);
	if (has('sail')) for (const sx of [-1, 1]) for (const z of [0.06, -0.14]) kit.radiator([sx * W * 1.05, deck * (z > 0 ? 0.7 : 0.4), L * z], sx, 5, W * 1.0, L * 0.17, true);
	if (has('tanks') && family !== 'hauler') for (const sx of [-1, 1]) {
		const r = W * 0.24, x = sx * W * 1.05, y = -belly * 0.2, z = -L * 0.06;
		rig.add('paint', new THREE.CapsuleGeometry(r, L * 0.14, 8, 24).rotateX(Math.PI / 2).translate(x, y, z), rig.root, 0xdde2e8);
		for (const k of [-0.05, 0, 0.05]) rig.add('chrome', new THREE.TorusGeometry(r * 1.03, r * 0.07, 8, 28).translate(x, y, z + L * k), rig.root, 0x8d96a4);
	}
	if (has('sensor')) { const r = Math.min(W * 0.3, L * 0.04), y = -belly - r * 0.4, z = L * 0.24; const eye = kit.spinner([0, y, z], [0, 1, 0], 0.35); rig.add('metal', new THREE.CylinderGeometry(r, r, r * 0.3, 24).translate(0, y + r * 0.3, z), rig.root, 0x3a414c); rig.add('paint', new THREE.SphereGeometry(r * 0.8, 24, 16).translate(0, y, z), eye, c.base); rig.add('glass', new THREE.SphereGeometry(r * 0.4, 16, 12).translate(0, y, z + r * 0.56), eye, 0x66e0ff); }
	if (has('boom')) { rig.add('chrome', new THREE.CylinderGeometry(L * 0.003, L * 0.006, L * 0.3, 10).rotateX(Math.PI / 2).translate(0, 0, L * 0.62), rig.root, 0x8d96a4); rig.add('paint', new THREE.SphereGeometry(L * 0.014, 20, 14).translate(0, 0, L * 0.77), rig.root, 0xd4a94f); for (let i = 0; i < 3; i++) rig.add('metal', new THREE.TorusGeometry(L * (0.02 - i * 0.004), L * 0.0016, 6, 24).translate(0, 0, L * (0.56 + i * 0.07)), rig.root, 0x3a414c); }
	if (has('scoop')) { const R = W * 1.15, z = L * 0.56; for (let i = 0; i < 4; i++) rig.add('paint', new THREE.CylinderGeometry(R * (1 - i * 0.16), R * (0.84 - i * 0.16), L * 0.028, 32, 1, true).rotateX(Math.PI / 2).translate(0, 0, z - i * L * 0.03), rig.root, i % 2 ? c.accent : c.base); rig.add('glow', new THREE.TorusGeometry(R, L * 0.004, 8, 48).translate(0, 0, z + L * 0.014), rig.root, 0x6fd4ff); }
	if (has('furnace')) for (let i = 0; i < 5; i++) { rig.add('metal', new THREE.TorusGeometry(W * 0.56, W * 0.09, 10, 40).translate(0, 0, -L * (0.22 - i * 0.05)), rig.root, 0x3a414c); rig.add('glow', new THREE.TorusGeometry(W * 0.56, W * 0.025, 8, 40).translate(0, 0, -L * (0.195 - i * 0.05)), rig.root, 0xff6a1a); }
	if (has('hoses')) for (const sx of [-1, 1]) { const x = sx * W * 0.8, y = -belly * 0.75, z = L * 0.2; const reel = kit.spinner([x, y, z], [1, 0, 0], 1.6, (s) => s.tool); for (let i = 0; i < 4; i++) rig.add('metal', new THREE.TorusGeometry(W * (0.17 - i * 0.022), W * 0.028, 8, 28).rotateY(Math.PI / 2).translate(x + sx * i * W * 0.012, y, z), reel, i % 2 ? 0x2b313b : 0xf2c230); }
	if (has('nozzles')) for (const sx of [-1, 1]) { const x = sx * W * 0.5, y = deck * 1.25, z = L * 0.18; const yaw = rig.bone(`cannon.yaw${sx}`, [x, deck, z]); rig.add('metal', new THREE.CylinderGeometry(W * 0.09, W * 0.12, y - deck, 16).translate(x, (y + deck) / 2, z), yaw, 0x3a414c); const el = rig.bone(`cannon.pitch${sx}`, [x, y, z], yaw); rig.add('paint', new THREE.CylinderGeometry(W * 0.05, W * 0.1, L * 0.11, 16).rotateX(Math.PI / 2).translate(x, y, z + L * 0.05), el, c.accent); rig.add('chrome', new THREE.TorusGeometry(W * 0.065, W * 0.016, 8, 20).translate(x, y, z + L * 0.105), el, 0xc7cfda); c.mech.on((s) => { yaw.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.az); el.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -s.el); }); }
	if (has('cargo') && family !== 'hauler') for (let i = 0; i < 3; i++) for (const sx of [-1, 1]) boxAt(c, 'paint', [c.accent, GREY, shade(c.base, 0.7)][i], W * 0.36, W * 0.2, L * 0.07, [sx * W * 0.34, deck + W * 0.08, -L * (0.26 - i * 0.08)]);
	if (has('drones')) for (let i = 0; i < 8; i++) { const sx = i % 2 ? 1 : -1, x = sx * W * 0.62, y = deck * 1.14, z = -L * (0.24 - Math.floor(i / 2) * 0.09), u = L * 0.016; boxAt(c, 'paint', c.base, u * 1.5, u * 0.7, u * 2, [x, y, z]); boxAt(c, 'lamp', 0x9fd8ff, u * 0.5, u * 0.2, u * 0.15, [x, y, z + u]); for (const a of [-1, 1]) for (const b of [-1, 1]) rig.add('chrome', new THREE.TorusGeometry(u * 0.4, u * 0.09, 6, 16).rotateX(Math.PI / 2).translate(x + a * u, y, z + b * u), rig.root, 0x8d96a4); }
	if (has('cams')) for (const sx of [-1, 1]) { const x = sx * W * 0.7, y = deck * 0.8, z = L * 0.2, u = L * 0.02; const pan = kit.spinner([x, y, z], [0, 1, 0], sx * 0.6); boxAt(c, 'metal', DARK, u, u, u * 1.4, [x, y, z], pan); rig.add('glass', new THREE.SphereGeometry(u * 0.36, 16, 12).translate(x, y, z + u * 0.8), pan, 0x66e0ff); }
	if (has('cross')) { const u = Math.min(W * 0.5, L * 0.08), z = mz(-L * 0.16); boxAt(c, 'paint', 0xc8322b, u, W * 0.03, u * 0.34, [0, deck * 1.04, z]); boxAt(c, 'paint', 0xc8322b, u * 0.34, W * 0.031, u, [0, deck * 1.04, z]); }
	if (has('beacons')) for (const [sx, col] of [[-1, 0xff3b30], [1, 0x3b8bff]] as const) { const r = Math.max(0.06, L * 0.01), y = deck * (onCab ? 0.98 : 1.08), z = mz(L * 0.02); boxAt(c, 'metal', DARK, r * 2.6, r, r * 2.6, [sx * W * 0.35, y, z]); const bar = kit.spinner([sx * W * 0.35, y + r, z], [0, 1, 0], 7); boxAt(c, 'lamp', col, r * 1.8, r * 0.9, r * 0.7, [sx * W * 0.35, y + r, z], bar); }
	if (has('wheels')) {
		const R = L * 0.13, y = -belly - R * 0.45;
		for (const sx of [-1, 1]) for (const f of [-0.32, 0, 0.3]) {
			const x = sx * d.halfW * 0.92, z = L * f, hub = rig.bone(`wheel.sus${sx}${f}`, [x, y, z]);
			const wh = kit.spinner([x, y, z], [1, 0, 0], 12, (s) => s.throttle); hub.add(wh); wh.position.set(0, 0, 0);
			rig.add('metal', new THREE.TorusGeometry(R * 0.72, R * 0.28, 14, 32).rotateY(Math.PI / 2).translate(x, y, z), wh, 0x1a1c20);
			for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; boxAt(c, 'metal', 0x2b2e34, R * 0.6, R * 0.08, R * 0.16, [x, y + Math.cos(a) * R, z + Math.sin(a) * R], wh, [a, 0, 0]); }
			rig.add('chrome', new THREE.CylinderGeometry(R * 0.42, R * 0.42, R * 0.5, 8).rotateZ(Math.PI / 2).translate(x, y, z), wh, 0x8d96a4);
			rig.ram(`sus${sx}${f}`, rig.root, [sx * W * 0.6, -belly * 0.2, z - R * 0.5], hub, [x - sx * R * 0.34, y, z], R * 0.09);
		}
	}
}
