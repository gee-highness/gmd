// Voice casting and the manifest the player's laptop uses to record every line (edge-tts voice names; swap for any TTS). Accents are deliberately international.
import { ALL_NODES } from './scripts';
import type { Mood, Node } from './script';
export const VOICES: Record<string, string> = {
	amara: 'en-KE-AsiliaNeural', mateus: 'en-US-BrianNeural', priya: 'en-IN-NeerjaNeural', ivan: 'en-GB-ThomasNeural', elena: 'en-GB-SoniaNeural', kenji: 'en-SG-WayneNeural', layla: 'en-GB-LibbyNeural',
	jack: 'en-US-GuyNeural', hannah: 'en-IE-EmilyNeural', li: 'en-SG-LunaNeural', camille: 'en-CA-ClaraNeural', tama: 'en-NZ-MitchellNeural', thandi: 'en-ZA-LeahNeural',
	tower: 'en-GB-RyanNeural', patrol: 'en-AU-WilliamNeural', pirate: 'en-IE-ConnorNeural', trader: 'en-NG-AbeoNeural', dock: 'en-ZA-LukeNeural', pa: 'en-US-AriaNeural', customs: 'en-IN-PrabhatNeural',
	medic: 'en-NZ-MollyNeural', mayday: 'en-NG-EzinneNeural', rival: 'en-AU-NatashaNeural', tourist: 'en-CA-LiamNeural', drone: 'en-US-ChristopherNeural', mission: 'en-US-EmmaMultilingualNeural',
};
/** Mood to prosody. edge-tts takes rate and pitch offsets. */
export const PROSODY: Record<Mood, { rate: string; pitch: string }> = { neutral: { rate: '+0%', pitch: '+0Hz' }, warm: { rate: '-4%', pitch: '+0Hz' }, cold: { rate: '-6%', pitch: '-4Hz' }, tense: { rate: '+6%', pitch: '+2Hz' }, excited: { rate: '+10%', pitch: '+4Hz' }, sad: { rate: '-12%', pitch: '-4Hz' }, angry: { rate: '+4%', pitch: '-2Hz' }, amused: { rate: '+2%', pitch: '+2Hz' }, urgent: { rate: '+14%', pitch: '+3Hz' }, calm: { rate: '-6%', pitch: '-1Hz' } };
const FILL: Record<string, string> = { callsign: 'pilot', pad: 'four', name: 'the freighter' };
/** What the voice actually says: dynamic slots are filled with a neutral word so one recording works everywhere. */
export const spoken = (text: string) => text.replace(/\{(\w+)\}/g, (_, k) => FILL[k] ?? '');
export const fileFor = (n: Node) => `${n.npc}/${n.id.slice(n.npc.length + 1)}.mp3`;
export interface Row { id: string; npc: string; topic: string; voice: string; rate: string; pitch: string; mood: Mood; text: string; file: string }
export const manifest = (nodes: Node[] = ALL_NODES): Row[] => nodes.map((n) => ({ id: n.id, npc: n.npc, topic: n.topic, voice: VOICES[n.npc], ...PROSODY[n.mood], mood: n.mood, text: spoken(n.text), file: fileFor(n) }));
export const csv = (rows: Row[]) => ['id,npc,voice,rate,pitch,file,text', ...rows.map((r) => [r.id, r.npc, r.voice, r.rate, r.pitch, r.file, `"${r.text.replace(/"/g, '""')}"`].join(','))].join('\n');
export const pythonScript = () => `# Generate every NPC/AI line with edge-tts.   pip install edge-tts   then   python generate.py
# Skips files that already exist, so you can stop and resume. Output goes to ./voice/<npc>/<line>.mp3
import asyncio, json, os, edge_tts
rows = json.load(open('manifest.json', encoding='utf-8'))
async def one(r, sem):
    path = os.path.join('voice', r['file'])
    if os.path.exists(path): return
    os.makedirs(os.path.dirname(path), exist_ok=True)
    async with sem:
        try:
            await edge_tts.Communicate(r['text'], r['voice'], rate=r['rate'], pitch=r['pitch']).save(path)
            print('ok', r['id'])
        except Exception as e:
            print('FAILED', r['id'], e)
async def main():
    sem = asyncio.Semaphore(4)
    await asyncio.gather(*(one(r, sem) for r in rows))
asyncio.run(main())
`;
