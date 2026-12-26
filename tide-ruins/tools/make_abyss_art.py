"""潮汐遗迹 · 活海床的八层底图与随机装饰像素素材。

主人提供的两张原图只作输入，不在这里改动：
  assets/source/abyss-map-base.jpg   —— 蓝绿沙地海床
  assets/source/abyss-decor-sheet.jpg —— 白底岩礁/符溪/石砖/珠贝/珊瑚/海草

底图：按深度换用不同的取景与翻转，再把色调压到深海；统一用 448×288 的
硬边限色底图，由游戏以最近邻方式铺满 2240×1440 的海床。

底图与布景合并在这一条流水线：先生成八层色版并统计各层环境色/亮度，
再从同一批地图找出靠岩缘的沙带（groves）、遗迹旁的开阔地（ruins）与
较平坦的沙面（flats），供运行时成簇取点，不把大量散点均匀撒在中央。
装饰：从白底表拆出 29 件原始模板，去掉纸面、按 4px 预乘平均降采样、
硬透明、各自限色，输出锚点、基础倍率、各材质染色参数。装饰原色不直接
上屏：运行时按当前层色温降饱和、压暗、弱化反差，叠接地阴影后成簇栽植。
生成结果是离线 data URI，可直接随构建内联，不依赖任何外部链接。
"""
from __future__ import annotations

import base64
import io
import json
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets" / "source"
GEN = ROOT / "assets" / "gen"

MAP_W, MAP_H = 448, 288
WORLD_W, WORLD_H = 2240, 1440
MAP_COLORS = 112

# 取景随深度变化：翻转、略微推进、轻微偏心，让每层的地形轮廓不完全相同。
# zoom 是相对底图覆盖世界所需的放大，dx/dy 是取景中心的横向/纵向偏移比例。
DEPTH_LOOKS = [
    dict(name="微光回廊", flipx=False, flipy=False, zoom=1.00, dx=.000, dy=.000, exp=.86, tint=(1.00, 1.02, .98), sat=1.04, glow=None),
    dict(name="珊瑚井",   flipx=True,  flipy=False, zoom=1.055, dx=-.025, dy=.022, exp=.82, tint=(1.16, 1.03, .78), sat=1.03, glow=None),
 dict(name="潮声墓道", flipx=False, flipy=True,  zoom=1.085, dx=.018, dy=-.022, exp=.77, tint=(.70, .93, 1.27), sat=1.02, glow=((91, 222, 255), .085)),
 dict(name="蓝洞沉阶", flipx=True,  flipy=False, zoom=1.11, dx=.025, dy=.018, exp=.72, tint=(.57, 1.00, 1.25), sat=1.02, glow=((112, 227, 255), .105)),
 dict(name="遗失祭坛", flipx=False, flipy=False, zoom=1.12, dx=-.024, dy=.018, exp=.74, tint=(1.14, .82, 1.10), sat=.96, glow=((255, 177, 134), .065)),
 dict(name="无光珊瑚林", flipx=True,  flipy=True,  zoom=1.135, dx=.020, dy=-.016, exp=.69, tint=(.76, .70, 1.28), sat=.98, glow=((147, 223, 255), .11)),
 dict(name="深渊潮眼", flipx=True,  flipy=False, zoom=1.15, dx=-.024, dy=-.018, exp=.78, tint=(1.24, .68, 1.25), sat=1.08, glow=((255, 137, 216), .13)),
    dict(name="渊底王座", flipx=False, flipy=False, zoom=1.19, dx=.000, dy=.006, exp=.72, tint=(1.02, .64, .86), sat=1.07, glow=((255, 157, 102), .125)),
]


def data_uri(im: Image.Image) -> str:
    buf = io.BytesIO()
    im.save(buf, format="PNG", optimize=True)
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode("ascii")


