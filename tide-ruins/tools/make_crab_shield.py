"""渊底巨螯 · 岩纹护盾像素化（主人 2026-12-26 新给的护盾素材）。

原图是白底、整环相连的冰蓝岩盾：暗蓝灰岩块、暖金裂纹、两侧结霜与中央薄雾。
从白底反推软 alpha，只保留环体到薄雾的渐变；低不透明度的部分烘进 RGBA，
游戏里再乘一层轻量显示透明度，让盾能读出来，同时还能透见后面的甲壳与双钳。

运行：python tide-ruins/tools/make_crab_shield.py
输出：assets/gen/crab-shield.png、assets/gen/crab-shield-preview.png、
      assets/crab-shield-art.js
"""
from __future__ import annotations

import base64
import io
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageEnhance

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "assets" / "source" / "crab-shield.jpg"
GEN = ROOT / "assets" / "gen"
OUT_JS = ROOT / "assets" / "crab-shield-art.js"
GRID = 6
DISPLAY_SCALE = 1.72
DISPLAY_OPACITY = 0.48
COLORS = 44
BAKE_MAX_ALPHA = 230 / 255.0
ALPHA_LEVELS = 12
INK_LO = 6.0
INK_HI = 120.0


def data_uri(img: Image.Image) -> str:
    b = io.BytesIO()
    img.save(b, format="PNG", optimize=True)
    return "data:image/png;base64," + base64.b64encode(b.getvalue()).decode("ascii")


