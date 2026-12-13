import { describe, expect, it } from 'vitest';
import { checkAll, checkCommodity, checkRoster, checkSound } from './schema';
describe('schema', () => {
	it('the shipped roster is valid and unique', () => expect(checkRoster()).toEqual([]));
	it('flags missing and bad fields', () => { expect(checkCommodity({ id: 'x', name: 'X', basePrice: -1 })).toEqual(['commodity.basePrice invalid']); expect(checkCommodity(null)[0]).toMatch(/not an object/); expect(checkSound({ id: 's', gain: 2 })).toHaveLength(1); });
	it('catches duplicate ids', () => expect(checkAll([{ id: 'a', name: 'A', basePrice: 1 }, { id: 'a', name: 'B', basePrice: 2 }], checkCommodity)).toEqual(['[1] duplicate id a']));
});