def make_maps() -> list[Image.Image]:
    orig = Image.open(SRC / "abyss-map-base.jpg").convert("RGB")
    sw, sh = orig.size
    maps: list[Image.Image] = []
    for look in DEPTH_LOOKS:
        src = orig
        if look["flipx"]:
            src = ImageOps.mirror(src)
        if look["flipy"]:
            src = ImageOps.flip(src)
        # 先按覆盖比例算出源图要取多大一块，再按偏移裁出来。
        base_scale = max(MAP_W / sw, MAP_H / sh)
        z = look["zoom"] * base_scale
        cw, ch = MAP_W / z, MAP_H / z
        cx = sw * (.5 + look["dx"])
        cy = sh * (.5 + look["dy"])
        x0 = min(sw - cw, max(0.0, cx - cw / 2))
        y0 = min(sh - ch, max(0.0, cy - ch / 2))
        crop = src.resize((MAP_W, MAP_H), Image.Resampling.BOX, box=(x0, y0, x0 + cw, y0 + ch))
        rgb = np.asarray(crop, dtype=np.float32) / 255.0
        # 压暗、染色，再做一点 S 曲线让暗岩更沉、浅沙保留层次。
        rgb = rgb * np.asarray(look["tint"], dtype=np.float32) * look["exp"]
        rgb = np.clip(rgb, 0, 1)
        rgb = rgb * rgb * (3 - 2 * rgb) * .26 + rgb * .74
        lum = rgb @ np.array([.299, .587, .114], dtype=np.float32)
        sat = look["sat"]
        rgb = np.clip(lum[:, :, None] + (rgb - lum[:, :, None]) * sat, 0, 1)
        if look["glow"]:
            col, strength = look["glow"]
            # 沙纹的亮部泛出该层自己的荧光；越往下越偏冷紫或余烬金。
            hi = np.clip((lum - .36) / .38, 0, 1) ** 1.7
            rgb = np.clip(rgb + (np.asarray(col, dtype=np.float32) / 255.0) * hi[:, :, None] * strength, 0, 1)
        graded = Image.fromarray((rgb * 255).astype(np.uint8), "RGB")
        q = graded.quantize(colors=MAP_COLORS, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
        maps.append(q)
        q.save(GEN / f"abyss-map-d{len(maps)}.png", optimize=True)
    return maps


def make_light_and_scenery(maps: list[Image.Image]):
    """为八层底图求环境光与天然落脚带。

    环境光取该层平均色（相对自身亮度），装饰运行时先收饱和、再染上同一
    层环境色；tone 取沙面的中位亮度，用来越深越收暗物件。落脚带只在比
    岩壁亮的沙面上取点：groves 距岩缘约 4–13px，ruins 再宽一些，允许
    河道、石砖、礁石与贝壳从沙里露出一截。具体是否占用再由运行时避开
    玩家起点、据点与彼此。坐标归一化，翻转/缩放已烘进各层地图。
    """
    grades, scenery = [], []
    for im in maps:
        rgb_im = im.convert("RGB")
        arr = np.asarray(rgb_im, dtype=np.float32)
        lum = arr @ np.array([.299, .587, .114], dtype=np.float32)
        mean_lum = float(lum.mean())
        ambient = arr.mean(axis=(0, 1)) / max(mean_lum, 1.0)
        tint = ambient * .58 + np.ones(3, dtype=np.float32) * .42
        grades.append({
            "tint": [round(float(v), 4) for v in tint],
            "tone": round(float(np.median(lum)) / 96.0, 4),
        })
        # 轻度模糊后取较暗的约三成岩壁；开运算抹掉细沙纹，只留下成片礁岩。
        smooth = np.asarray(Image.fromarray(np.clip(lum, 0, 255).astype(np.uint8))
                            .filter(ImageFilter.GaussianBlur(3.0)), dtype=np.float32)
        thr = float(np.percentile(smooth, 38))
        rough_dark = Image.fromarray(((smooth < thr) * 255).astype(np.uint8))
        dark = np.asarray(rough_dark.filter(ImageFilter.MinFilter(5))
                          .filter(ImageFilter.MaxFilter(5))) > 0
        bright = (smooth >= thr) & ~dark
        dimg = Image.fromarray((dark * 255).astype(np.uint8))

        def ring(radius: int) -> np.ndarray:
            return bright & (np.asarray(dimg.filter(ImageFilter.MaxFilter(radius * 2 + 1))) > 0)

        grove_mask, ruin_mask = ring(13), ring(30)
        groves, ruins, flats = [], [], []
        # 取比屏幕像素更细的 7px 网格：点要多、分布散，种子才有足够变化。
        for gy in range(8, 280, 7):
            for gx in range(8, 440, 7):
                # 网格内取 3×3 的实际沙面平均，避免把点放在一条岩缝上。
                if not bright[gy - 1:gy + 2, gx - 1:gx + 2].all():
                    continue
                pt = [round(gx / 447.0, 4), round(gy / 287.0, 4)]
                if ruin_mask[gy, gx]:
                    ruins.append(pt)
                if grove_mask[gy, gx]:
                    groves.append(pt)
                if not grove_mask[gy, gx]:
                    flats.append(pt)
        # 里滩是远离大岩壁的开阔亮沙：植物丛落在其中，才不会全挤在镜头外圈。
        scenery.append({"groves": groves, "ruins": ruins, "flats": flats})
    return grades, scenery


def foreground_from_white(rgb: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """从白底连通域外部泛洪取背景；被轮廓包住的珍珠高光会留下。"""
    a = rgb.astype(np.int16)
    mn = a.min(axis=2)
    mx = a.max(axis=2)
    cand = (mn > 226) & ((mx - mn) < 22)
    h, w = cand.shape
    bg = np.zeros((h, w), dtype=bool)
    q: deque[tuple[int, int]] = deque()

    def seed(x: int, y: int) -> None:
        if cand[y, x] and not bg[y, x]:
            bg[y, x] = True
            q.append((x, y))

    for x in range(w):
        seed(x, 0)
        seed(x, h - 1)
    for y in range(h):
        seed(0, y)
        seed(w - 1, y)
    while q:
        x, y = q.popleft()
        if x > 0:
            seed(x - 1, y)
        if x < w - 1:
            seed(x + 1, y)
        if y > 0:
            seed(x, y - 1)
        if y < h - 1:
            seed(x, y + 1)
    # 第一张保留被壳缘包住的珠光；第二张连枝条缝隙里的纸色也清掉。
    return ~bg, (~bg) & ~cand


def component_boxes(fg: np.ndarray) -> list[tuple[int, int, int, int, int]]:
    """连通域的外接框与面积（8 邻域），按行带 -> x 排序，稳定对应素材表阅读顺序。"""
    h, w = fg.shape
    seen = np.zeros((h, w), dtype=bool)
    out: list[tuple[int, int, int, int, int]] = []
    ys, xs = np.where(fg)
    for sy, sx in zip(ys.tolist(), xs.tolist()):
        if seen[sy, sx]:
            continue
        seen[sy, sx] = True
        q = deque([(sx, sy)])
        n = 0
        x0 = x1 = sx
        y0 = y1 = sy
        while q:
            x, y = q.popleft()
            n += 1
            x0, x1 = min(x0, x), max(x1, x)
            y0, y1 = min(y0, y), max(y1, y)
            for ny in range(max(0, y - 1), min(h, y + 2)):
                for nx in range(max(0, x - 1), min(w, x + 2)):
                    if fg[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True
                        q.append((nx, ny))
        if n > 900:
            out.append((x0, y0, x1, y1, n))
    out.sort(key=lambda b: ((b[1] + 75) // 150, b[0]))
    return out


DECOR_META = [
    # key, 中文名, 类型, 显示倍率；编号按原素材表从上到下、从左到右。
    ("reef-spire", "沉礁石峰", "landmark", 1.28),
    ("tide-rill", "符光潮溪", "landmark", 1.22),
    ("tide-bricks", "古祭石砖", "landmark", 1.20),
    ("pearl-0", "潮光珠贝", "pearl", .92),
    ("pearl-1", "潮光珠贝", "pearl", .92),
    ("pearl-2", "潮光珠贝", "pearl", .92),
    ("pearl-3", "潮光珠贝", "pearl", .92),
    ("pearl-4", "潮光珠贝", "pearl", .92),
    ("pearl-5", "潮光珠贝", "pearl", .92),
    ("coral-violet", "紫枝珊瑚", "coral", 1.22),
    ("coral-fan", "橘扇贝", "coral", 1.16),
    ("coral-amber", "琥珀珊瑚", "coral", 1.26),
    ("coral-blush", "粉枝珊瑚", "coral", 1.24),
    ("coral-rose", "玫红珊瑚", "coral", 1.26),
    ("weed-forest", "墨青海草", "weed", 1.24),
    ("weed-jade", "碧玉海草", "weed", 1.24),
    ("weed-curl", "青碧卷草", "weed", 1.20),
    ("weed-moss", "苔绿海草", "weed", 1.28),
    ("weed-leaf", "翠叶海草", "weed", 1.26),
    ("coral-ember", "赤焰珊瑚", "coral", 1.24),
    ("coral-lilac", "紫管珊瑚", "coral", 1.24),
    ("coral-orchid", "藤紫珊瑚", "coral", 1.22),
    ("coral-lime", "黄绿珊瑚", "coral", 1.26),
    ("coral-teal", "深青珊瑚", "coral", 1.28),
    ("weed-sway", "浅翡翠草", "weed", 1.20),
    ("weed-spiral", "墨绿卷草", "weed", 1.24),
    ("weed-sun", "日光海草", "weed", 1.22),
    ("weed-gold", "金绿海草", "weed", 1.24),
    ("weed-lagoon", "蓝绿海草", "weed", 1.22),
]
GRID = 4
SOLID_COVERAGE = .43


def pixelate(crop_rgb: np.ndarray, crop_fg: np.ndarray, colors: int, brightness: float, saturation: float) -> Image.Image:
    """预乘到 4px 网格，保留轮廓亮色；硬透明，色板无抖动。"""
    h, w = crop_fg.shape
    ph, pw = (-h) % GRID, (-w) % GRID
    rgb = np.pad(crop_rgb.astype(np.float32), ((0, ph), (0, pw), (0, 0)), constant_values=255)
    fg = np.pad(crop_fg, ((0, ph), (0, pw)), constant_values=False).astype(np.float32)
    oh, ow = fg.shape[0] // GRID, fg.shape[1] // GRID
    pm = rgb * fg[:, :, None]
    cov = fg.reshape(oh, GRID, ow, GRID).mean(axis=(1, 3))
    s = pm.reshape(oh, GRID, ow, GRID, 3).sum(axis=(1, 3))
    cnt = fg.reshape(oh, GRID, ow, GRID).sum(axis=(1, 3))
    col = s / np.maximum(cnt[:, :, None], 1.0)
    out = np.zeros((oh, ow, 4), dtype=np.uint8)
    solid = cov >= SOLID_COVERAGE
    out[:, :, :3] = np.clip(col, 0, 255).astype(np.uint8)
    out[:, :, 3] = np.where(solid, 255, 0).astype(np.uint8)
    colored = Image.fromarray(out[:, :, :3], "RGB")
    colored = ImageEnhance.Brightness(colored).enhance(brightness)
    colored = ImageEnhance.Contrast(colored).enhance(1.045)
    colored = ImageEnhance.Color(colored).enhance(saturation)
    n_unique = len({tuple(int(v) for v in p) for p in np.asarray(colored)[solid].reshape(-1, 3)})
    if n_unique > 0:
        q = colored.quantize(colors=min(colors, n_unique), method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert("RGB")
        colored = q
    alpha = Image.fromarray(out[:, :, 3], "L")
    result = colored.convert("RGBA")
    result.putalpha(alpha)
    # 裁掉仅由补齐产生的空边。
    return result.crop(result.getbbox())


def make_decor():
    sheet = np.asarray(Image.open(SRC / "abyss-decor-sheet.jpg").convert("RGB"))
    fg, solid_fg = foreground_from_white(sheet)
    boxes = component_boxes(solid_fg)
    if len(boxes) != len(DECOR_META):
        raise SystemExit(f"decor components {len(boxes)} != expected {len(DECOR_META)}: {boxes}")
    items = []
    imgs: list[Image.Image] = []
    for i, ((x0, y0, x1, y1, area), (key, cn, kind, scale)) in enumerate(zip(boxes, DECOR_META)):
        pad = 1
        lx0, ly0 = max(0, x0 - pad), max(0, y0 - pad)
        lx1, ly1 = min(sheet.shape[1] - 1, x1 + pad), min(sheet.shape[0] - 1, y1 + pad)
        rgb = sheet[ly0:ly1 + 1, lx0:lx1 + 1]
        mask = (fg if kind == "pearl" else solid_fg)[ly0:ly1 + 1, lx0:lx1 + 1].copy()
        # 只留这一件：bbox 外的其他像素（如果有）清掉，保证拆件干净。
        keep = np.zeros_like(mask)
        keep[y0 - ly0:y1 - ly0 + 1, x0 - lx0:x1 - lx0 + 1] = True
        mask &= keep
        if kind == "pearl":
            colors, bright, sat = 64, .98, 1.03
        elif kind == "landmark":
            colors, bright, sat = 52, .93, 1.02
        elif kind == "coral":
            colors, bright, sat = 40, .88, 1.03
        else:
            colors, bright, sat = 36, .91, 1.02
        pixel = pixelate(rgb, mask, colors, bright, sat)
        w, h = pixel.size
        name = f"abyss-decor-{key}"
        pixel.save(GEN / f"{name}.png", optimize=True)
        imgs.append(pixel)
        items.append({
            "key": key, "name": cn, "kind": kind, "w": w, "h": h,
            "anchor": [w / 2, h], "scale": scale,
            "colors": len(pixel.convert("RGB").getcolors(100000) or []),
            "sourceBox": [x0, y0, x1, y1], "uri": data_uri(pixel),
        })
    return imgs, items


def make_previews(maps: list[Image.Image], imgs: list[Image.Image]) -> None:
    # 八层底图总览，每格 336×216（最近邻放大）。
    w, h, gap, cols = 336, 216, 14, 4
    sheet = Image.new("RGB", (cols * w + (cols + 1) * gap, 2 * h + 3 * gap + 30), "#06121e")
    d = ImageDraw.Draw(sheet)
    for i, (im, look) in enumerate(zip(maps, DEPTH_LOOKS)):
        x = gap + (i % cols) * (w + gap)
        y = gap + (i // cols) * (h + gap + 15)
        d.text((x + 3, y), f"D{i + 1} / depth treatment", fill="#d7ecf5")
        sheet.paste(im.resize((w, h), Image.Resampling.NEAREST), (x, y + 15))
    sheet.save(GEN / "abyss-map-depths-preview.png", optimize=True)

    # 装饰拆件总览：深底、2× 最近邻；上排三件地景，下排珠贝和珊瑚/海草。
    canvas = Image.new("RGB", (1480, 880), "#0b2231")
    d = ImageDraw.Draw(canvas)
    x = 28
    for i, im in enumerate(imgs[:3]):
        w, h = im.width * 2, im.height * 2
        if x + w > canvas.width - 20:
            break
        canvas.paste(im.resize((w, h), Image.Resampling.NEAREST), (x, 34), im.resize((w, h), Image.Resampling.NEAREST))
        d.text((x + 4, 12), f"{DECOR_META[i][0]}  {im.width}×{im.height}", fill="#b8deea")
        x += w + 28
    for row, (ids, label) in enumerate(((range(3, 9), "pearls / 6"), (range(9, 19), "corals + seaweeds upper / 10"), (range(19, 29), "corals + seaweeds lower / 10"))):
        yy = 320 + row * 180
        d.text((28, yy - 20), label, fill="#7fcbd9")
        xx = 28
        for i in ids:
            im = imgs[i]
            tile = im.resize((im.width * 2, im.height * 2), Image.Resampling.NEAREST)
            if xx + tile.width > canvas.width - 16:
                break
            canvas.paste(tile, (xx, yy + 140 - tile.height), tile)
            xx += max(tile.width + 14, 106)
    canvas.save(GEN / "abyss-decor-preview.png", optimize=True)


def main() -> None:
    GEN.mkdir(parents=True, exist_ok=True)
    maps = make_maps()
    grades, scenery = make_light_and_scenery(maps)
    imgs, items = make_decor()
    make_previews(maps, imgs)
    manifest = {
        "version": 2, "type": "abyss-map", "world": [WORLD_W, WORLD_H],
        "grades": grades, "scenery": scenery,
        "depths": [{
            "depth": i + 1, "name": look["name"], "w": MAP_W, "h": MAP_H,
            "flipx": look["flipx"], "flipy": look["flipy"], "zoom": look["zoom"],
            "colors": MAP_COLORS, "uri": data_uri(im),
        } for i, (im, look) in enumerate(zip(maps, DEPTH_LOOKS))],
    }
    out = "window.TIDE_ART_ABYSS_MAP = " + json.dumps(manifest, ensure_ascii=False, separators=(",", ":")) + ";\n"
    (ROOT / "assets" / "abyss-map-art.js").write_text(out, encoding="utf-8")
    decor = {
        "version": 2, "type": "abyss-decor", "pixelGrid": GRID, "solidCoverage": SOLID_COVERAGE,
        "painting": {
            "ambientMix": .58,
            "pearl": {"sat": .45, "gain": .52}, "coral": {"sat": .60, "gain": .70},
            "weed": {"sat": .58, "gain": .76}, "landmark": {"sat": .76, "gain": .90},
            "tide-rill": {"sat": .72, "gain": .74}, "tide-bricks": {"sat": .70, "gain": .82},
        },
        "sheet": [1706, 1279], "items": items,
    }
    out = "window.TIDE_ART_ABYSS_DECOR = " + json.dumps(decor, ensure_ascii=False, separators=(",", ":")) + ";\n"
    (ROOT / "assets" / "abyss-decor-art.js").write_text(out, encoding="utf-8")
    for p in sorted(GEN.glob("abyss-map-d*.png")):
        print(p.name, Image.open(p).size, p.stat().st_size)
    for it, im in zip(items, imgs):
        print(f"{it['key']:15s} {it['kind']:8s} {im.width:3d}×{im.height:<3d} colors={it['colors']:2d} shown×{it['scale']} = {im.width * it['scale']:.0f}×{im.height * it['scale']:.0f}")
    print("map manifest", (ROOT / "assets" / "abyss-map-art.js").stat().st_size, "decor manifest", (ROOT / "assets" / "abyss-decor-art.js").stat().st_size)


if __name__ == "__main__":
    main()
