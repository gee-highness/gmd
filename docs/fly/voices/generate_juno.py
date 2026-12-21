"""Juno's voice: Emma (Kokoro bf_emma), made OFFLINE on this computer. No network is allowed during the run.
Run with the studio's venv:  D:\\Code\\studio-data\\voice\\kokoro-venv\\Scripts\\python.exe docs\\fly\\voices\\generate_juno.py
It reads the sentences Juno can say straight from the game's source, plus the words and numbers her changing replies are stitched from
(src/lib/fly/wrist/junoVoice.ts plays them). Output: public/fly/voice/juno/*.mp3 and index.json. Existing clips are kept: stop and resume freely."""
import hashlib, json, pathlib, re, socket, subprocess, sys, time


def _no_network(*a, **k):
    raise RuntimeError("tried to use the network")


socket.socket.connect = socket.socket.connect_ex = socket.create_connection = socket.getaddrinfo = _no_network

ROOT = pathlib.Path(__file__).resolve().parents[3]
OUT = ROOT / "public" / "fly" / "voice" / "juno"
KO = pathlib.Path(r"D:\Code\studio-data\voice\kokoro")
VOICE, LANG = "bf_emma", "en-gb"

LINE_FILES = ["src/components/fly/JunoBar.tsx", "src/components/fly/JunoMenu.tsx", "src/components/fly/SpaceFlight.tsx",
              "src/lib/fly/wrist/copilot.ts", "src/lib/fly/wrist/assistant.ts", "src/lib/fly/wrist/callship.ts", "src/lib/fly/game/tours.ts", "src/lib/fly/wrist/junoMind.ts", "src/lib/fly/space/weather.ts", "src/components/fly/JunoBar.tsx"]
NAME_FILES = ["src/lib/fly/ships/roster.ts", "src/lib/fly/worlds/sites.ts", "src/lib/fly/worlds/bodies.ts",
              "src/lib/fly/sim/quantum.ts", "src/lib/fly/wrist/apps.ts", "src/lib/fly/game/fleet.ts"]


def norm(t: str) -> str:
    t = t.lower().replace("’", "'")
    t = re.sub(r"[^a-z0-9' ]+", " ", t)
    return re.sub(r"\s+", " ", t).strip()


def literals(src: str):
    src = re.sub(r"/\*.*?\*/", " ", src, flags=re.S)
    src = re.sub(r"^\s*//.*$", " ", src, flags=re.M)
    for m in re.finditer(r"'((?:\\.|[^'\\\n])*)'|\"((?:\\.|[^\"\\\n])*)\"|`((?:\\.|[^`\\])*)`", src):
        yield next(g for g in m.groups() if g is not None).replace("\\'", "'")


def speakable(t: str) -> bool:
    """a sentence or phrase a person could hear: has spaces or starts with a capital, and is not code, a path, a colour or a style"""
    if not re.search(r"[A-Za-z]{2}", t) or len(t) > 220:
        return False
    if re.search(r"[{}<>\[\]=#/\\_]|=>|^\s*[a-z]+:[a-z]|rgba|px\b|\(\?", t):
        return False
    return (" " in t and bool(re.match(r"^[A-Z0-9]", t))) or bool(re.search(r"[.!?]$", t))


def collect():
    phrases, words = set(), set()

    def add_words(s):
        for w in norm(s).split():
            if not w.isdigit() and len(w) < 24:
                words.add(w)

    for f in LINE_FILES:
        p = ROOT / f
        if not p.exists():
            continue
        for lit in literals(p.read_text(encoding="utf-8")):
            for chunk in re.split(r"\$\{[^}]*\}", lit):          # the fixed parts of a changing sentence
                for sentence in re.split(r"(?<=[.!?:])\s+|\s+·\s+", chunk):
                    s = sentence.strip(" ,;·-")
                    if speakable(sentence.strip()) or (" " in s and re.match(r"^[A-Za-z]", s) and not re.search(r"[{}<>=#/\\_()\[\]]", s)):
                        if 0 < len(norm(s).split()) <= 30:
                            # a question is its own clip, keyed and spoken with its mark, so it sounds like one
                            phrases.add(norm(s) + (" ?" if s.endswith("?") else ""))
                            add_words(s)
    for f in NAME_FILES:
        p = ROOT / f
        if not p.exists():
            continue
        src = p.read_text(encoding="utf-8")
        names = re.findall(r"name:\s*'((?:\\.|[^'])*)'", src) + re.findall(r"name:\s*\"([^\"]*)\"", src) + re.findall(r"\bS\('[a-z0-9-]+',\s*'([^']+)'", src)
        for n in names:
            if re.match(r"^[A-Z0-9]", n):
                phrases.add(norm(n))
                add_words(n)
    numbers = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen",
               "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty",
               "ninety", "hundred", "thousand", "million", "point", "minus", "percent", "degrees"]
    units = ["metres", "kilometres", "metres per second", "kilometres per second", "metres up", "kilometres up", "seconds", "minutes",
             "hours", "tonnes", "credits", "in orbit", "on the ground"]
    words.update(numbers)
    phrases.update(units)
    for u in units:
        add_words(u)
    return sorted((phrases | words) - {""})


def main():
    texts = collect()
    if "--list" in sys.argv:
        print(len(texts), "clips")
        print("\n".join(texts[:: max(1, len(texts) // 40)]))
        return
    import numpy as np
    import soundfile as sf
    from kokoro_onnx import Kokoro

    OUT.mkdir(parents=True, exist_ok=True)
    k = Kokoro(str(KO / "kokoro-v1.0.int8.onnx"), str(KO / "voices-v1.0.bin"))
    index, t0, made = {}, time.time(), 0
    for i, t in enumerate(texts):
        name = hashlib.sha1(t.encode()).hexdigest()[:12] + ".mp3"
        path = OUT / name
        if not path.exists():
            try:
                said = t[0].upper() + t[1:-2] + "?" if t.endswith(" ?") else t
                y, sr = k.create(said, voice=VOICE, speed=1.0, lang=LANG)
            except Exception as e:  # one odd string must not stop the run
                print("skip", repr(t), e, flush=True)
                continue
            loud = np.where(np.abs(y) > 0.012)[0]                 # trim the silence, so stitched pieces run together
            if len(loud):
                y = y[max(0, loud[0] - int(sr * 0.015)): loud[-1] + int(sr * 0.05)]
            wav = path.with_suffix(".wav")
            sf.write(wav, y, sr)
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(wav), "-ac", "1", "-b:a", "40k", str(path)], check=True)
            wav.unlink()
            made += 1
        index[t] = name
        if i % 50 == 0:
            (OUT / "index.json").write_text(json.dumps(index), encoding="utf-8")
            print(f"{i + 1}/{len(texts)} ({made} made, {time.time() - t0:.0f} s)", flush=True)
    (OUT / "index.json").write_text(json.dumps(index), encoding="utf-8")
    keep = set(index.values())
    for old in OUT.glob("*.mp3"):
        if old.name not in keep:
            old.unlink()
    print(f"finished: {len(index)} clips, {made} new, {time.time() - t0:.0f} s")


if __name__ == "__main__":
    main()
