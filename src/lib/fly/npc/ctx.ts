import type { Save } from '../game/career';
export const crewIds = (s: Pick<Save, 'crew'>) => (s.crew ?? []).map((c) => c.id);
