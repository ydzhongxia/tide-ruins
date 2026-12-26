"""把 growthtest.mjs 采集的 24 个真实 Canvas 行走相位合成动图与八格分镜。
用法：先运行 growthtest.mjs（会在 shots 留下 _oyster-walk-00.png … 23.png），再运行本脚本。
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
SHOTS = ROOT / "shots"
paths = [SHOTS / f"_oyster-walk-{i:02d}.png" for i in range(24)]
missing = [str(p) for p in paths if not p.exists()]
if missing:
    raise SystemExit("missing captured frames: " + ", ".join(missing))
frames = [Image.open(p).convert("RGB") for p in paths]

# 真实 24 相位：0…345°，每 15° 一帧。整只壳向右倾→回正→向左倾→回正，并随步点轻轻抬起、落下；没有外露的脚。
frames[0].save(SHOTS / "41-oyster-walk.gif", save_all=True, append_images=frames[1:], duration=30, loop=0, optimize=False)

# 分镜：每45°取一帧，标出整壳倾身与起落的节奏。底部深色留白放中文标注。
labels = [
    "0° · 回正，壳身轻轻落下",
    "45° · 向右倾身，开始抬壳",
    "90° · 右倾至最高处",
    "135° · 右倾回落，逐渐归正",
    "180° · 回到正中，轻轻落下",
    "225° · 向左倾身，再次抬起",
    "270° · 左倾至最高处",
    "315° · 左倾回落，即将回正",
]
picks = list(range(8))
font = None
for name in ("msyh.ttc", "simhei.ttf", "arial.ttf"):
    try:
        font = ImageFont.truetype(name, 18)
        break
    except OSError:
        pass
if font is None:
    font = ImageFont.load_default()
cell_w, cell_h = frames[0].size
label_h, gap, pad = 34, 10, 16
cols, rows = 4, 2
sheet = Image.new("RGB", (pad * 2 + cols * cell_w + (cols - 1) * gap, pad * 2 + rows * (cell_h + label_h) + (rows - 1) * gap), (4, 18, 29))
draw = ImageDraw.Draw(sheet)
for n, idx in enumerate(picks):
    col, row = n % cols, n // cols
    x = pad + col * (cell_w + gap)
    y = pad + row * (cell_h + label_h + gap)
    sheet.paste(frames[idx], (x, y))
    draw.text((x + cell_w / 2, y + cell_h + label_h / 2), labels[n], fill=(190, 232, 243), font=font, anchor="mm")
sheet.save(SHOTS / "42-oyster-walk-storyboard.png", optimize=True)
print("oyster walking actual-canvas frames -> shots/41-oyster-walk.gif and shots/42-oyster-walk-storyboard.png")
