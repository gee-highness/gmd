// Scripts, part 3: every AI voice that is not a named person. Tower, patrol, pirates, traders, dock crews, station PA, customs, medics, mayday callers, rivals, tourists, mission barks.
// `topic` is the situation, `when` reads memory (e.g. whether you helped a mayday), and variants of the same situation are picked by seed without repeating.
import { line, type Node } from '../script';
const mk = (id: string) => (l: string, topic: string, text: string, o: Parameters<typeof line>[4] = {}) => line(id, l, topic, text, { ambient: true, ...o });
const T = mk('tower'), P = mk('patrol'), R = mk('pirate'), TR = mk('trader'), DK = mk('dock'), PA = mk('pa'), CU = mk('customs'), MD = mk('medic'), MY = mk('mayday'), RV = mk('rival'), TO = mk('tourist'), MS = mk('mission'), DR = mk('drone');
export const SCRIPTS_AMBIENT: Node[] = [
	// ----- Traffic control
	T('hail1', 'hail', `{callsign}, Tower. You are on my scope. State your intentions.`), T('hail2', 'hail', `Unidentified ship, this is Tower. Say your callsign and your business.`, { when: 'wanted>=1', p: 2, mood: 'tense' }),
	T('appr1', 'approach', `{callsign}, you are cleared to approach. Hold at the marker and wait for pad assignment.`), T('appr2', 'approach', `{callsign}, welcome back. Same pad as last time. Take your time.`, { when: 'ev:docked_well>=3', p: 2, mood: 'warm' }),
	T('hold1', 'hold', `{callsign}, hold position. Traffic ahead. I will call you.`, { mood: 'calm' }), T('hold2', 'hold', `{callsign}, I said hold. Your closing speed is too high.`, { p: 2, mood: 'tense' }),
	T('clear1', 'cleared', `{callsign}, pad {pad}, cleared to land. Wind is light and variable.`), T('clear2', 'cleared', `{callsign}, you are cleared to dock. Collar is open.`, { when: 'place:station', p: 2 }),
	T('speed', 'warn_speed', `{callsign}, reduce speed, you are inside the approach corridor.`, { mood: 'tense' }), T('lane', 'warn_lane', `{callsign}, you are off the lane. Return to the marked corridor.`, { mood: 'tense' }),
	T('depart', 'depart', `{callsign}, you are cleared for departure. Keep the lane and climb at will.`), T('thanks', 'thanks', `Nicely done, {callsign}. Fly safe.`, { when: 'ev:docked_well>=1', mood: 'warm' }),
	T('deny', 'deny', `{callsign}, request denied. Your heat is too high. Contact the marshal.`, { when: 'wanted>=2', p: 5, mood: 'cold' }),
	// ----- Patrol
	P('hail', 'hail', `Patrol cutter to {callsign}. Stand by for scan.`), P('scan', 'scan', `Scanning. Please keep your hold unsealed.`, { mood: 'calm' }), P('clean', 'clean', `You are clear, {callsign}. Safe travels.`, { mood: 'warm' }),
	P('cargo', 'illegal', `Illegal cargo detected. Cut thrust and prepare to be boarded.`, { mood: 'cold' }), P('pursue', 'pursue', `{callsign}, this is law enforcement. Stop your ship now.`, { when: 'wanted>=3', p: 3, mood: 'angry' }),
	P('known', 'hail', `Oh, it is you. You gave us a good mayday response last month. Carry on.`, { when: 'ev:rescue>=1 & wanted<1', p: 4, mood: 'warm' }), P('fine', 'fine', `You are fined for entering a protected zone. Pay at the court, no further action.`, { mood: 'neutral' }),
	P('thanks', 'thanks', `Thanks for your help out there, {callsign}.`, { when: 'ev:helped_npc>=1', mood: 'warm' }),
	// ----- Pirates
	R('hail', 'hail', `Hello, friend. Cargo, please. Nobody has to bleed for it.`, { mood: 'amused' }), R('demand', 'demand', `Cut your drive and open the hold. We take forty percent and wave you on.`, { mood: 'cold' }),
	R('known', 'hail', `I know that ship. You are the one who paid the marshal. We do not like that.`, { when: 'ev:rescue>=2 & ev:crime<1', p: 3, mood: 'angry' }),
	R('friend', 'hail', `{callsign}. I remember you from Grey Anchor. Go on. Tell the others we are friends.`, { when: 'ev:smuggle>=2 & ev:crime>=1', p: 4, mood: 'warm' }),
	R('flee', 'flee', `Damn. Not worth it. Break off, break off.`, { mood: 'urgent' }), R('fight', 'fight', `Last chance. Cut your engines.`, { mood: 'angry' }),
	R('comply', 'comply', `Pleasure doing business.`, { mood: 'amused' }),
	// ----- Traders
	TR('hail', 'hail', `Trader {name} to {callsign}. Anything to swap?`), TR('buy', 'buy', `Fresh from the foundry. Prices are fair. I will not beat the market and I will not rob you.`, { mood: 'calm' }),
	TR('warn', 'warn', `Heads up, there are pirates on the Moon lane. I got out with half my hold.`), TR('thanks', 'thanks', `You saved my cargo. Take this, no argument.`, { when: 'ev:rescue>=1', p: 3, mood: 'warm' }),
	// ----- Dock crew
	DK('hello', 'greet', `Pad crew here. You are on the board, ten minutes to refuel.`), DK('fuel', 'fuel', `Fuel line is on. Do not touch the green knob, it is not a joke.`, { mood: 'amused' }),
	DK('done', 'done', `All set. Clear to taxi. Pad is yours, go on.`), DK('crash', 'crash', `We have a ship down on pad four. Fire crew, go!`, { mood: 'urgent' }),
	// ----- Station PA
	PA('arrive', 'announce', `Attention. Arrival from Earth, docking at bay two. Passengers, mind the gap.`, { mood: 'calm' }), PA('leak', 'alert', `Pressure leak in module C. Seal the hatches. Repeat, seal the hatches.`, { mood: 'urgent' }),
	PA('debris', 'alert', `Debris advisory. A fragmentation cloud will cross our orbit in four minutes. Take shelter in the core.`, { mood: 'urgent' }), PA('closing', 'announce', `Market closes in ten minutes. Final calls on cargo.`),
	PA('night', 'announce', `Station night cycle begins. Quiet hours until oh-six-hundred.`, { when: 'night', p: 2, mood: 'calm' }),
	// ----- Customs, medics, mayday callers, rivals, tourists, drones
	CU('hail', 'inspect', `Customs inspection. Hold open, manifest ready, no surprises.`), CU('pass', 'pass', `All in order. Welcome in.`, { mood: 'warm' }), CU('seize', 'seize', `Undeclared goods. They are confiscated. You may appeal at the court.`, { mood: 'cold' }),
	MD('hail', 'greet', `Medbay. Bring them in. Do not move them if you can help it.`, { mood: 'urgent' }), MD('done', 'done', `They are stable. You did the right thing.`, { mood: 'warm' }),
	MY('call', 'call', `Mayday, mayday, mayday. This is {name}. Lost coolant, drifting, six aboard. Anybody?`, { mood: 'urgent' }), MY('help', 'help', `We see you. Thank God. Matching speed, standing by.`, { mood: 'urgent' }),
	MY('thanks', 'thanks', `You saved us. We will not forget this.`, { mood: 'warm', fx: [] }), MY('lost', 'lost', `Signal fading. If anyone hears this...`, { mood: 'sad' }),
	RV('hail', 'hail', `You again. Let us see who gets the contract this time.`, { mood: 'amused' }), RV('win', 'win', `Good run. Next one is mine.`, { mood: 'warm' }), RV('lose', 'lose', `Ha. Not bad, pilot.`, { mood: 'amused' }),
	TO('hello', 'greet', `Excuse me, are we nearly there? The view is wonderful, but I need a bathroom.`, { mood: 'amused' }), TO('thanks', 'thanks', `Best tour ever, five stars.`, { mood: 'excited' }), TO('scare', 'scare', `Is that supposed to make that noise?`, { mood: 'tense' }),
	DR('beep', 'status', `Drone online. Awaiting task.`, { mood: 'neutral' }), DR('done', 'done', `Task complete. Returning to station.`, { mood: 'neutral' }),
	// ----- Mission barks (system voice)
	MS('accept', 'accept', `Contract accepted. Destination is on your map.`), MS('done', 'complete', `Contract complete. Payment transferred.`, { mood: 'warm' }), MS('fail', 'fail', `Contract failed. No payment.`, { mood: 'cold' }),
	MS('late', 'late', `You are running late. The client has been notified.`, { mood: 'tense' }), MS('wanted', 'warn', `You are wanted in this zone. Expect a response.`, { mood: 'tense' }),
	MS('heritage', 'warn', `Heritage buffer ahead. Landing is prohibited. A fine applies.`, { mood: 'tense' }), MS('debris', 'warn', `Collision warning. Debris on your trajectory. Burn now.`, { mood: 'urgent' }),
	MS('fuel', 'warn', `Fuel low. Dock to refuel, or reduce thrust.`, { mood: 'urgent' }), MS('heat', 'warn', `Hull temperature rising. Reduce speed.`, { mood: 'urgent' }),
];
