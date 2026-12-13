# Generate every NPC/AI line with edge-tts.   pip install edge-tts   then   python generate.py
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
