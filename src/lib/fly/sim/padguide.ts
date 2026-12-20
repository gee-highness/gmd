// Final descent to a pad: the sink rate to hold, which way to slide, and how much dust your own engines are blowing over the view.
export interface Descent { agl: number; /** m/s, positive up */ vertical: number; /** metres from the pad centre, east and north */ east: number; north: number; throttle: number; airless: boolean }
export interface Guidance { targetSink: number; sinkCue: 'slow down' | 'ease lower' | 'on profile'; slide: string; onPad: boolean; /** 1 = clear view, 0 = blind */ visibility: number }
export const PAD_RADIUS = 25, DUST_CEILING = 60;
/** Sink rate that always leaves room to stop: fast when high, under 1 m/s at touchdown. */
export const targetSink = (agl: number) => Math.min(60, 0.8 + Math.sqrt(Math.max(0, agl) * 2 * 0.9) * 0.6);
export function dustVisibility(agl: number, throttle: number, airless: boolean): number {
	if (agl >= DUST_CEILING || throttle <= 0.02) return 1;
	const near = 1 - Math.max(0, agl) / DUST_CEILING;
	return Math.max(0.12, 1 - near * Math.min(1, throttle * 1.6) * (airless ? 0.9 : 0.5));
}
export function guide(d: Descent): Guidance {
	const target = targetSink(d.agl), sink = -d.vertical, off = Math.hypot(d.east, d.north);
	const ways = [d.north < -5 ? 'north' : d.north > 5 ? 'south' : '', d.east < -5 ? 'east' : d.east > 5 ? 'west' : ''].filter(Boolean).join('-');
	return {
		targetSink: target,
		sinkCue: sink > target * 1.25 + 0.5 ? 'slow down' : sink < target * 0.4 && d.agl > 5 ? 'ease lower' : 'on profile',
		slide: off <= PAD_RADIUS ? 'over the pad' : `slide ${ways} ${Math.round(off)} m`,
		onPad: off <= PAD_RADIUS,
		visibility: dustVisibility(d.agl, d.throttle, d.airless),
	};
}
