import { describe, expect, it } from 'vitest';
import { add, fit, free, remove, sortBy, used, type Hold } from './cargoui';
const h: Hold = { capacity: 10, items: [] };
describe('cargoui', () => {
	it('adds up to capacity', () => { const r = add(h, { id: 'ore', name: 'Ore', tons: 3, qty: 5 }); expect(r.added).toBe(3); expect(used(r.hold)).toBe(9); expect(free(r.hold)).toBe(1); });
	it('merges stacks and ignores junk', () => { const a = add(h, { id: 'ice', name: 'Ice', tons: 1, qty: 2 }).hold; expect(add(a, { id: 'ice', name: 'Ice', tons: 1, qty: 3 }).hold.items[0].qty).toBe(5); expect(add(h, { id: 'x', name: 'X', tons: 0, qty: 1 }).added).toBe(0); expect(add(h, { id: 'x', name: 'X', tons: 1, qty: NaN }).added).toBe(0); });
	it('removes and clears empty stacks', () => { const a = add(h, { id: 'ice', name: 'Ice', tons: 1, qty: 2 }).hold; const r = remove(a, 'ice', 5); expect(r.removed).toBe(2); expect(r.hold.items).toEqual([]); expect(remove(a, 'nope', 1).removed).toBe(0); });
	it('fits slots', () => { const s = { weapon: 1 }; const a = fit(s, {}, 'weapon', 'laser'); expect(a.ok).toBe(true); expect(fit(s, a.loadout, 'weapon', 'rail').reason).toBe('Slot full.'); expect(fit(s, {}, 'wing', 'x').ok).toBe(false); });
	it('sorts', () => { const a = add(add(h, { id: 'b', name: 'Bolts', tons: 1, qty: 1 }).hold, { id: 'a', name: 'Anvil', tons: 4, qty: 1 }).hold; expect(sortBy(a, 'name')[0].id).toBe('a'); expect(sortBy(a, 'tons')[0].id).toBe('a'); });
});
