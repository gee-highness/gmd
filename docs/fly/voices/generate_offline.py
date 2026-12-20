"""Generate every NPC line OFFLINE with Kokoro (the same engine the video studio uses). No network is allowed during the run.
Run with the studio's venv:  D:\\Code\\studio-data\\voice\\kokoro-venv\\Scripts\\python.exe generate_offline.py
Output: public/fly/voice/<npc>/<line>.mp3 (what the game plays). Existing files are skipped, so it can be stopped and resumed."""
import json, pathlib, socket, subprocess, sys, time

def _no_network(*a, **k):
    raise RuntimeError("tried to use the network")
socket.socket.connect = socket.socket.connect_ex = socket.create_connection = socket.getaddrinfo = _no_network

import soundfile as sf
from kokoro_onnx import Kokoro

HERE = pathlib.Path(__file__).resolve().parent
OUT = HERE.parents[2] / "public" / "fly" / "voice"
KO = pathlib.Path(r"D:\Code\studio-data\voice\kokoro")
# NPC -> (kokoro voice, language). Accents are as close as Kokoro allows (US / UK only).
CAST = {
    "amara": ("af_nicole", "en-us"), "mateus": ("am_michael", "en-us"), "priya": ("af_sarah", "en-us"), "ivan": ("bm_george", "en-gb"),
    "elena": ("bf_emma", "en-gb"), "kenji": ("am_puck", "en-us"), "layla": ("bf_isabella", "en-gb"), "jack": ("am_adam", "en-us"),
    "hannah": ("bf_lily", "en-gb"), "li": ("af_kore", "en-us"), "camille": ("af_nova", "en-us"), "tama": ("bm_lewis", "en-gb"),
    "thandi": ("af_river", "en-us"), "tower": ("bm_daniel", "en-gb"), "patrol": ("am_eric", "en-us"), "pirate": ("bm_fable", "en-gb"),
    "trader": ("am_onyx", "en-us"), "dock": ("am_liam", "en-us"), "pa": ("af_heart", "en-us"), "customs": ("am_echo", "en-us"),
    "medic": ("af_jessica", "en-us"), "mayday": ("af_alloy", "en-us"), "rival": ("af_aoede", "en-us"), "tourist": ("am_fenrir", "en-us"),
    "drone": ("am_santa", "en-us"), "mission": ("af_bella", "en-us"),
}
rows = json.load(open(HERE / "manifest.json", encoding="utf-8"))
k = Kokoro(str(KO / "kokoro-v1.0.int8.onnx"), str(KO / "voices-v1.0.bin"))
t0, done, skipped = time.time(), 0, 0
for r in rows:
    path = OUT / r["file"]
    if path.exists():
        skipped += 1; continue
    voice, lang = CAST.get(r["npc"], ("af_heart", "en-us"))
    speed = max(0.7, min(1.3, 1.0 + float(r["rate"].rstrip("%")) / 100.0))
    path.parent.mkdir(parents=True, exist_ok=True)
    y, sr = k.create(r["text"], voice=voice, speed=speed, lang=lang)
    wav = path.with_suffix(".wav"); sf.write(wav, y, sr)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(wav), "-ac", "1", "-b:a", "96k", str(path)], check=True)
    wav.unlink(); done += 1
    print(f"ok {r['id']} ({voice}) {done}/{len(rows) - skipped}", flush=True)
print(f"finished: {done} generated, {skipped} already there, {time.time() - t0:.0f} s")
