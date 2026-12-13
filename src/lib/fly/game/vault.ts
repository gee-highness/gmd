// Vault tiers, spawn rules, parked-ship persistence and insurance claims.
import type { Save } from './career';
export interface VaultTier { id: number; name: string; price: number; slots: number }
export const VAULT: VaultTier[] = [{ id: 0, name: 'Apartment', price: 0, slots: 1 }, { id: 1, name: 'Depot', price: 25_000, slots: 3 }, { id: 2, name: 'Fleet hall', price: 150_000, slots: 8 }, { id: 3, name: 'Orbital Vault', price: 1_000_000, slots: 20 }];
export const vaultTier = (id: number) => VAULT[Math.max(0, Math.min(3, id))];
export function buyVault(credits: number, have: number): { tier: number; credits: number; error?: string } { const next = VAULT[have + 1]; if (!next) return { tier: have, credits, error: 'Top tier already' }; if (credits < next.price) return { tier: have, credits, error: `Needs ${next.price} cr` }; return { tier: next.id, credits: credits - next.price }; }
export interface Parked { shipId: string; place: string; day: number; marker: boolean }
export interface Spawn { place: string; reason: string }
/** Always the Vault, unless "resume where I left" is on and a parked ship exists. */
export const spawnFor = (vaultPlace: string, parked: Parked | undefined, resume: boolean, shipId: string): Spawn => (resume && parked && parked.shipId === shipId ? { place: parked.place, reason: 'resume' } : { place: vaultPlace, reason: 'vault' });
export const park = (list: Parked[], p: Omit<Parked, 'marker'>): Parked[] => [...list.filter((x) => x.shipId !== p.shipId), { ...p, marker: true }];
export interface Claim { shipId: string; filedDay: number; readyDay: number; fee: number }
export const CLAIM_DAYS = 3;
/** Destroyed ship: the insurer replaces it after a timer, for a fee of 5% of its price. */
export const fileClaim = (shipId: string, priceCr: number, day: number): Claim => ({ shipId, filedDay: day, readyDay: day + CLAIM_DAYS, fee: Math.round(priceCr * 0.05) });
export function collectClaim(c: Claim, day: number, credits: number): { ok: boolean; credits: number; why?: string } { if (day < c.readyDay) return { ok: false, credits, why: `Ready in ${(c.readyDay - day).toFixed(1)} days` }; if (credits < c.fee) return { ok: false, credits, why: `Fee ${c.fee} cr` }; return { ok: true, credits: credits - c.fee }; }
export const slotsFree = (s: Pick<Save, 'hangar'>, tier: number) => vaultTier(tier).slots - s.hangar.owned.length;
