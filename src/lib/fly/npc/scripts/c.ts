// Scripts, part 4: how each person greets you at every relationship tier (friend, wary, hostile), so no state is ever left without a voice, plus a few extra topics.
import { line, type Node } from '../script';
const mk = (id: string) => (l: string, topic: string, text: string, o: Parameters<typeof line>[4] = {}) => line(id, l, topic, text, o);
const rows: Record<string, [string, string, string]> = {
	amara: [`Good to see you. I have kept the kettle warm.`, `I hear things. I would rather hear them from you.`, `I would rather you took your business elsewhere.`],
	mateus: [`Good. A friendly face and a punctual one. Rare combination.`, `Business is business, pilot. But I am keeping my eye on my hold.`, `Not you. Not today, not next week.`],
	priya: [`Pilot. Good to see you. Tea?`, `I am not sure about you yet. I will say that kindly.`, `You are not welcome in my bay.`],
	ivan: [`Ah, friend. Come, watch the weld.`, `You are watched. That is not an insult, it is a safety rule.`, `Out. Do not touch anything on the way.`],
	elena: [`Welcome. Always glad of fresh eyes on the map.`, `I would like to believe you, pilot. Convince me with data.`, `I have nothing to say to you.`],
	kenji: [`There you are. I was just about to time somebody slower.`, `Lap times are public. So is your reputation. Neither is flattering.`, `Not interested in racing you. Not interested in you at all.`],
	layla: [`Hello, darling. Come in out of the light.`, `I hear things about you that I do not like. Say something to change my mind.`, `We have nothing to discuss. Please leave.`],
	jack: [`Pilot. Good to see a familiar face on the right side of the line.`, `I am watching you, pilot. Not unkindly, but closely.`, `Step away from the ship. Slowly.`],
	hannah: [`Welcome, welcome. The kettle is on and the data is cold.`, `I would like to believe in your measurements. Please give me a reason.`, `I do not wish to speak with you.`],
	li: [`Pilot. Your account is in good order. I am almost smiling.`, `Your paperwork is a mess and your name is a rumour. Tidy one of them.`, `Do not ask for anything. Leave the bay.`],
	camille: [`Pilot. You always bring something useful. Come, sit.`, `The colony remembers who helped and who did not. I am still deciding which you are.`, `We cannot help you. Please go.`],
	tama: [`Oi. Good to see you, mate. Grab a seat.`, `Ah. You. The one who does not return the borrowed gear.`, `Get off my land.`],
	thandi: [`Welcome, welcome. The hub is glad to have you.`, `Pilot. Be careful on my pads. People are talking.`, `You are not welcome at this hub.`],
};
export const SCRIPTS_C: Node[] = [
	...Object.entries(rows).flatMap(([id, [f, w, h]]) => [mk(id)('tf', 'greet', f, { when: 'tier:friend', p: 2, mood: 'warm' }), mk(id)('tw', 'greet', w, { when: 'tier:wary', p: 2, mood: 'cold' }), mk(id)('th', 'greet', h, { when: 'tier:hostile', p: 3, mood: 'angry' })]),
	mk('mateus')('history2', 'history', `A hold that arrives sealed and early is the only reference I read. Yours has been both, twice.`, { when: 'ev:deliver>=5', p: 2, mood: 'warm' }),
	mk('mateus')('price', 'advice', `Spices, data cores, art: small boxes, big margins. The price of a ton of grain moves slowly. The price of a briefcase moves like weather.`, { when: 'talks>=1', p: 2, mood: 'amused' }),
];
SCRIPTS_C.push(
	mk('ivan')('crash', 'history', `You scratched a hull on my dock. It buffs out. It is the habit that does not.`, { when: 'ev:crashed>=1', p: 3, mood: 'cold' }),
	mk('ivan')('contract', 'history', `Contracts completed, bolts torqued, no complaints. That is a good file.`, { when: 'ev:contract>=3', p: 3, mood: 'warm' }),
	mk('ivan')('safety', 'advice', `Wear your suit even in the dock. The one day you do not is the day the line parts.`, { when: 'talks>=3', p: 2, mood: 'urgent' }),
	mk('ivan')('kind', 'personal', `You remember my mother's kitchen story. She would like you. She likes anyone who listens to a man talk about rivets.`, { when: 'fond>=30', p: 3, mood: 'warm' }),
);
SCRIPTS_C.push(
	mk('elena')('crash', 'history', `Your survey ship came back with a dent and a good dataset. I will take both, and I will ask you to take fewer risks.`, { when: 'ev:crashed>=1 & ev:science>=1', p: 3, mood: 'amused' }),
	mk('elena')('ratio', 'advice', `The map is only as good as its worst tile. Fill the holes before you polish the highlights.`, { when: 'talks>=3', p: 2 }),
	mk('kenji')('crash', 'history', `You clipped a gate. It happens. The ones who do not clip a gate are the ones who never go fast.`, { when: 'ev:crashed>=1', p: 3, mood: 'amused' }),
	mk('kenji')('tyre', 'advice', `Smooth inputs beat clever ones. The fastest pilot I know barely seems to move the stick.`, { when: 'talks>=3', p: 2, mood: 'calm' }),
	mk('kenji')('rival', 'history', `You raced three times and finished every one. That is more than most of my clients manage.`, { when: 'ev:raced>=3', p: 3, mood: 'warm' }),
	mk('hannah')('plume', 'advice', `A plume is a gift. It brings the ocean to you. Fly through the edge, never the middle, and let the instruments do the sampling.`, { when: 'talks>=3', p: 2, mood: 'excited' }),
	mk('hannah')('repeat', 'history', `Your second Europa transmission matched the first. That is the sound of a result being real.`, { when: 'ev:science>=4', p: 3, mood: 'warm' }),
	mk('hannah')('fine', 'history', `You landed in a protected zone. I would rather you called me first. I could have got you a permit.`, { when: 'ev:heritage_fine>=1', p: 3, mood: 'cold' }),
	mk('li')('crash2', 'history', `Your insurance premium is climbing. I can make a graph if you like. The graph will not be kind.`, { when: 'ev:crashed>=2', p: 3, mood: 'amused' }),
	mk('li')('fuel', 'advice', `Buy fuel where it is produced, not where it is needed. Everything else is a surcharge for impatience.`, { when: 'talks>=3', p: 2 }),
	mk('camille')('crew2', 'advice', `Crews quarrel when they are tired. A plant on the console, a window on the wall, sleep on schedule. Cheap fixes, huge returns.`, { when: 'talks>=3', p: 2, mood: 'warm' }),
	mk('camille')('plan', 'history', `You carried the seed bank with a hold at four degrees the whole way. That is not luck, that is care.`, { when: 'ev:deliver>=3 & trust>=20', p: 3, mood: 'warm' }),
	mk('tama')('crash', 'history', `You bent a ship? Good. Now you know what a wreck feels like from the inside.`, { when: 'ev:crashed>=1', p: 3, mood: 'amused' }),
	mk('tama')('trade', 'history', `Five wrecks recovered and every one clean. I do not say this often, but you are good at this.`, { when: 'ev:salvage>=5', p: 4, mood: 'warm' }),
	mk('thandi')('tea', 'advice', `Tea first, then trade. The hub runs on goodwill, and goodwill runs on a hot cup.`, { when: 'talks>=3', p: 2, mood: 'warm' }),
	mk('hannah')('tail', 'advice', `Watch the radiation near Jupiter. A good scientist is a live one.`, { when: 'talks>=4', p: 2, mood: 'urgent' }),
	mk('layla')('crash', 'history', `You lost a ship in a bad deal? Chin up. A good fixer forgets the loss and remembers the lesson.`, { when: 'ev:crashed>=1', p: 3, mood: 'amused' }),
	mk('layla')('rumour', 'rumour', `They say a freighter went missing near the Moon lane. Funny how nobody reports the cargo it carried.`, { when: 'trust>=10', p: 2, mood: 'amused' }),
);
SCRIPTS_C.push(mk('kenji')('weather', 'advice', `Weather changes the race. Crosswind on the approach, thin air on the climb. Read the sky before you read the gate list.`, { when: 'talks>=4', p: 2, mood: 'calm' }));
SCRIPTS_C.push(mk('camille')('power', 'advice', `Power lines are the cheapest promise a colony makes. Run them early, bury them deep, and nobody thinks about them again.`, { when: 'talks>=4', p: 2, mood: 'calm' }));
SCRIPTS_C.push(mk('tama')('tools', 'advice', `Carry a spare grapple and a patch kit. The wreck you want is always the one with the broken latch.`, { when: 'talks>=4', p: 2, mood: 'amused' }));
SCRIPTS_C.push(mk('thandi')('home', 'history', `You launched from my hub and came back safe, three times now. That is how a place becomes home.`, { when: 'ev:docked_well>=3', p: 3, mood: 'warm' }));
