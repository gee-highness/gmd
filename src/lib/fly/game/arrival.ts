// src/lib/fly/game/arrival.ts - arrival / result / crash screens: verdict to rewards, repair bill, insurance payout and rescue. Pure.
export type Verdict = 'perfect' | 'ok' | 'hard' | 'crash';
export interface ArrivalIn { verdict: Verdict; contractPay: number; fuelUsedPct: number; hullPct: number; shipValue: number; insurance: number; credits: number; insured: boolean }
export interface ArrivalOut { pay: number; bonus: number; repair: number; payout: number; lost: boolean; rescueFee: number; credits: number; lines: string[] }
const r = (n: number) => Math.round(n);
export function settle(a: ArrivalIn): ArrivalOut {
	const lines: string[] = []; let pay = 0, bonus = 0, repair = 0, payout = 0, rescueFee = 0, lost = false;
	const damage = Math.min(1, Math.max(0, 1 - a.hullPct / 100));
	if (a.verdict === 'crash') {
		lost = true; lines.push('Ship lost.');
		if (a.insured) { payout = r(a.shipValue * a.insurance); lines.push(`Insurance pays ${payout}.`); } else lines.push('No insurance: no payout.');
		rescueFee = r(Math.min(a.credits + payout, 200)); lines.push(`Rescue fee ${rescueFee}.`);
	} else {
		pay = a.verdict === 'hard' ? r(a.contractPay * 0.7) : a.contractPay; if (a.verdict === 'hard') lines.push('Hard landing: pay cut 30%.');
		if (a.verdict === 'perfect') { bonus = r(a.contractPay * 0.15); lines.push(`Perfect touchdown bonus ${bonus}.`); }
		if (a.fuelUsedPct <= 40 && a.verdict !== 'hard') { const f = r(a.contractPay * 0.05); bonus += f; lines.push(`Fuel-saver bonus ${f}.`); }
		repair = r(a.shipValue * 0.2 * damage); if (repair) lines.push(`Repairs ${repair}.`);
	}
	const credits = Math.max(0, a.credits + pay + bonus + payout - repair - rescueFee);
	return { pay, bonus, repair, payout, lost, rescueFee, credits, lines };
}
