"""渊底巨螯 · 从主人给的「张嘴怒吼」图里拆出一枚可落下的下颚。

不是把整张紫脸盖到岩甲上：只取原图的牙床、口腔、下颌与下唇，
压成和原面甲同一档的粗颗粒暗岩色；运行时接在原面甲下方，张嘴就向下伸，
合嘴便缩回到原头甲后面。上面的眼睛、额甲与轮廓仍是巨螯本来的那副。

运行：python tide-ruins/tools/make_crab_roar_art.py
输出：assets/gen/crab-roar-jaw.png、assets/gen/crab-roar-preview.png、
      assets/crab-roar-art.js
"""
from __future__ import annotations

import base64
import io
import json
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageEnhance

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "assets" / "source" / "crab-roar.jpg"
GEN = ROOT / "assets" / "gen"
OUT_JS = ROOT / "assets" / "crab-roar-art.js"
# 原图 1280×1280：只取双眼以下的口腔与下颌；下面的包络削掉两旁脸颊，
# 免得一块紫颊从背甲下面冒出来。
CROP = (360, 680, 930, 1240)
HALF_WIDTH_STOPS = ([680, 760, 900, 1000, 1100, 1240], [270, 282, 248, 205, 130, 58])
CENTER_X = 645
GRID = 9
COLORS = 48
SOLID_COVERAGE = 0.50
RELATIVE_SCALE = 0.56
MOUNT_Y = 37
INK_CUT = 240


def data_uri(img: Image.Image) -> str:
    b = io.BytesIO()
    img.save(b, format="PNG", optimize=True)
    return "data:image/png;base64," + base64.b64encode(b.getvalue()).decode("ascii")


def exterior_white(orig: Image.Image):
    """只删与白边连通的纯亮底，保留牙缝间的亮边与口腔里真实的反光。"""
    src = np.asarray(orig).astype(np.float32)
    h, w = src.shape[:2]
    ink = 255.0 - src.min(axis=2)
    light = ink < (255.0 - INK_CUT)
    exterior = np.zeros((h, w), dtype=bool)
    q = deque()
    for y in range(h):
        for x in (0, w - 1):
            if light[y, x] and not exterior[y, x]:
                exterior[y, x] = True
                q.append((y, x))
    for x in range(w):
        for y in (0, h - 1):
            if light[y, x] and not exterior[y, x]:
                exterior[y, x] = True
                q.append((y, x))
    while q:
        y, x = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w and light[ny, nx] and not exterior[ny, nx]:
                exterior[ny, nx] = True
                q.append((ny, nx))
    return ~exterior


