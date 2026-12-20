// Three regulars at every hub: the old fuel hand, a rival hauler and someone who buys things without receipts. Their stories move on as you keep coming back.
export interface Regular { role: 'fuel' | 'rival' | 'fence'; name: string; line: string; chapter: number }
const NAMES = { fuel: ['Thandi Dlamini', 'Aarav Rao', 'Mireille Costa', 'Old Tane', 'Sefu Abara', 'Ingrid Lund'], rival: ['Kade Voss', 'Nomsa Fakudze', 'Ruiz Ortega', 'Wen Li', 'Petra Hale', 'Dario Quint'], fence: ['Silas', 'The Aunt', 'Moth', 'Brother Ilya', 'Penny Ash', 'Mr Okonjo'] } as const;
const ARCS: Record<Regular['role'], string[]> = {
	fuel: ['New face. Tanks are priced by the kilo, advice is free.', 'You came back. Watch your heat on the way out.', 'My knees say a storm. Fuel up before the lanes close.', 'I kept a full drum aside for you. Don\'t tell the others.', 'Forty years on this pad and you are one of the good ones.'],
	rival: ['So you are the new one taking my contracts.', 'Still flying? I had money against it.', 'Took the long lane last week. You were right about it.', 'There is a run too big for one hold. Think about it.', 'Partners. Say it once, I will not repeat it.'],
	fence: ['I don\'t know you, and you don\'t know me.', 'Some cargo likes the dark. If yours does, ask.', 'You keep your mouth shut. That is worth money.', 'A friend of mine needs a quiet pilot.', 'Whatever you bring, I will find it a home.'],
};
export const ROLES: Regular['role'][] = ['fuel', 'rival', 'fence'];
const seed = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
export const chapterOf = (visits: number) => (visits < 2 ? 0 : visits < 4 ? 1 : visits < 8 ? 2 : visits < 14 ? 3 : 4);
export function regulars(hubId: string, visits: number): Regular[] {
	return ROLES.map((role, i) => { const chapter = chapterOf(visits); return { role, name: NAMES[role][(seed(hubId) + i * 7) % NAMES[role].length], line: ARCS[role][chapter], chapter }; });
}
