/** Keeps frames near 60 fps by growing or thinning the plant cover: thin fast when slow, grow back slowly when there is room. Pure. */
export class PlantGovernor {
	budget: number; private sum = 0; private n = 0;
	constructor(start = 0.5, private target = 16.7, private floor = 0.06) { this.budget = start; }
	/** One frame's time in ms; returns the plant share (0…1) to draw. */
	sample(ms: number): number {
		if (!(ms > 0) || ms > 500) return this.budget; /* a stall (loading, tab hidden) says nothing about the plants */
		this.sum += ms; this.n++;
		if (this.n >= 20) {
			const avg = this.sum / this.n; this.sum = 0; this.n = 0;
			if (avg > this.target * 1.06) this.budget = Math.max(this.floor, this.budget * Math.max(0.5, Math.min(0.9, this.target / avg)));
			else if (avg < this.target * 0.8) this.budget = Math.min(1, this.budget * 1.1);
		}
		return this.budget;
	}
}
