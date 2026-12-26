"""潮汐遗迹 · 潮盈水母像素美术管线

输入（主人提供的三张原始图片，原样留在 assets/source）：
  jellyfish-2.jpg        —— 正面的蓝紫水母，作为巡游四帧的底稿
  jellyfish-1.jpg        —— 斜游的冰蓝水母，转向正面后作为吐泡时的闪亮姿态
  jellyfish-bubbles.jpg  —— 三枚潮泡，拆成中间的大泡与两侧小泡，用作敌弹贴图

沿用牡蛎 / 棘尾虾 / 灯鮟鱇的抠底、预乘降采样、色板量化与最近邻显示流程；
水母的伞与触须本身是半透明水色，因此保留渐变透明度，不强行描黑边。
"""
from __future__ import annotations

import base64
import io
import json
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageEnhance

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "assets" / "source"
GEN = ROOT / "assets" / "gen"
DISPLAY_SCALE = 1.8
TARGET_BELL_WIDTH = 56
COLORS = 40
BUBBLE_COLORS = 26
FRAMES = 4


def smoothstep(a: float, b: float, x: np.ndarray) -> np.ndarray:
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def ink_alpha(rgb: np.ndarray, lo: float = 4, hi: float = 26) -> np.ndarray:
    """白底上的透明水色：最亮通道越接近白，越透明；保留浅青高光与软边。"""
    ink = 255 - rgb.min(axis=2)
    return np.clip((ink - lo) / (hi - lo), 0, 1).astype(np.float32)


def bilinear(arr: np.ndarray, x: np.ndarray, y: np.ndarray) -> np.ndarray:
    h, w = arr.shape[:2]
    x = np.clip(x, 0, w - 1.001)
    y = np.clip(y, 0, h - 1.001)
    x0 = np.floor(x).astype(int)
    y0 = np.floor(y).astype(int)
    fx = (x - x0).astype(np.float32)
    fy = (y - y0).astype(np.float32)
    if arr.ndim == 3:
        fx = fx[..., None]
        fy = fy[..., None]
    return ((arr[y0, x0] * (1 - fx) + arr[y0, x0 + 1] * fx) * (1 - fy)
            + (arr[y0 + 1, x0] * (1 - fx) + arr[y0 + 1, x0 + 1] * fx) * fy)


def prepare_pose(filename: str, rotate_ccw: float = 0, fill_top: float = 0) -> tuple[np.ndarray, dict]:
    """裁到水母主体；返回全分辨率直线 RGBA 与铃盖中心/伞宽等布局信息。"""
    original = Image.open(SOURCE / filename).convert("RGB")
    if rotate_ccw:
        original = original.rotate(rotate_ccw, resample=Image.Resampling.BICUBIC, expand=True, fillcolor=(250, 250, 253))
    rgb = np.asarray(original).astype(np.float32)
    ink = 255 - rgb.min(axis=2)
    ys, xs = np.where(ink > 14)
    x0, x1, y0, y1 = int(xs.min()), int(xs.max()), int(ys.min()), int(ys.max())
    pad = 10
    x0 = max(0, x0 - pad); x1 = min(rgb.shape[1] - 1, x1 + pad)
    y0 = max(0, y0 - pad); y1 = min(rgb.shape[0] - 1, y1 + pad)
    rgb = rgb[y0:y1 + 1, x0:x1 + 1]
    alpha = ink_alpha(rgb)
    h, w = alpha.shape
    if fill_top > 0:
        # 明亮的内伞高光会把软透明度抠成小孔；只补伞盖范围内被围住的亮斑，
        # 伞盖以下触须间的真正镂空保持透明，不糊成一团。
        solid = alpha > .15
        outside = np.zeros((h, w), dtype=bool)
        q: deque[tuple[int, int]] = deque()
        for x in range(w):
            for y in (0, h - 1):
                if not solid[y, x] and not outside[y, x]:
                    outside[y, x] = True; q.append((y, x))
        for y in range(h):
            for x in (0, w - 1):
                if not solid[y, x] and not outside[y, x]:
                    outside[y, x] = True; q.append((y, x))
        while q:
            y, x = q.popleft()
            for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if 0 <= ny < h and 0 <= nx < w and not solid[ny, nx] and not outside[ny, nx]:
                    outside[ny, nx] = True; q.append((ny, nx))
        holes = (~solid) & (~outside)
        visited = np.zeros((h, w), dtype=bool)
        ice = np.array([184, 240, 255], dtype=np.float32)
        for sy, sx in zip(*np.where(holes)):
            if visited[sy, sx]:
                continue
            cell = deque([(int(sy), int(sx))]); visited[sy, sx] = True; comp = []
            while cell:
                y, x = cell.popleft(); comp.append((y, x))
                for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                    if 0 <= ny < h and 0 <= nx < w and holes[ny, nx] and not visited[ny, nx]:
                        visited[ny, nx] = True; cell.append((ny, nx))
            if np.mean([p[0] for p in comp]) / h < fill_top:
                for y, x in comp:
                    alpha[y, x] = .96
                    rgb[y, x] = rgb[y, x] * .42 + ice * .58
    # 只从最上方三分之一测伞盖：水母的宽伞在这段最宽，细触须不会撑大“铃盖”。
    band = alpha[:max(8, int(h * .34))] > .30
    spans = []
    for row in band:
        col = np.where(row)[0]
        spans.append(int(col[-1] - col[0] + 1) if len(col) else 0)
    bell_width = max(spans)
    out_w = max(24, round(w / max(1, bell_width) * TARGET_BELL_WIDTH))
    out_h = round(h * out_w / w)
    top = band[:max(1, int(band.shape[0] * .88))]
    ay, ax = np.where(top)
    weights = alpha[:len(top)][top]
    anchor = [float(np.average(ax, weights=weights) * out_w / w), float(np.average(ay, weights=weights) * out_h / h)]
    rgba = np.dstack([rgb, alpha * 255]).astype(np.float32)
    return rgba, {"w": out_w, "h": out_h, "anchor": [round(v, 2) for v in anchor], "bell": bell_width}


