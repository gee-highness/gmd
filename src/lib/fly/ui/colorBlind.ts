// Colour-vision modes: a colour matrix applied to the whole page (the game and its HUD) so red/green and blue/yellow differences stay readable.
export type CvdMode = 'none' | 'protan' | 'deutan' | 'tritan';
export const CVD_KEY = 'fly.cvd';
/** 4x5 feColorMatrix rows (daltonisation: simulate the deficiency, then push the lost difference into channels that remain visible). */
export const MATRIX: Record<CvdMode, string> = {
	none: '1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0',
	protan: '0.567 0.433 0 0 0  0.558 0.442 0 0 0  0 0.242 0.758 0 0  0 0 0 1 0',
	deutan: '0.625 0.375 0 0 0  0.7 0.3 0 0 0  0 0.3 0.7 0 0  0 0 0 1 0',
	tritan: '0.95 0.05 0 0 0  0 0.433 0.567 0 0  0 0.475 0.525 0 0  0 0 0 1 0',
};
export const cvdMode = (): CvdMode => { try { const v = localStorage.getItem(CVD_KEY); return v === 'protan' || v === 'deutan' || v === 'tritan' ? v : 'none'; } catch { return 'none'; } };
/** Remember the mode and apply it now. */
export function setCvdMode(m: CvdMode): void {
	try { if (m === 'none') localStorage.removeItem(CVD_KEY); else localStorage.setItem(CVD_KEY, m); } catch { /* storage unavailable */ }
	applyCvd(m);
}
export function applyCvd(m: CvdMode = cvdMode()): void {
	if (typeof document === 'undefined') return;
	let svg: Element | null = document.getElementById('fly-cvd'); if (!svg) { const made = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg = made; made.id = 'fly-cvd'; made.setAttribute('width', '0'); made.setAttribute('height', '0'); made.style.position = 'absolute'; made.innerHTML = '<filter id="fly-cvd-f" color-interpolation-filters="sRGB"><feColorMatrix id="fly-cvd-m" type="matrix" values=""/></filter>'; document.body.appendChild(made); }
	svg.querySelector('#fly-cvd-m')?.setAttribute('values', MATRIX[m]);
	document.documentElement.style.filter = m === 'none' ? '' : 'url(#fly-cvd-f)';
}
