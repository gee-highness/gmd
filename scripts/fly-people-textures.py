"""Downscales the character textures the game needs: head, hands, eyes, hair, brows and lashes (no body textures)."""
import sys
from pathlib import Path
from PIL import Image

src, out = Path(sys.argv[1]), Path(sys.argv[2])


def find(stem):
    return next(p for p in src.iterdir() if p.stem == stem)


def rgb(stem, name, size):
    find_img = Image.open(find(stem)).convert("RGB").resize((size, size), Image.LANCZOS)
    find_img.save(out / name, quality=88)


def cutout(colour, alpha, name, size):
    """Colour plus an opacity map, packed as one RGBA PNG."""
    img = Image.open(find(colour)).convert("RGB").resize((size, size), Image.LANCZOS)
    img.putalpha(Image.open(find(alpha)).convert("L").resize((size, size), Image.LANCZOS))
    img.save(out / name, optimize=True)


rgb("Std_Skin_Head_Diffuse", "head.jpg", 1024)
rgb("Std_Skin_Head_Normal", "head-n.jpg", 1024)
rgb("Std_Skin_Arm_Diffuse", "hands.jpg", 512)
rgb("Std_Eye_L_Diffuse", "eye.jpg", 512)
cutout("Hair_Transparency_Diffuse", "Hair_Transparency_Opacity", "hair.png", 1024)
cutout("Female_Brow_Transparency_Diffuse", "Female_Brow_Transparency_Opacity", "brow.png", 512)
cutout("Std_Eyelash_Diffuse", "Std_Eyelash_Opacity", "lash.png", 512)
import json
from PIL import ImageStat


def mean(name):
    """Average colour of the opaque part, so the game can tint a texture to an exact colour."""
    im = Image.open(out / name)
    mask = im.getchannel("A").point(lambda a: 255 if a > 128 else 0) if im.mode == "RGBA" else None
    return [round(v / 255, 4) for v in ImageStat.Stat(im.convert("RGB"), mask).mean]


(out / "mean.json").write_text(json.dumps({k: mean(f) for k, f in (("head", "head.jpg"), ("hands", "hands.jpg"), ("hair", "hair.png"), ("brows", "brow.png"))}))
print("textures:", sum(p.stat().st_size for p in out.iterdir()) // 1024, "KB")