def swim_frames(rgba: np.ndarray, layout: dict) -> list[Image.Image]:
    """四帧水母游姿：伞盖一张一缩，口腕与长触须自上而下传一行水波。"""
    h, w = rgba.shape[:2]
    ax, ay = layout["anchor"][0] * w / layout["w"], layout["anchor"][1] * h / layout["h"]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    xn, yn = xx / w, yy / h
    frames: list[Image.Image] = []
    for i in range(FRAMES):
        phase = i / FRAMES * np.pi * 2
        squeeze, pulse = np.cos(phase), np.sin(phase)
        bell_weight = 1 - smoothstep(.28, .58, yn)
        sx = 1 + .085 * squeeze * bell_weight
        sy = 1 - .070 * squeeze * bell_weight
        src_x = ax + (xx - ax) / sx
        src_y = ay + (yy - ay) / sy
        # 触须越靠末梢摆得越明显；横向行波沿长轴下行，四帧前后相接。
        trail = np.clip((yn - .20) / .80, 0, 1) ** 1.35
        src_x += trail * (24 + 38 * trail) * np.sin(phase + yn * 9.4 + (xn - .5) * 2.1)
        src_y += trail * 13 * np.cos(phase + yn * 7.3 + (xn - .5) * 1.2)
        warped = bilinear(rgba, src_x, src_y)
        frames.append(Image.fromarray(np.clip(warped, 0, 255).astype(np.uint8), "RGBA"))
    return frames


def premul_drop(rgba: np.ndarray, size: tuple[int, int]) -> tuple[np.ndarray, np.ndarray]:
    a = rgba[:, :, 3:4].astype(np.float32) / 255.0
    pm = np.concatenate([rgba[:, :, :3].astype(np.float32) * a, rgba[:, :, 3:4].astype(np.float32)], axis=2)
    chans = []
    for c in range(4):
        im = Image.fromarray(pm[:, :, c], "F").resize(size, Image.Resampling.LANCZOS)
        chans.append(np.asarray(im, dtype=np.float32))
    out = np.stack(chans, axis=2)
    alpha = np.clip(out[:, :, 3], 0, 255)
    rgb = np.where(alpha[:, :, None] > .01, out[:, :, :3] / np.maximum(alpha[:, :, None] / 255.0, .001), 0)
    return np.clip(rgb, 0, 255), alpha


