// The ring on the ground under a ship coming down: green when it is safe to set it there, amber when it is not.
import type * as T from 'three';

export function createTouchRing(THREE: typeof T) {
	const flat = (inner: number, outer: number) => new THREE.RingGeometry(inner, outer, 64).rotateX(-Math.PI / 2);
	const material = new THREE.MeshBasicMaterial({ color: 0x7dffb0, transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
	const mesh = new THREE.Group(), outer = new THREE.Mesh(flat(0.93, 1), material), inner = new THREE.Mesh(flat(0.16, 0.21), material);
	mesh.add(outer, inner); mesh.visible = false; mesh.name = 'touch-ring';
	const up = new THREE.Vector3(0, 1, 0), n = new THREE.Vector3();
	return {
		mesh,
		/** `ship` and `upWay` are in the scene's own axes; `height` is the gap between the gear and the ground. */
		place(ship: T.Vector3, upWay: T.Vector3, height: number, radius: number, safe: boolean) {
			n.copy(upWay).normalize();
			mesh.quaternion.setFromUnitVectors(up, n); mesh.position.copy(ship).addScaledVector(n, 0.15 - height); mesh.scale.setScalar(radius);
			material.color.setHex(safe ? 0x7dffb0 : 0xffb454); mesh.visible = true;
		},
		hide() { mesh.visible = false; },
		dispose() { outer.geometry.dispose(); inner.geometry.dispose(); material.dispose(); },
	};
}