def main():
    GEN.mkdir(parents=True, exist_ok=True)
    orig = Image.open(SOURCE).convert("RGB")
    rgb = np.asarray(orig).astype(np.float32)
    ink = 255.0 - rgb.min(axis=2)
    # 白底与压缩噪声归零；暗岩/金纹接近实色，冰壳边沿和中心水雾保留软透明。
    soft = np.clip((ink - INK_LO) / (INK_HI - INK_LO), 0.0, 1.0) ** 1.28
    soft = np.where(ink < INK_LO, 0.0, soft)
    # 少量增色与对比：乘低透明度叠到深海背景后仍认得出蓝灰石、金裂与青霜。
    graded = ImageEnhance.Color(orig).enhance(1.45)
    graded = ImageEnhance.Contrast(graded).enhance(1.16)
    graded = ImageEnhance.Brightness(graded).enhance(1.13)
    rgb = np.asarray(graded).astype(np.float32)

    h, w = soft.shape
    ow, oh = (w + GRID - 1) // GRID, (h + GRID - 1) // GRID
    aw, ah = ow * GRID, oh * GRID
    a = np.zeros((ah, aw), dtype=np.float32)
    a[:h, :w] = soft
    pm = np.zeros((ah, aw, 3), dtype=np.float32)
    pm[:h, :w] = rgb * soft[..., None]
    # 预乘空间做盒平均：透明的白底不污染边缘，保留冰蓝半透明高光。
    A = a.reshape(oh, GRID, ow, GRID).mean(axis=(1, 3))
    P = pm.reshape(oh, GRID, ow, GRID, 3).mean(axis=(1, 3))
    A = np.where(A < 0.012, 0.0, A)
    ys, xs = np.nonzero(A > 0)
    x0, x1, y0, y1 = int(xs.min()), int(xs.max()) + 1, int(ys.min()), int(ys.max()) + 1
    A = A[y0:y1, x0:x1]
    P = P[y0:y1, x0:x1]
    color = P / np.maximum(A[..., None], 1e-4)
    solid = A > 0
    # 只在有像素的位置做无抖动固定调色板，不把透明区算进色数。
    swatch = Image.fromarray(np.clip(color[solid], 0, 255).astype(np.uint8).reshape(-1, 1, 3), "RGB")
    pal = swatch.quantize(colors=COLORS, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert("RGB")
    mapped = np.asarray(pal).reshape(-1, 3).astype(np.uint8)
    qrgb = np.zeros((*A.shape, 3), dtype=np.uint8)
    qrgb[solid] = mapped
    # 烘入低不透明度：12 档、最高约 90%，透明区真正 alpha=0。
    qa = np.round(np.clip(A, 0, 1) * ALPHA_LEVELS) / ALPHA_LEVELS
    qa = np.where(solid, qa * BAKE_MAX_ALPHA * 255.0, 0).astype(np.uint8)
    qrgb[qa == 0] = 0
    img = Image.fromarray(np.dstack([qrgb, qa]), "RGBA")
    img.save(GEN / "crab-shield.png", optimize=True)
    lw, lh = img.size
    print("shield RGBA", img.size, "colors", len(img.getcolors(100000)), "PNG bytes", (GEN / "crab-shield.png").stat().st_size)
    print("alpha bins transparent/semi/solid", int((qa == 0).sum()), int(((qa > 0) & (qa < 200)).sum()), int((qa >= 200).sum()), "max", int(qa.max()), "mean", round(float(qa[qa > 0].mean()), 2))
    uri = data_uri(img)
    manifest = {
        "version": 1, "type": "crab-shield",
        "display": {"scale": DISPLAY_SCALE, "opacity": DISPLAY_OPACITY},
        "pixelGrid": GRID, "colors": COLORS, "bakeMaxAlpha": round(BAKE_MAX_ALPHA, 4),
        "sourceSize": [orig.width, orig.height],
        "parts": {"ring": {"w": lw, "h": lh, "anchor": [lw / 2, lh / 2], "uri": uri,
                           "sourceBox": [x0 * GRID, y0 * GRID, x1 * GRID, y1 * GRID]}},
        "credit": "主人 2026-12-26 提供的护盾素材：白底软去底、6px预乘盒平均、44色无抖动、12档软透明并烘入最高约90%不透明度；增色提亮霜金后，游戏内再按低显示透明度叠加，透见巨螯本体",
    }
    OUT_JS.write_text("/* 自动生成：python tide-ruins/tools/make_crab_shield.py */\nwindow.TIDE_ART_CRAB_SHIELD="
                      + json.dumps(manifest, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")

    # 深海底上的实寸预览：左为烘入 alpha 的原件，右为游戏内再乘显示透明度后的预期。
    pw, ph = 1000, 420
    sheet = Image.new("RGB", (pw, ph), "#071a2b")
    bg = Image.new("RGBA", (pw, ph))
    pix = np.zeros((ph, pw, 4), dtype=np.uint8)
    yy, xx = np.mgrid[0:ph, 0:pw]
    v = (np.sin(xx * .013) + np.cos(yy * .021)) * .5
    pix[..., 0] = (8 + v * 4).astype(np.uint8); pix[..., 1] = (26 + v * 8).astype(np.uint8); pix[..., 2] = (42 + v * 11).astype(np.uint8); pix[..., 3] = 255
    sheet = Image.fromarray(pix, "RGBA")
    for i, label in enumerate(["TEXTURE  /  baked alpha + faint ice film", "IN GAME  /  low overlay alpha"]):
        sp = img.copy()
        if i == 1:
            aa = np.asarray(sp).copy(); aa[..., 3] = (aa[..., 3].astype(np.float32) * DISPLAY_OPACITY).astype(np.uint8); sp = Image.fromarray(aa, "RGBA")
        sp = sp.resize((round(lw * DISPLAY_SCALE), round(lh * DISPLAY_SCALE)), Image.Resampling.NEAREST)
        ox, oy = i * 500 + (500 - sp.width) // 2, 45 + (360 - sp.height) // 2
        sheet.alpha_composite(sp, (ox, oy))
        ImageDraw.Draw(sheet).text((i * 500 + 18, 15), label, fill="#a9d8e8")
    sheet.convert("RGB").save(GEN / "crab-shield-preview.png", optimize=True)
    print("shield manifest bytes", OUT_JS.stat().st_size)


if __name__ == "__main__":
    main()