def quantize(rgb: np.ndarray, alpha: np.ndarray, colors: int = COLORS, soft: bool = True) -> Image.Image:
    im = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8), "RGB")
    # 原画本身偏亮偏柔；略提色和对比，让小块在深海底能吃得住。
    im = ImageEnhance.Color(im).enhance(1.16)
    im = ImageEnhance.Contrast(im).enhance(1.06)
    q = im.quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert("RGB")
    if soft:
        out_a = np.clip((alpha - 28) / (170 - 28), 0, 1) * 255
    else:
        out_a = np.where(alpha >= 42, 255, 0)
    return Image.fromarray(np.dstack([np.asarray(q), out_a.astype(np.uint8)]), "RGBA")


def data_uri(im: Image.Image) -> str:
    buf = io.BytesIO()
    im.save(buf, format="PNG", optimize=True)
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode("ascii")


def fill_holes(mask: np.ndarray) -> np.ndarray:
    h, w = mask.shape
    outside = np.zeros((h, w), dtype=bool)
    q: deque[tuple[int, int]] = deque()
    for x in range(w):
        for y in (0, h - 1):
            if not mask[y, x] and not outside[y, x]:
                outside[y, x] = True; q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if not mask[y, x] and not outside[y, x]:
                outside[y, x] = True; q.append((y, x))
    while q:
        y, x = q.popleft()
        for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
            if 0 <= ny < h and 0 <= nx < w and not mask[ny, nx] and not outside[ny, nx]:
                outside[ny, nx] = True; q.append((ny, nx))
    return ~outside


def bubbles() -> dict[str, Image.Image]:
    """把图三的三枚水珠分别抠成各自带软光晕的弹丸；白底透明，水珠高光保留。"""
    rgb = np.asarray(Image.open(SOURCE / "jellyfish-bubbles.jpg").convert("RGB")).astype(np.float32)
    alpha = ink_alpha(rgb, 4, 22)
    # 只取三枚水珠清楚的圆轮廓（高饱和青色 rim），再填实内部高光；
    # 白底上的浅青外晕与向上的光尾不保留，避免弹丸出现尖角或毛边。
    core = (255 - rgb.min(axis=2)) > 35
    core = fill_holes(core)
    h, w = core.shape
    seen = np.zeros((h, w), dtype=bool)
    comps = []
    for sy, sx in zip(*np.where(core)):
        if seen[sy, sx]:
            continue
        q = deque([(int(sy), int(sx))]); seen[sy, sx] = True
        pts = []
        while q:
            y, x = q.popleft(); pts.append((y, x))
            for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if 0 <= ny < h and 0 <= nx < w and core[ny, nx] and not seen[ny, nx]:
                    seen[ny, nx] = True; q.append((ny, nx))
        if len(pts) > 8000:
            ys, xs = zip(*pts); comps.append((min(xs), max(xs), min(ys), max(ys), len(pts)))
    if len(comps) != 3:
        raise RuntimeError(f"图三应该抠出三枚水泡，实际 {len(comps)}")
    comps.sort(key=lambda c: c[0])
    names = ["smallA", "big", "smallB"]
    sizes = {"smallA": 22, "big": 32, "smallB": 21}
    result: dict[str, Image.Image] = {}
    for name, (x0, x1, y0, y1, _n) in zip(names, comps):
        pad = 0
        x0 = max(0, x0 - pad); x1 = min(w - 1, x1 + pad); y0 = max(0, y0 - pad); y1 = min(h - 1, y1 + pad)
        local_rgb = rgb[y0:y1 + 1, x0:x1 + 1]
        bh, bw = local_rgb.shape[:2]
        gy, gx = np.mgrid[0:bh, 0:bw].astype(np.float32)
        # 水珠本身是正圆：沿外轮廓裁成椭圆盘，切掉浅青拖尾的小尖角。
        sub = ((gx - (bw - 1) / 2) / (bw / 2)) ** 2 + ((gy - (bh - 1) / 2) / (bh / 2)) ** 2 <= 1
        rgba = np.dstack([local_rgb, sub.astype(np.float32) * 255])
        crop = rgba
        ow = sizes[name]; oh = round(crop.shape[0] * ow / crop.shape[1])
        srgb, sa = premul_drop(crop, (ow, oh))
        pix = quantize(srgb, sa, BUBBLE_COLORS, soft=False)
        pix.save(GEN / f"jelly-bubble-{name}.png")
        result[name] = pix
        print(f"bubble {name}: {ow}x{oh}")
    return result


