// Weather: deterministic from place, day and seed. Cells drift with the wind; storms need warm wet air; lightning only in storms. Visible-from-orbit cover is the same field.
export interface Weather { cloud: number; rain: number; snow: number; windMs: number; windDeg: number; storm: boolean; lightning: boolean; tempC: number }
const h = (a: number, b: number, c: number) => { const x = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return x - Math.floor(x); };
const noise = (x: number, y: number, t: number) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy); const l = (a: number, b: number) => h(a, b, t); return (l(xi, yi) * (1 - u) + l(xi + 1, yi) * u) * (1 - v) + (l(xi, yi + 1) * (1 - u) + l(xi + 1, yi + 1) * u) * v; };
export function weatherAt(latDeg: number, lonDeg: number, day: number, seed = 1): Weather {
	const windDeg = latDeg > 0 ? 270 : 90, t = Math.floor(day) + seed, drift = (day - Math.floor(day)) * 1.5;
	const cell = noise((lonDeg - drift * Math.cos((windDeg * Math.PI) / 180)) / 9, latDeg / 9, t * 0.37), season = Math.cos(((day % 365) / 365) * 2 * Math.PI) * 0.4 * Math.sin((latDeg * Math.PI) / 180);
	const tempC = 30 - Math.abs(latDeg) * 0.75 - 6 * (1 - Math.cos((latDeg * Math.PI) / 180)) + season * 20 + (cell - 0.5) * 6, cloud = Math.min(1, Math.max(0, cell * 1.3 - 0.15));
	const wet = cloud > 0.65 ? (cloud - 0.65) / 0.35 : 0, rain = tempC > 1 ? wet : 0, snow = tempC <= 1 ? wet : 0, storm = rain > 0.7 && tempC > 14;
	return { cloud, rain, snow, windMs: 3 + 14 * noise(lonDeg / 5, latDeg / 5, t * 0.11) + (storm ? 10 : 0), windDeg, storm, lightning: storm && h(Math.floor(lonDeg), Math.floor(latDeg), t) > 0.4, tempC };
}
