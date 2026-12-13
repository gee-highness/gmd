// src/lib/fly/npc/cast.ts
// The people of the Vault: ship dealers, pilots and crew, built on the same V-Me VRoid bodies and look colours Shesha uses for its pedestrians
// (public/fly/people/*.glb: base-male, base-female, hair-male, sample-d, sample-e). Each NPC fronts a set of ships and has a voice-of-character line.
import { STYLE_OF, rosterById, type Playstyle } from '../ships/roster';
export const BODIES = ['base-male', 'base-female', 'hair-male', 'sample-e', 'sample-d'] as const;
export type Body = (typeof BODIES)[number];
export interface Npc { id: string; name: string; role: string; body: Body; skin: string; hair: string; clothes: string; home: string; styles: Playstyle[]; line: string }
const N = (id: string, name: string, role: string, body: Body, skin: string, hair: string, clothes: string, home: string, styles: Playstyle[], line: string): Npc => ({ id, name, role, body, skin, hair, clothes, home, styles, line });
export const CAST: Npc[] = [
	N('amara', 'Amara Okafor', 'Starter-ship dealer', 'base-female', '#6e4228', '#1c1412', '#f3eefb', 'Nairobi Skyport', ['trade', 'social'], 'Everyone starts somewhere. Mine starts with a Kestrel and a full tank.'),
	N('mateus', 'Mateus Oliveira', 'Cargo broker', 'base-male', '#a8724a', '#151010', '#f77f00', 'Alcântara', ['trade'], 'Ore, grain, medicine: it all moves if the margin is right.'),
	N('priya', 'Priya Raghavan', 'Rescue chief', 'sample-d', '#9a6a44', '#1a1210', '#f4f6fb', 'Sriharikota', ['rescue'], 'Somebody is always in trouble out there. Be the one who answers.'),
	N('ivan', 'Ivan Petrov', 'Foreman', 'sample-e', '#d9a47e', '#8a7a68', '#6a4c93', 'Baikonur-Tyuratam', ['industry', 'build'], 'A rock is just a bank that hasn\'t opened yet.'),
	N('elena', 'Elena Rossi', 'Survey director', 'base-female', '#e6b48c', '#3a2a1e', '#6c5ce7', 'Esrange Arc', ['explore', 'science'], 'Every blank on the chart is a question with a price on it.'),
	N('kenji', 'Kenji Tanaka', 'Racing agent', 'hair-male', '#d9a98a', '#141012', '#232136', 'Singapore Sky Dock', ['racing'], 'Lap times don\'t care how you feel.'),
	N('layla', 'Layla Haddad', 'Fixer', 'base-female', '#b98560', '#1a1210', '#ffb3cf', 'Dubai Spire', ['stealth', 'social'], 'I never ask what\'s in the crate. It keeps my memory clean.'),
	N('jack', 'Jack Mitchell', 'Marshal', 'base-male', '#d8a27c', '#5a4030', '#1f2a44', 'Canaveral Gate', ['combat'], 'Law is whatever the best-armed ship in range says it is. Be that ship.'),
	N('hannah', 'Dr Hannah Lindqvist', 'Science officer', 'sample-d', '#f0c8a8', '#c8a058', '#2d2a3a', 'Esrange Arc', ['science', 'explore'], 'Run it twice. The second result pays half, but it also tells you the first was real.'),
	N('li', 'Li Wei', 'Fleet quartermaster', 'sample-e', '#e0b48c', '#121010', '#3d5a80', 'Wenchang Ring', ['combat', 'build'], 'One ship is a pilot. Ten ships is a navy.'),
	N('camille', 'Camille Laurent', 'Colony planner', 'base-female', '#e8bc98', '#4a3022', '#1d3557', 'Kourou Reach', ['build', 'social'], 'Nobody arrives anywhere. They build it, and then they\'ve arrived.'),
	N('tama', 'Tama Rangi', 'Salvage king', 'hair-male', '#a8724a', '#121010', '#f4f1ea', 'Mahia Point', ['industry', 'stealth'], 'Wreck for you, treasure for me. We can both be happy.'),
	N('thandi', 'Thandi Dlamini', 'Hub warden', 'base-female', '#7a4a32', '#1c1412', '#f3eefb', 'Mbabane Hub', ['rescue', 'social'], 'Welcome home. Eswatini was here before the dock, and the kettle is always on.'),
];
export const npcById = (id: string) => CAST.find((n) => n.id === id);
/** The NPC who sells / flies a ship: the first whose styles overlap the ship's, spread evenly so every NPC fronts several ships. */
export function dealerFor(shipId: string): Npc {
	const st = STYLE_OF[shipId] ?? [], s = rosterById(shipId), pool = CAST.filter((n) => n.styles.some((x) => st.includes(x))), list = pool.length ? pool : CAST;
	let h = 0; for (const c of shipId) h = (h * 31 + c.charCodeAt(0)) >>> 0; void s; return list[h % list.length];
}
