'use client';
import { tape } from '@/lib/fly/hud/compass';
/** Horizontal compass tape: ticks from the pure model, centre pointer. */
export default function CompassTape({ heading, span = 90 }: { heading: number; span?: number }) {
	const t = tape(heading, span, 5);
	return (
		<div data-testid="compass" aria-label={`Heading ${Math.round(heading)} degrees`} role="img" style={{ position: 'relative', width: 260, height: 30, overflow: 'hidden', borderBottom: '1px solid rgba(110,235,255,.4)', color: '#9fe8ff', font: '11px/1 var(--font-mono, monospace)', maskImage: 'linear-gradient(90deg,transparent,#000 20%,#000 80%,transparent)' }}>
			{t.map((k) => (
				<div key={k.deg} style={{ position: 'absolute', left: `${50 + k.x * 50}%`, bottom: 0, transform: 'translateX(-50%)', textAlign: 'center' }}>
					{k.label && <div style={{ fontWeight: k.major ? 700 : 400, marginBottom: 2 }}>{k.label}</div>}
					<div style={{ width: 1, height: k.major ? 8 : 4, background: 'currentColor', margin: '0 auto' }} />
				</div>
			))}
			<div style={{ position: 'absolute', left: '50%', top: 0, transform: 'translateX(-50%)', color: '#ffd27a' }}>▼</div>
		</div>
	);
}
