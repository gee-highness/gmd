// Where every planet is on a given day, squashed onto a flat chart (logarithmic radius so Mercury and Pluto both fit).
import { BODIES, type BodyId } from '../worlds/bodies';
import { AU, helioPos } from '../worlds/frames';
export interface Dot { id: BodyId; x: number; y: number; au: number }
export function starMap(jd: number, size = 300): { dots: Dot[]; rings: number[]; centre: number } {
	const centre = size / 2, edge = centre - 10, r = (au: number) => edge * (Math.log10(1 + au * 4) / Math.log10(1 + 50 * 4));
	const dots = BODIES.filter((b) => !b.parent || b.parent === ('Sun' as never)).map((b) => {
		const p = helioPos(b.id, jd), au = Math.hypot(p[0], p[1]) / AU, a = Math.atan2(p[1], p[0]);
		return { id: b.id, au, x: centre + r(au) * Math.cos(a), y: centre - r(au) * Math.sin(a) };
	});
	return { dots, rings: dots.map((d) => r(d.au)), centre };
}
