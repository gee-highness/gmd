import { describe, expect, it } from 'vitest';
import * as G from './gallery';
import { presetLayout, validate } from './layout';
describe('gallery', () => {
	const base = () => { let g = G.newGallery(); g = G.add(g, { ...presetLayout('classic'), name: 'My Classic' }, { tags: ['Combat', 'combat'], now: 1, ships: ['kestrel'] }).gallery; g = G.add(g, { ...presetLayout('minimal'), name: 'Quiet' }, { tags: ['calm'], now: 2 }).gallery; return g; };
	it('adds with unique ids and deduped lowercase tags', () => { let g = base(); const r = G.add(g, { ...presetLayout('classic'), name: 'My Classic' }, { now: 3 }); expect(r.id).toBe('my-classic-2'); expect(g.entries[0].tags).toEqual(['combat']); });
	it('searches by text, tag and ship', () => { const g = base(); expect(G.search(g, { text: 'quiet' }).map((e) => e.id)).toEqual(['quiet']); expect(G.search(g, { tag: 'COMBAT' })).toHaveLength(1); expect(G.search(g, { ship: 'odyssey' }).map((e) => e.id)).toEqual(['quiet']); });
	it('sorts by newest, name, likes', () => { let g = base(); expect(G.search(g, {}).map((e) => e.id)).toEqual(['quiet', 'my-classic']); expect(G.search(g, { sort: 'name' })[0].id).toBe('my-classic'); g = G.like(G.like(g, 'my-classic'), 'my-classic'); expect(G.search(g, { sort: 'liked' })[0].id).toBe('my-classic'); });
	it('rename and remove', () => { let g = G.rename(base(), 'quiet', 'Calm'); expect(g.entries[1].layout.name).toBe('Calm'); g = G.remove(g, 'quiet'); expect(g.entries).toHaveLength(1); });
	it('caps size and evicts unliked first', () => { let g = G.newGallery(2); g = G.add(g, { ...presetLayout('classic'), name: 'a' }).gallery; g = G.like(g, 'a'); g = G.add(g, { ...presetLayout('classic'), name: 'b' }).gallery; g = G.add(g, { ...presetLayout('classic'), name: 'c' }).gallery; expect(g.entries.map((e) => e.id)).toEqual(['a', 'c']); });
	it('pack round trip and bad lines are reported', () => { const g = base(), text = G.exportPack(g) + '\nnot-a-code\nName\tHUD1.bad.zzz'; const r = G.importPack(G.newGallery(), text); expect(r.added).toBe(2); expect(r.errors).toHaveLength(2); for (const e of r.gallery.entries) expect(validate(e.layout, { w: 1280, h: 720 }).filter((x) => !x.includes('off screen'))).toEqual([]); expect(G.tagsOf(g)).toEqual(['calm', 'combat']); });
});
