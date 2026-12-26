"""把 arttest.mjs 从真实游戏 Canvas 抓出的 8 张帧拼成动图与联系表。
用法：先跑 arttest.mjs（会留下 shots/_swim-east-00.png … 07.png），再运行本脚本。
"""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SHOTS = ROOT / "shots"
frames = []
for i in range(8):
    path = SHOTS / f"_swim-east-{i:02d}.png"
    if not path.exists():
        raise SystemExit(f"missing captured frame: {path}")
    frames.append(Image.open(path).convert("RGB"))

# 游戏内预览：抓到的就是实际画面（深海底、像素小鲸灵、珊瑚刃和光晕），不是精灵图直接拼贴。
large = [f.resize((f.width * 2, f.height * 2), Image.Resampling.NEAREST) for f in frames]
large[0].save(SHOTS / "31-lumi-swim-in-game.gif", save_all=True, append_images=large[1:], duration=105, loop=0, optimize=False)

# 联系表：上排帧 0–3，下排帧 4–7，深色留白。
w, h = large[0].size
gap = 18
pad = 22
sheet = Image.new("RGB", (w * 4 + gap * 5, h * 2 + gap * 3), (3, 15, 27))
for i, f in enumerate(large):
    col, row = i % 4, i // 4
    sheet.paste(f, (pad + col * (w + gap), pad + row * (h + gap)))
sheet.save(SHOTS / "31-lumi-swim-in-game-contact.png", optimize=True)
print("actual-canvas frames ->", SHOTS / "31-lumi-swim-in-game.gif", "and contact sheet")
