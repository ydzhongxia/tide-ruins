"""渊底巨螯 · 蟹足关节拆件像素化（v3.8：三骨足＝两节腿骨＋尖端）。

主人给的 crab-legs.jpg 是「各个关节」，不是六条整腿。上排四件是带金色球窝的
腿骨甲片（可作近节腿骨）；下排两件钩形关节要拆成中节腿骨与独立弯钩尖端。
每条腿由这三枚独立精灵在 Canvas 里串成 upper → lower → tip，两个关节分别转动。
颜色从偏亮的青蓝定量校到背甲 crab-core.png 的暗蓝灰均值，保留旧金与苔绿。

运行：python tide-ruins/tools/make_crab_legs.py
输出：assets/gen/crab-leg-{armor0..3,shin0..1,tip0..1}.png、
      assets/gen/crab-legs-preview.png、assets/crab-legs-art.js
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
SOURCE = ROOT / "assets" / "source" / "crab-legs.jpg"
GEN = ROOT / "assets" / "gen"
OUT_JS = ROOT / "assets" / "crab-legs-art.js"
GRID = 9
DISPLAY_SCALE = 2.0
# v4.2：每侧只留四条重足，把每节腿骨沿横向（厚度方向）加粗，不改长度与像素密度。
THICKEN = 1.46
# 与 crab-core.png 不透明像素实测均值对齐；饱和度与对比度只做克制的保留。
TARGET_RGB = np.array([47.5, 53.8, 58.0], dtype=np.float32)
SATURATION = 0.58
CONTRAST = 1.035
LUMA = np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)


def components(mask: np.ndarray):
    h, w = mask.shape
    seen = np.zeros((h, w), dtype=bool)
    out = []
    for sy, sx in zip(*np.nonzero(mask)):
        if seen[sy, sx]:
            continue
        seen[sy, sx] = True
        q = deque([(int(sy), int(sx))])
        pts = []
        while q:
            y, x = q.popleft()
            pts.append((y, x))
            for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                ny, nx = y + dy, x + dx
                if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not seen[ny, nx]:
                    seen[ny, nx] = True
                    q.append((ny, nx))
        if len(pts) > 30000:
            arr = np.array(pts)
            out.append({"area": len(pts), "x0": int(arr[:, 1].min()), "x1": int(arr[:, 1].max()) + 1,
                        "y0": int(arr[:, 0].min()), "y1": int(arr[:, 0].max()) + 1, "pts": arr})
    return out


def pixelate(rgb: np.ndarray, alpha: np.ndarray, colors: int) -> Image.Image:
    """在预乘空间降采样，再把实体像素校到躯干同色调，硬编入无抖动色板。"""
    h, w = alpha.shape
    ow, oh = (w + GRID - 1) // GRID, (h + GRID - 1) // GRID
    aw, ah = ow * GRID, oh * GRID
    a = np.zeros((ah, aw), dtype=np.float32)
    a[:h, :w] = alpha.astype(np.float32) / 255.0
    pm = np.zeros((ah, aw, 3), dtype=np.float32)
    pm[:h, :w] = rgb.astype(np.float32) * (alpha.astype(np.float32) / 255.0)[..., None]
    A = a.reshape(oh, GRID, ow, GRID).mean(axis=(1, 3))
    P = pm.reshape(oh, GRID, ow, GRID, 3).mean(axis=(1, 3))
    solid = A >= .40
    graded = P / np.maximum(A, 1e-4)[..., None]
    lum = (graded @ LUMA)[..., None]
    graded = lum + (graded - lum) * SATURATION
    graded += (TARGET_RGB - graded[solid].mean(axis=0)) * solid.sum() / float(solid.sum())
    # 对齐均值后再做少量对比，避免亮部泛白、暗部发黑。
    graded = TARGET_RGB + (graded - TARGET_RGB) * CONTRAST
    graded = np.clip(graded, 0, 255)
    graded[~solid] = TARGET_RGB
    img = Image.fromarray(graded.astype(np.uint8), "RGB")
    q = img.quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert("RGB")
    arr = np.asarray(q).copy()
    arr[~solid] = 0
    return Image.fromarray(np.dstack([arr, (solid * 255).astype(np.uint8)]), "RGBA")


def data_uri(img: Image.Image) -> str:
    b = io.BytesIO()
    img.save(b, format="PNG", optimize=True)
    return "data:image/png;base64," + base64.b64encode(b.getvalue()).decode("ascii")


def polygon_mask(points, width: int, height: int, x_min: int, y_min: int):
    """只栅格化局部窗口，返回全局布尔掩码。"""
    x0, y0 = int(x_min), int(y_min)
    ww, hh = width - x0, height - y0
    pm = Image.new("L", (ww, hh), 0)
    ImageDraw.Draw(pm).polygon([(x - x0, y - y0) for x, y in points], fill=255)
    out = np.zeros((height, width), dtype=bool)
    out[y0:, x0:] = np.asarray(pm) > 0
    return out


def main():
    GEN.mkdir(parents=True, exist_ok=True)
    orig = Image.open(SOURCE).convert("RGB")
    src = np.asarray(orig)
    comps = components(src.min(axis=2) < 218)
    if len(comps) != 6:
        raise RuntimeError(f"expected six crab-leg pieces, got {len(comps)}")
    comps.sort(key=lambda c: (c["y0"] // 240, c["x0"]))
    sprites = {}
    pad = 3

    def emit(name, mask, colors, anchor_src, end_src, bone, side_shift=0):
        ys, xs = np.nonzero(mask)
        rx0, ry0 = max(0, int(xs.min()) - pad), max(0, int(ys.min()) - pad)
        rx1, ry1 = min(src.shape[1], int(xs.max()) + 1 + pad), min(src.shape[0], int(ys.max()) + 1 + pad)
        sub = src[ry0:ry1, rx0:rx1]
        alpha = (mask[ry0:ry1, rx0:rx1].astype(np.uint8) * 255)
        img = pixelate(sub, alpha, colors)
        # 最近邻沿厚度方向拉伸：仍是无新色、无模糊的硬边像素，却更粗壮、有压迫感。
        if THICKEN != 1:
            thin_h = img.height
            img = img.resize((img.width, max(1, round(thin_h * THICKEN))), Image.Resampling.NEAREST)
            thick_k = img.height / thin_h
        else:
            thick_k = 1
        img.save(GEN / f"crab-leg-{name}.png", optimize=True)
        w, h = img.size
        anchor = [round((anchor_src[0] - rx0) / GRID, 2), round((anchor_src[1] - ry0) / GRID * thick_k, 2)]
        end_vec = [round((end_src[0] - anchor_src[0]) / GRID, 2), round((end_src[1] - anchor_src[1]) / GRID * thick_k, 2)]
        sprites[name] = {
            "w": w, "h": h, "uri": data_uri(img), "anchor": anchor, "end": end_vec,
            "bone": bone, "sourceBox": [int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1],
        }

    # 上排四件：每件是一节带金球窝的腿骨，而不是整条腿。远端落在左端甲口。
    top_specs = [
        ("armor0", 38, [.905, .405], [3.4, 24.2]),
        ("armor1", 38, [.905, .40], [3.4, 23.5]),
        ("armor2", 36, [.905, .405], [3.4, 20.8]),
        ("armor3", 36, [.905, .405], [3.4, 20.8]),
    ]
    for c, (name, colors, socket, end_local) in zip(comps[:4], top_specs):
        mask = np.zeros(src.shape[:2], dtype=bool)
        mask[c["pts"][:, 0], c["pts"][:, 1]] = True
        rx0, ry0 = max(0, c["x0"] - pad), max(0, c["y0"] - pad)
        ys, xs = np.nonzero(mask)
        ww = (int(xs.max()) + 1 + pad - rx0 + GRID - 1) // GRID
        hh = (int(ys.max()) + 1 + pad - ry0 + GRID - 1) // GRID
        anchor_src = (rx0 + ww * socket[0] * GRID, ry0 + hh * socket[1] * GRID)
        end_src = (rx0 + end_local[0] * GRID, ry0 + end_local[1] * GRID)
        emit(name, mask, colors, anchor_src, end_src, "upper")

    # 下排两件钩形关节：左边的大腿节与弯钩原本连在一起，现按金铰链拆开。
    # 坐标为原图1706×1279；右图相对左图横移884px。只取该件连通域内的像素。
    for idx, c in enumerate(comps[4:]):
        dx = c["x0"] - 94
        bottom = np.zeros(src.shape[:2], dtype=bool)
        bottom[c["pts"][:, 0], c["pts"][:, 1]] = True
        x_min, y_min = c["x0"] - 20, c["y0"] - 20
        shin_poly = [(96 + dx, 860), (130 + dx, 828), (195 + dx, 803), (300 + dx, 770),
                     (420 + dx, 750), (486 + dx, 760), (510 + dx, 786), (510 + dx, 868),
                     (480 + dx, 894), (454 + dx, 920), (390 + dx, 940), (310 + dx, 958),
                     (230 + dx, 984), (185 + dx, 972), (150 + dx, 952), (115 + dx, 928), (90 + dx, 882)]
        tip_poly = [(84 + dx, 894), (130 + dx, 884), (180 + dx, 902), (224 + dx, 930),
                    (244 + dx, 960), (242 + dx, 990), (214 + dx, 1010), (195 + dx, 1055),
                    (180 + dx, 1100), (158 + dx, 1150), (130 + dx, 1195), (205 + dx, 1212),
                    (205 + dx, 1230), (80 + dx, 1230), (80 + dx, 1170), (90 + dx, 1030), (80 + dx, 930)]
        shin_mask = bottom & polygon_mask(shin_poly, src.shape[1], src.shape[0], x_min, y_min)
        tip_mask = bottom & polygon_mask(tip_poly, src.shape[1], src.shape[0], x_min, y_min)
        # 金球窝/金肘是两端的真实转轴：近节接 parent，末节弯钩绕同一肘转动。
        shin_anchor = (490 + dx, 833)
        elbow = (156 + dx, 921)
        tip_point = (224 + dx, 1201)
        emit(f"shin{idx}", shin_mask, 32, shin_anchor, elbow, "lower", dx)
        emit(f"tip{idx}", tip_mask, 28, elbow, tip_point, "tip", dx)

    # 旧 v3.7 的整只钩足已被这两组关节替代，清掉过期生成物。
    for old in list(GEN.glob("crab-leg-hook*.png")):
        old.unlink()

    manifest = {
        "version": 3, "type": "crab-legs", "display": {"scale": DISPLAY_SCALE}, "pixelGrid": GRID,
        "sourceSize": [orig.width, orig.height], "sprites": sprites,
        "rig": {"upper": 0.70, "lower": 0.70, "tip": 0.80}, "thicken": THICKEN,
        "credit": "主人 2026-12-26 提供的蟹足关节图；四件上段甲骨、两件中段腿骨、两件钩尖，像素化并校色到背甲，沿厚度方向加粗1.46倍；运行时每条腿用两节腿骨＋一节尖端，左右各四条重足",
    }
    OUT_JS.write_text("/* 自动生成：python tide-ruins/tools/make_crab_legs.py */\nwindow.TIDE_ART_CRAB_LEGS="
                      + json.dumps(manifest, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")

    # 关节检查板：每个部件分别展示，金十字=近端球窝，青十字=远端关节/尖端。
    sheet = Image.new("RGBA", (1200, 620), "#071a2b")
    d = ImageDraw.Draw(sheet)
    order = ["armor0", "armor1", "armor2", "armor3", "shin0", "shin1", "tip0", "tip1"]
    for i, name in enumerate(order):
        sp = sprites[name]
        im = Image.open(GEN / f"crab-leg-{name}.png").convert("RGBA")
        im2 = im.resize((im.width * 3, im.height * 3), Image.Resampling.NEAREST)
        col, row = i % 4, i // 4
        ox, oy = col * 300 + (290 - im2.width) // 2, row * 310 + 35 + (240 - im2.height) // 2
        sheet.alpha_composite(im2, (ox, oy))
        ax, ay = ox + sp["anchor"][0] * 3, oy + sp["anchor"][1] * 3
        ex, ey = ax + sp["end"][0] * 3, ay + sp["end"][1] * 3
        d.line([(ax - 7, ay), (ax + 7, ay)], fill="#ffd77d", width=1)
        d.line([(ax, ay - 7), (ax, ay + 7)], fill="#ffd77d", width=1)
        d.line([(ex - 5, ey), (ex + 5, ey)], fill="#8fe9ff", width=1)
        d.line([(ex, ey - 5), (ex, ey + 5)], fill="#8fe9ff", width=1)
        d.text((col * 300 + 12, row * 310 + 10), f"{name} {im.width}x{im.height} / {sp['bone']}", fill="#a9d8e8")
    sheet.convert("RGB").save(GEN / "crab-legs-preview.png", optimize=True)
    print("crab leg joints:", {k: {"size": [v["w"], v["h"]], "anchor": v["anchor"], "end": v["end"], "bone": v["bone"]} for k, v in sprites.items()})
    print("manifest bytes", OUT_JS.stat().st_size)


if __name__ == "__main__":
    main()
