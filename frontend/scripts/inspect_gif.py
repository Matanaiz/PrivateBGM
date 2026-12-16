from pathlib import Path

from PIL import Image, ImageDraw, ImageSequence

root = Path(__file__).resolve().parents[1]
source = root / "public" / "media" / "loading.gif"
output = root / "test-results" / "loading-contact-sheet.png"
output.parent.mkdir(parents=True, exist_ok=True)

with Image.open(source) as gif:
    frames = [frame.copy().convert("RGB") for frame in ImageSequence.Iterator(gif)]
    durations = [frame.info.get("duration", 0) for frame in ImageSequence.Iterator(gif)]

indices = sorted({round(index * (len(frames) - 1) / 7) for index in range(8)})
sheet = Image.new("RGB", (4 * 170, 2 * 195), "white")
draw = ImageDraw.Draw(sheet)
for position, index in enumerate(indices):
    frame = frames[index]
    frame.thumbnail((160, 160))
    x = (position % 4) * 170 + (170 - frame.width) // 2
    y = (position // 4) * 195
    sheet.paste(frame, (x, y))
    draw.text(((position % 4) * 170 + 8, y + 166), f"Frame {index + 1}", fill="#34443f")
sheet.save(output)
print(f"frames={len(frames)}, duration_ms={sum(durations)}, size={frames[0].size}, preview={output}")