def main() -> None:
    GEN.mkdir(parents=True, exist_ok=True)
    main_rgba, main_layout = prepare_pose("jellyfish-2.jpg", fill_top=.40)
    cast_rgba, cast_layout = prepare_pose("jellyfish-1.jpg", rotate_ccw=30)
    print("main layout", main_layout, "cast layout", cast_layout)
    sprites: dict[str, dict] = {}
    sheet: list[Image.Image] = []
    for key, raw in zip(("swim0", "swim1", "swim2", "swim3"), swim_frames(main_rgba, main_layout)):
        pix = quantize(*premul_drop(np.asarray(raw), (main_layout["w"], main_layout["h"])))
        pix.save(GEN / f"jelly-{key}.png")
        sprites[key] = {"w": pix.width, "h": pix.height, "anchor": main_layout["anchor"], "uri": data_uri(pix)}
        sheet.append(pix)
    cast_phase = np.array(cast_rgba, copy=True)
    cast = quantize(*premul_drop(cast_phase, (cast_layout["w"], cast_layout["h"])))
    cast.save(GEN / "jelly-cast.png")
    sprites["cast"] = {"w": cast.width, "h": cast.height, "anchor": cast_layout["anchor"], "uri": data_uri(cast)}
    bubble_imgs = bubbles()
    bubble_manifest = {key: {"w": im.width, "h": im.height, "uri": data_uri(im)} for key, im in bubble_imgs.items()}
    # 预览：四帧并排（最近邻放大 3 倍），下面单独摆吐泡姿态与三枚敌弹。
    pad = 12
    row_w = sum(im.width for im in sheet) + pad * (len(sheet) + 1)
    row_h = max(im.height for im in sheet) + pad * 2
    bottom_h = max(cast.height + pad * 2, 64)
    canvas = Image.new("RGBA", (row_w, row_h + bottom_h), (6, 24, 39, 255))
    x = pad
    for im in sheet:
        canvas.alpha_composite(im, (x, pad + (row_h - pad * 2 - im.height) // 2)); x += im.width + pad
    canvas.alpha_composite(cast, (pad, row_h + pad))
    for idx, name in enumerate(("smallA", "big", "smallB")):
        canvas.alpha_composite(bubble_imgs[name], (pad + cast.width + 24 + idx * 44, row_h + pad + 8))
    canvas.resize((canvas.width * 3, canvas.height * 3), Image.Resampling.NEAREST).convert("RGB").save(GEN / "jelly-preview.png")
    # 轻量 GIF 供目视确认四帧是连续搏动，而不是四张静止图。
    gif_frames = []
    for im in sheet:
        bg = Image.new("RGBA", (im.width + 20, im.height + 16), (6, 24, 39, 255))
        bg.alpha_composite(im, ((bg.width - im.width) // 2, 8)); gif_frames.append(bg.resize((bg.width * 3, bg.height * 3), Image.Resampling.NEAREST).convert("P"));
    gif_frames[0].save(GEN / "jelly-swim-preview.gif", save_all=True, append_images=gif_frames[1:], duration=155, loop=0, disposal=2)
    manifest = {
        "version": 1, "type": "jelly", "display": {"scale": DISPLAY_SCALE},
        "sprites": sprites, "bubbles": bubble_manifest,
        "credit": "潮盈水母与三枚潮泡来自主人提供的立绘；去底、四帧游姿和像素化由 tools/make_jelly_art.py 生成。",
    }
    text = "/* 自动生成：由 tools/make_jelly_art.py 产出；游戏运行时不依赖此脚本。 */\nwindow.TIDE_ART_JELLY = " + json.dumps(manifest, ensure_ascii=False, separators=(",", ":")) + ";\n"
    (ROOT / "assets" / "jelly-art.js").write_text(text, encoding="utf-8")
    print("manifest bytes", len(text.encode("utf-8")))


if __name__ == "__main__":
    main()
