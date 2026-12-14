import { describe, expect, it } from 'vitest';
import { move, repeater, stickDir, type Item } from './padnav';
const g: Item[] = [{ id: 'a', x: 0, y: 0 }, { id: 'b', x: 100, y: 0 }, { id: 'c', x: 0, y: 100 }, { id: 'd', x: 100, y: 100, disabled: true }];
describe('padnav', () => {
	it('moves spatially', () => { expect(move(g, 'a', 'right')).toBe('b'); expect(move(g, 'a', 'down')).toBe('c'); expect(move(g, 'b', 'down')).toBe('c'); });
	it('stays at edge and skips disabled', () => { expect(move(g, 'a', 'up')).toBe('a'); expect(move(g, 'c', 'right')).toBe('b'); });
	it('starts at first when nothing focused, null when empty', () => { expect(move(g, null, 'down')).toBe('a'); expect(move([], null, 'up')).toBeNull(); });
	it('stick deadzone', () => { expect(stickDir(0.2, 0.1)).toBeNull(); expect(stickDir(0.9, 0.2)).toBe('right'); expect(stickDir(NaN, 1)).toBeNull(); });
	it('repeater', () => { const r = repeater(400, 100); expect(r(true, 0)).toBe(true); expect(r(true, 100)).toBe(false); expect(r(true, 400)).toBe(true); expect(r(true, 450)).toBe(false); expect(r(true, 500)).toBe(true); expect(r(false, 600)).toBe(false); expect(r(true, 700)).toBe(true); });
});
