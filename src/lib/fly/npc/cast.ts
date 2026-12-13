// src/lib/fly/npc/cast.ts
// The people of the Vault: ship dealers, pilots and crew, built on the same V-Me VRoid bodies and look colours Shesha uses for its pedestrians
// (public/fly/people/*.glb: base-male, base-female, hair-male, sample-d, sample-e). Each NPC fronts a set of ships and has a voice-of-character line.
import { STYLE_OF, rosterById, type Playstyle } from '../ships/roster';
export const BODIES = ['base-male', 'base-female', 'hair-male', 'sample-e', 'sample-d'] as const;
export type Body = (typeof BODIES)[number];
export interface Npc { id: string; name: string; role: string; body: Body; skin: string; hair: string; clothes: string; home: string; styles: Playstyle[]; line: string }
const N = (id: string, name: string, role: string, body: Body, skin: string, hair: string, clothes: string, home: string, styles: Playstyle[], line: string): Npc => ({ id, name, role, body, skin, hair, clothes, home, styles, line });
export const CAST: Npc[] = [
	N('thandi', 'Thandi Dlamini', 'Starter-ship dealer', 'base-female', '#7a4a32', '#1c1412', '#f3eefb', 'Mbabane Hub', ['trade', 'social'], 'Everyone starts somewhere. Mine starts with a Kestrel and a full tank.'),
	N('sipho', 'Sipho Nkosi', 'Cargo broker', 'base-male', '#5a3523', '#151010', '#f77f00', 'Matsapha Docks', ['trade'], 'Ore, grain, medicine: it all moves if the margin is right.'),
	N('lindiwe', 'Lindiwe Mamba', 'Rescue chief', 'sample-d', '#8a5a3c', '#1a1210', '#f4f6fb', 'Mbabane Hub', ['rescue'], 'Somebody is always in trouble out there. Be the one who answers.'),
	N('bheki', 'Bheki Shongwe', 'Foreman', 'sample-e', '#6e4228', '#bdbdbd', '#6a4c93', 'Ezulwini Yard', ['industry', 'build'], 'A rock is just a bank that hasn\'t opened yet.'),
	N('nomsa', 'Nomsa Ginindza', 'Survey director', 'base-female', '#c08457', '#2a1d16', '#6c5ce7', 'Nairobi Skyport', ['explore', 'science'], 'Every blank on the chart is a question with a price on it.'),
	N('mandla', 'Mandla Simelane', 'Racing agent', 'hair-male', '#6e4228', '#141012', '#232136', 'Singapore Sky Dock', ['racing'], 'Lap times don\'t care how you feel.'),
	N('zodwa', 'Zodwa Hlophe', 'Fixer', 'base-female', '#7a4a32', '#1a1210', '#ffb3cf', 'Dubai Spire', ['stealth', 'social'], 'I never ask what\'s in the crate. It keeps my memory clean.'),
	N('themba', 'Themba Zwane', 'Marshal', 'base-male', '#5e3a26', '#121010', '#1f2a44', 'Canaveral Gate', ['combat'], 'Law is whatever the best-armed ship in range says it is. Be that ship.'),
	N('nelisiwe', 'Nelisiwe Tsabedze', 'Science officer', 'sample-d', '#5a3523', '#151010', '#2d2a3a', 'Esrange Arc', ['science', 'explore'], 'Run it twice. The second result pays half, but it also tells you the first was real.'),
	N('sandile', 'Sandile Maseko', 'Fleet quartermaster', 'sample-e', '#7a4a32', '#1a1210', '#3d5a80', 'Wenchang Ring', ['combat', 'build'], 'One ship is a pilot. Ten ships is a navy.'),
	N('busi', 'Busisiwe Fakudze', 'Colony planner', 'base-female', '#6e4228', '#1a1210', '#1d3557', 'Kourou Reach', ['build', 'social'], 'Nobody arrives anywhere. They build it, and then they\'ve arrived.'),
	N('jabu', 'Jabu Khumalo', 'Salvage king', 'hair-male', '#4e2e1d', '#121010', '#f4f1ea', 'Baikonur-Tyuratam', ['industry', 'stealth'], 'Wreck for you, treasure for me. We can both be happy.'),
];
export const npcById = (id: string) => CAST.find((n) => n.id === id);
/** The NPC who sells / flies a ship: the first whose styles overlap the ship's, spread evenly so every NPC fronts several ships. */
export function dealerFor(shipId: string): Npc {
	const st = STYLE_OF[shipId] ?? [], s = rosterById(shipId), pool = CAST.filter((n) => n.styles.some((x) => st.includes(x))), list = pool.length ? pool : CAST;
	let h = 0; for (const c of shipId) h = (h * 31 + c.charCodeAt(0)) >>> 0; void s; return list[h % list.length];
}
