"""把 oystertest.mjs 采集的 24 个真实 Canvas 相位合成牡蛎甩鞭 GIF 与分镜。
用法：先运行 oystertest.mjs（会在 shots 留下 _oyster-seq-00.png … 23.png），再运行本脚本。
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
SHOTS = ROOT / "shots"
paths = [SHOTS / f"_oyster-seq-{i:02d}.png" for i in range(24)]
missing = [str(p) for p in paths if not p.exists()]
if missing:
    raise SystemExit("missing captured frames: " + ", ".join(missing))
frames = [Image.open(p).convert("RGB") for p in paths]

# 两倍最近邻放大，保留像素棱角；每个相位来自游戏真实 Canvas 截图。
large = [f.resize((f.width * 2, f.height * 2), Image.Resampling.NEAREST) for f in frames]
large[0].save(SHOTS / "38-oyster-lash.gif", save_all=True, append_images=large[1:], duration=46, loop=0, optimize=False)

# 八格分镜：不展示工具界面，只保留海床、牡蛎卫兵、小鲸灵与骨骼各相位。
picks = [(0, "静止 · 原例图姿势"), (5, "抬手蓄势"), (7, "根骨先动"), (10, "鞭梢追出"), (12, "完全甩出"), (15, "回落过冲"), (20, "收鞭回弯"), (23, "归位")]
font = None
for name in ("msyh.ttc", "simhei.ttf", "arial.ttf"):
    try:
        font = ImageFont.truetype(name, 19)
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
for n, (idx, text) in enumerate(picks):
    col, row = n % cols, n // cols
    x = pad + col * (cell_w + gap)
    y = pad + row * (cell_h + label_h + gap)
    sheet.paste(frames[idx], (x, y))
    draw.text((x + cell_w / 2, y + cell_h + label_h / 2), text, fill=(190, 232, 243), font=font, anchor="mm")
sheet.save(SHOTS / "39-oyster-lash-storyboard.png", optimize=True)
print("oyster actual-canvas frames ->", "shots/38-oyster-lash.gif", "and shots/39-oyster-lash-storyboard.png")