def main():
    GEN.mkdir(parents=True, exist_ok=True)
    orig = Image.open(SOURCE).convert("RGB")
    fg = exterior_white(orig)
    x0, y0, x1, y1 = CROP
    ys, xs = np.mgrid[y0:y1, x0:x1]
    half = np.interp(ys[:, 0], HALF_WIDTH_STOPS[0], HALF_WIDTH_STOPS[1])[:, None]
    envelope = np.abs(xs - CENTER_X) < half
    f = (fg[y0:y1, x0:x1] & envelope).astype(np.float32)

    # 比整脸那版更暗、更偏岩灰：紫光只留一点点，让这颗下颚像从它自己的石甲里撑开。
    graded = ImageEnhance.Brightness(orig).enhance(0.92)
    graded = ImageEnhance.Contrast(graded).enhance(1.035)
    graded = ImageEnhance.Color(graded).enhance(0.50)
    rgb = np.asarray(graded).astype(np.float32)[y0:y1, x0:x1] * np.array([0.91, 1.055, 1.035], dtype=np.float32)
    rgb = np.clip(rgb, 0, 255)

    fh, fw = f.shape
    ow, oh = (fw + GRID - 1) // GRID, (fh + GRID - 1) // GRID
    aw, ah = ow * GRID, oh * GRID
    a = np.zeros((ah, aw), dtype=np.float32)
    a[:fh, :fw] = f
    pm = np.zeros((ah, aw, 3), dtype=np.float32)
    pm[:fh, :fw] = rgb * f[..., None]
    # 预乘空间盒平均 → 每颗粗粒保留真实的暗边，不用白色把半透明边缘洗亮。
    A = a.reshape(oh, GRID, ow, GRID).mean(axis=(1, 3))
    P = pm.reshape(oh, GRID, ow, GRID, 3).mean(axis=(1, 3))
    color = P / np.maximum(A[..., None], 1e-4)
    solid = A >= SOLID_COVERAGE
    sy, sx = np.nonzero(solid)
    xa, xb, ya, yb = int(sx.min()), int(sx.max()) + 1, int(sy.min()), int(sy.max()) + 1
    color, solid = color[ya:yb, xa:xb], solid[ya:yb, xa:xb]
    rgb_im = Image.fromarray(np.clip(color, 0, 255).astype(np.uint8), "RGB")
    q = rgb_im.quantize(colors=COLORS, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert("RGB")
    qrgb = np.asarray(q).copy()
    qrgb[~solid] = 0
    img = Image.fromarray(np.dstack([qrgb, (solid * 255).astype(np.uint8)]), "RGBA")
    png = GEN / "crab-roar-jaw.png"
    img.save(png, optimize=True)
    lw, lh = img.size
    actual_colors = len(img.getcolors(100000)) - (1 if img.getpixel((0, 0))[3] == 0 else 0)
    box = [x0 + xa * GRID, y0 + ya * GRID, x0 + xb * GRID, y0 + yb * GRID]
    print("roar jaw RGBA", img.size, "colors", actual_colors, "PNG bytes", png.stat().st_size,
          "sourceBox", box, "opaque/transparent", int(solid.sum()), int((~solid).sum()))
    uri = data_uri(img)
    manifest = {
        "version": 2, "type": "crab-roar-jaw",
        "display": {"scale": RELATIVE_SCALE, "mountY": MOUNT_Y},
        "pixelGrid": GRID, "colors": COLORS, "quantizedColors": actual_colors,
        "sourceSize": [orig.width, orig.height],
        "sprite": {"w": lw, "h": lh, "anchor": [lw / 2, 0], "uri": uri, "sourceBox": box},
        "credit": "主人 2026-12-26 提供的张嘴怒吼图：只拆取牙床、口腔与下颌，去掉整脸和紫颊；9px预乘盒平均、48色不抖动、硬透明。冷却暗岩色，与原头甲和岩体系对齐；怒吼时从原面甲下方落下，不再替换整张脸",
    }
    OUT_JS.write_text("/* 自动生成：python tide-ruins/tools/make_crab_roar_art.py */\nwindow.TIDE_ART_CRAB_ROAR="
                      + json.dumps(manifest, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")

    # 深海底预览：原素材小稿 / 拆出的下颌粗像素 / 与原头甲合体的建议大小。
    pw, ph = 1120, 420
    bg = np.zeros((ph, pw, 4), dtype=np.uint8)
    yy, xx = np.mgrid[0:ph, 0:pw]
    v = (np.sin(xx * .013) + np.cos(yy * .021)) * .5
    bg[..., 0] = (8 + v * 3).astype(np.uint8); bg[..., 1] = (24 + v * 8).astype(np.uint8); bg[..., 2] = (42 + v * 10).astype(np.uint8); bg[..., 3] = 255
    sheet = Image.fromarray(bg, "RGBA")
    small = orig.resize((290, 290), Image.Resampling.LANCZOS).convert("RGBA")
    sa = np.asarray(small).copy(); sa[..., 3] = np.where(sa[..., :3].min(axis=2) < INK_CUT, 255, 0); small = Image.fromarray(sa, "RGBA")
    sheet.alpha_composite(small, (30, 66))
    big = img.resize((lw * 4, lh * 4), Image.Resampling.NEAREST)
    sheet.alpha_composite(big, (375 + (290 - big.width) // 2, 58))
    head_path = GEN / "crab-head.png"
    if head_path.exists():
        head = Image.open(head_path).convert("RGBA")
        hs = 4
        hi = head.resize((head.width * hs, head.height * hs), Image.Resampling.NEAREST)
        ji = img.resize((round(lw * RELATIVE_SCALE * hs), round(lh * RELATIVE_SCALE * hs)), Image.Resampling.NEAREST)
        cx = 870
        top = 58
        sheet.alpha_composite(hi, (round(cx - hi.width / 2), top + round((30 - head.height / 2) * hs)))
        sheet.alpha_composite(ji, (round(cx - ji.width / 2), top + MOUNT_Y * hs))
    d = ImageDraw.Draw(sheet)
    for x, label in [(30, "SOURCE  /  supplied roar"), (380, f"JAW ONLY  /  {lw} x {lh}, {actual_colors} colors, grid {GRID}"), (760, "ASSEMBLED  /  original head + lower jaw")]:
        d.text((x, 16), label, fill="#a9d8e8")
    sheet.convert("RGB").save(GEN / "crab-roar-preview.png", optimize=True)
    print("roar jaw manifest bytes", OUT_JS.stat().st_size)


if __name__ == "__main__":
    main()
