"""Puts numbered frames side by side, to look at a moment as a film: film.py out.jpg columns width frame..."""
import sys
from PIL import Image, ImageDraw

out, columns, width, *files = sys.argv[1:]
columns, width = int(columns), int(width)
frames = [Image.open(f).convert("RGB") for f in files]
height = round(width * frames[0].height / frames[0].width)
rows = -(-len(frames) // columns)
sheet = Image.new("RGB", (columns * (width + 4), rows * (height + 4)), "white")
draw = ImageDraw.Draw(sheet)
for i, frame in enumerate(frames):
    x, y = (i % columns) * (width + 4), (i // columns) * (height + 4)
    sheet.paste(frame.resize((width, height), Image.LANCZOS), (x, y))
    draw.rectangle((x, y, x + 22, y + 13), fill="black")
    draw.text((x + 3, y + 1), str(i + 1), fill="white")
sheet.save(out, quality=88)
