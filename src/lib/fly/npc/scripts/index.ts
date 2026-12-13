import type { Node } from '../script';
import { SCRIPTS_A } from './a';
import { SCRIPTS_B } from './b';
import { SCRIPTS_C } from './c';
import { SCRIPTS_AMBIENT } from './ambient';
export const ALL_NODES: Node[] = [...SCRIPTS_A, ...SCRIPTS_B, ...SCRIPTS_C, ...SCRIPTS_AMBIENT];
export const byId = (id: string) => ALL_NODES.find((n) => n.id === id);
export const PEOPLE = [...new Set(SCRIPTS_A.concat(SCRIPTS_B, SCRIPTS_C).map((n) => n.npc))];
export const AMBIENT_ROLES = [...new Set(SCRIPTS_AMBIENT.map((n) => n.npc))];
