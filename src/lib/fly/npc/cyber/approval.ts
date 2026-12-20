// src/lib/fly/npc/cyber/approval.ts - only designs the owner has approved are ever shown (owner, 19 Dec 2026: "only designs I approve").
// Nothing in the kit is on screen until it is approved on the design review page (/fly?designs=1). The record lives in the browser's own
// storage, so approving needs no new build. A slot with no approved option shows the bare undersuit there; blank options need no approval.
import { OPTIONS, SLOTS, blankOrganic, type Cyber, type Slot } from './catalog';

export const APPROVAL_KEY = 'fly.cyber.approved.v2'; // v1 held the approvals for the first parts; all of those were rejected on 19 Dec 2026, so the key moved on
const BLANK: Partial<Record<Slot, string>> = { head: 'clean', back: 'none', finish: 'plain' };
export type Approvals = Record<string, 1 | 0>;
const key = (slot: Slot, id: string) => `${slot}:${id}`;

let current: Approvals | null = null;
export function loadApprovals(storage: Pick<Storage, 'getItem'> | null = typeof localStorage === 'undefined' ? null : localStorage): Approvals {
	if (current) return current;
	let r: Approvals = {};
	try { const raw = storage?.getItem(APPROVAL_KEY); if (raw) { const j = JSON.parse(raw) as Record<string, unknown>; for (const [k, v] of Object.entries(j)) if (v === 1 || v === 0) r[k] = v; } } catch { r = {}; }
	current = r; return r;
}
export function saveApprovals(a: Approvals, storage: Pick<Storage, 'setItem'> | null = typeof localStorage === 'undefined' ? null : localStorage) { current = { ...a }; try { storage?.setItem(APPROVAL_KEY, JSON.stringify(a)); } catch { /* private mode: approvals last for this visit */ } }
export function resetApprovalCache() { current = null; }

export const isApproved = (slot: Slot, id: string, a: Approvals = loadApprovals()) => BLANK[slot] === id || a[key(slot, id)] === 1;
export const setApproved = (a: Approvals, slot: Slot, id: string, on: boolean): Approvals => ({ ...a, [key(slot, id)]: on ? 1 : 0 });
/** The ids of a slot that may be shown. */
export const approvedIds = (slot: Slot, a: Approvals = loadApprovals()) => OPTIONS[slot].filter((x) => isApproved(slot, x.id, a)).map((x) => x.id);
/** The body as it may be drawn and played: any option that is not approved is empty (the bare undersuit, no stats). */
export function drawable(c: Cyber, a: Approvals = loadApprovals()): Cyber {
	const out = blankOrganic(c); for (const s of SLOTS) if (!isApproved(s, out[s], a)) out[s] = '';
	return out;
}
/** Count of designs still waiting for a yes. */
export const pendingCount = (a: Approvals = loadApprovals()) => SLOTS.reduce((n, s) => n + OPTIONS[s].filter((x) => !isApproved(s, x.id, a) && a[key(s, x.id)] !== 0).length, 0);
