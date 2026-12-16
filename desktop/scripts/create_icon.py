from pathlib import Path
import shutil

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
PROJECT = ROOT.parent
MEDIA = PROJECT / "frontend" / "public" / "media"
BUILD = ROOT / "build"
BUILD.mkdir(parents=True, exist_ok=True)

with Image.open(MEDIA / "app-icon.jpg") as source:
    source = source.convert("RGB")
    side = min(source.size)
    left = (source.width - side) // 2
    top = (source.height - side) // 2
    square = source.crop((left, top, left + side, top + side))
    icon = square.resize((512, 512), Image.Resampling.LANCZOS)
    icon.save(BUILD / "icon.png")
    icon.save(BUILD / "icon.ico", sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
    icon.resize((128, 128), Image.Resampling.LANCZOS).save(PROJECT / "frontend" / "public" / "favicon.png")
    icon.resize((180, 180), Image.Resampling.LANCZOS).save(PROJECT / "frontend" / "public" / "apple-touch-icon.png")

with Image.open(MEDIA / "loading.gif") as animation:
    animation.seek(0)
    animation.convert("RGBA").save(MEDIA / "loading-static.png", optimize=True)

shutil.copyfile(MEDIA / "loading.gif", BUILD / "loading.gif")
shutil.copyfile(MEDIA / "loading-static.png", BUILD / "loading-static.png")
print(BUILD / "icon.ico")
