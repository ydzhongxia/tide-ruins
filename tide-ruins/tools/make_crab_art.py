"""渊底巨螯 · 拆件像素美术管线

输入：assets/source/crab.jpg（主人提供的设定图，1706×1279 白底设定稿）。
把图上原本分开的岩甲部件逐个去底、统一缩到低颗粒像素网格，保留古金纹、
苔绿和暗金眼，再输出为离线可拼装的 data URI 部件库。
游戏运行时由 drawCrabArt 把这些部件拼成巨螯：步足交错踏海床，双螯可抬起、
砸地、前探抓取；古纹另有一张暖色选区图供受击发亮。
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
SOURCE = ROOT / "assets" / "source" / "crab.jpg"
GEN = ROOT / "assets" / "gen"
OUT_JS = ROOT / "assets" / "crab-art.js"

GRID = 5                 # 原稿 5×5 像素落进一个逻辑像素
DISPLAY_SCALE = 2.0      # 屏幕倍率：块面粗砺但轮廓仍读得出甲片、巨钳、眼睛
PALETTE = {
    "core": 48, "head": 30, "clawL": 38, "clawR": 38,
    "limbL": 34, "limbR": 34, "legL": 26, "legR": 26, "tail": 24,
}
# 原始图上的连通块位置（依次：上中头、左上钳、右上钳、中央背甲与面甲、
# 左下长臂、右下臂、两根前足、右下小护片）。由图像处理自动重新定位，不裁切。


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
        if len(pts) > 1200:
            arr = np.array(pts)
            out.append({
                "area": len(pts), "x0": int(arr[:, 1].min()), "x1": int(arr[:, 1].max()) + 1,
                "y0": int(arr[:, 0].min()), "y1": int(arr[:, 0].max()) + 1, "pts": arr,
            })
    return out


def name_components(comps):
    # 按实际版面位置命名：先认中央最大的核心，再按左右上/下的几何归属。
    comps = sorted(comps, key=lambda c: c["area"], reverse=True)
    core = comps[0]
    rest = comps[1:]
    named = {"core": core}
    used = set()

    def take(test):
        best = None
        for i, c in enumerate(rest):
            if i in used:
                continue
            if test(c) and (best is None or c["area"] > rest[best]["area"]):
                best = i
        if best is not None:
            used.add(best)
            return rest[best]
        return None

    cx = lambda c: (c["x0"] + c["x1"]) / 2
    cy = lambda c: (c["y0"] + c["y1"]) / 2
    named["head"] = take(lambda c: cy(c) < 300 and c["area"] < 70000)
    named["clawL"] = take(lambda c: cx(c) < 600 and cy(c) < 550)
    named["clawR"] = take(lambda c: cx(c) > 1100 and cy(c) < 550)
    named["limbL"] = take(lambda c: cx(c) < 600 and cy(c) > 520)
    named["limbR"] = take(lambda c: cx(c) > 1100 and cy(c) > 520 and c["x0"] < 1300)
    named["legL"] = take(lambda c: 550 < cx(c) < 800 and cy(c) > 850)
    named["legR"] = take(lambda c: 900 <= cx(c) < 1250 and cy(c) > 850)
    named["tail"] = take(lambda c: True)
    missing = [k for k in PALETTE if not named.get(k)]
    if missing:
        raise RuntimeError(f"crab sheet: missing pieces {missing}")
    return named


def pixelate(rgb: np.ndarray, alpha: np.ndarray, colors: int) -> Image.Image:
    """预乘后整格降采样，硬 alpha 截断，再做无抖动色板压缩。"""
    h, w = alpha.shape
    ow, oh = (w + GRID - 1) // GRID, (h + GRID - 1) // GRID
    # 补透明边到 GRID 整数倍，避免 LANCZOS 在边缘卷出亮边。
    aw, ah = ow * GRID, oh * GRID
    a = np.zeros((ah, aw), dtype=np.float32)
    a[:h, :w] = alpha.astype(np.float32) / 255.0
    pm = np.zeros((ah, aw, 3), dtype=np.float32)
    pm[:h, :w] = rgb.astype(np.float32) * (alpha.astype(np.float32) / 255.0)[..., None]
    # 预乘盒子平均再开方保留暗甲细节，结果比直接 LANCZOS 更接近手绘像素块。
    A = a.reshape(oh, GRID, ow, GRID).mean(axis=(1, 3))
    P = pm.reshape(oh, GRID, ow, GRID, 3).mean(axis=(1, 3))
    rgb_out = np.zeros((oh, ow, 3), dtype=np.float32)
    safe = np.maximum(A, 1e-4)
    rgb_out = P / safe[..., None]
    solid = A >= 0.48
    rgb_img = Image.fromarray(np.clip(rgb_out, 0, 255).astype(np.uint8), "RGB")
    rgb_img = ImageEnhance.Color(rgb_img).enhance(1.06)
    rgb_img = ImageEnhance.Contrast(rgb_img).enhance(1.04)
    q = rgb_img.quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert("RGB")
    arr = np.asarray(q).copy()
    arr[~solid] = 0
    rgba = np.dstack([arr, (solid * 255).astype(np.uint8)])
    return Image.fromarray(rgba, "RGBA")


def data_uri(img: Image.Image) -> str:
    b = io.BytesIO()
    img.save(b, format="PNG", optimize=True)
    return "data:image/png;base64," + base64.b64encode(b.getvalue()).decode("ascii")


def main():
    GEN.mkdir(parents=True, exist_ok=True)
    orig = Image.open(SOURCE).convert("RGB")
    src = np.asarray(orig)
    # 白底以及设定稿纸面的浅灰泛白都属于背景；暗岩甲、暗金和苔绿保留。
    fg = src.min(axis=2) < 212
    named = name_components(components(fg))
    parts = {}
    for name in PALETTE:
        c = named[name]
        pad = 3
        x0, y0 = max(0, c["x0"] - pad), max(0, c["y0"] - pad)
        x1, y1 = min(src.shape[1], c["x1"] + pad), min(src.shape[0], c["y1"] + pad)
        sub = src[y0:y1, x0:x1]
        mask = np.zeros(sub.shape[:2], dtype=np.uint8)
        pts = c["pts"]
        mask[pts[:, 0] - y0, pts[:, 1] - x0] = 255
        # 部件之间本来留白；填回被高光打穿的小孔，避免甲片上出现透明针孔。
        # 仅填充包围盒内部被掩码包围的小空洞，不影响部件缝隙。
        inv = mask == 0
        lab = np.zeros_like(mask, dtype=np.int32)
        idx = 0
        hh, ww = inv.shape
        for yy in range(hh):
            for xx in range(ww):
                if not inv[yy, xx] or lab[yy, xx]:
                    continue
                idx += 1
                q = deque([(yy, xx)])
                lab[yy, xx] = idx
                cell = []
                edge = False
                while q:
                    py, px = q.popleft()
                    cell.append((py, px))
                    if py in (0, hh - 1) or px in (0, ww - 1):
                        edge = True
                    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                        ny, nx = py + dy, px + dx
                        if 0 <= ny < hh and 0 <= nx < ww and inv[ny, nx] and not lab[ny, nx]:
                            lab[ny, nx] = idx
                            q.append((ny, nx))
                if not edge and len(cell) <= 450:
                    cyx = np.array(cell)
                    mask[cyx[:, 0], cyx[:, 1]] = 255
        # 孔洞被填的位置像素取自图像本身；若孔内是白纸，用邻域中位暗色覆盖。
        filled = (mask > 0) & (sub.min(axis=2) >= 212)
        if filled.any():
            work = sub.copy()
            for _ in range(8):
                holes = filled & (work.min(axis=2) >= 212)
                if not holes.any():
                    break
                nxt = work.copy()
                ys, xs = np.nonzero(holes)
                for yy, xx in zip(ys, xs):
                    neigh = work[max(0, yy - 1):yy + 2, max(0, xx - 1):xx + 2].reshape(-1, 3)
                    ok = neigh[neigh.min(axis=1) < 212]
                    if len(ok):
                        nxt[yy, xx] = np.median(ok, axis=0).astype(np.uint8)
                work = nxt
            sub = work
        img = pixelate(sub, mask, PALETTE[name])
        img.save(GEN / f"crab-{name}.png", optimize=True)
        parts[name] = {
            "w": img.width, "h": img.height, "uri": data_uri(img),
            "sourceBox": [int(c["x0"]), int(c["y0"]), int(c["x1"]), int(c["y1"])],
        }
    # 古纹暖金选区：只取中央巨甲的暖色线，运行时原位叠加发光，不改底图像素。
    c = named["core"]
    x0, y0, x1, y1 = c["x0"] - 3, c["y0"] - 3, c["x1"] + 3, c["y1"] + 3
    sub = src[y0:y1, x0:x1].astype(np.float32)
    r, g, b = sub[..., 0], sub[..., 1], sub[..., 2]
    warm = np.clip((r - g * .96 - 5) / 24, 0, 1) * np.clip((r - b * .90 - 18) / 36, 0, 1)
    warm = np.clip(warm * 1.9, 0, 1)
    cw, ch = parts["core"]["w"], parts["core"]["h"]
    ah, aw = ch * GRID, cw * GRID
    m = np.zeros((ah, aw), dtype=np.float32)
    m[:warm.shape[0], :warm.shape[1]] = warm
    A = m.reshape(ch, GRID, cw, GRID).max(axis=(1, 3))
    A = np.clip(A * 1.6, 0, 1)
    # 暖色石块本身也带一点红，直接叠发光会把整块背甲铺成矩形光幕。
    # 压低底噪后再截断，只留下真正发金的裂纹供运行时点亮。
    A = np.clip((A - .20) / .40, 0, 1)
    arr = np.zeros((ch, cw, 4), dtype=np.uint8)
    arr[..., 0] = 255; arr[..., 1] = 205; arr[..., 2] = 106
    arr[..., 3] = (A * 255).astype(np.uint8)
    runes = Image.fromarray(arr, "RGBA")
    runes.save(GEN / "crab-runes.png", optimize=True)
    parts["runes"] = {"w": cw, "h": ch, "uri": data_uri(runes)}
    manifest = {
        "version": 1, "type": "crab", "display": {"scale": DISPLAY_SCALE},
        "pixelGrid": GRID, "sourceSize": [orig.width, orig.height], "parts": parts,
        "credit": "主人 2026-12-26 提供的渊底巨螯设定图；拆件像素化并保留古金纹/苔绿/暗金眼",
    }
    js = "/* 自动生成：python tide-ruins/tools/make_crab_art.py */\nwindow.TIDE_ART_CRAB=" + json.dumps(manifest, ensure_ascii=False, separators=(",", ":")) + ";\n"
    OUT_JS.write_text(js, encoding="utf-8")
    # 深海底接触表：部件按名字排开、放大两倍最近邻，方便逐件核对。
    names = list(PALETTE)
    cellw, cellh = 180, 190
    sheet = Image.new("RGBA", (cellw * 5, cellh * 2 + 90), "#071a2b")
    d = ImageDraw.Draw(sheet)
    for i, name in enumerate(names):
        im = Image.open(GEN / f"crab-{name}.png").convert("RGBA")
        im2 = im.resize((im.width * 2, im.height * 2), Image.Resampling.NEAREST)
        col, row = i % 5, i // 5
        ox = col * cellw + (cellw - im2.width) // 2
        oy = row * cellh + 22 + max(0, (166 - im2.height) // 2)
        sheet.alpha_composite(im2, (ox, oy))
        d.text((col * cellw + 10, row * cellh + 5), f"{name}  {im.width}x{im.height}", fill="#9fdcf0")
    # 底部一排：原尺寸古纹选区在暗底上的金线示意
    rr = runes.resize((cw, ch), Image.Resampling.NEAREST)
    sheet.alpha_composite(rr, (16, 380 + 15))
    d.text((cw + 30, 380 + 18), "crab-runes  (warm inlay mask)", fill="#ffd989")
    sheet.convert("RGB").save(GEN / "crab-preview.png", optimize=True)
    print("crab pieces:", {k: [v["w"], v["h"]] for k, v in parts.items()})
    print("manifest bytes", len(js.encode("utf-8")), "runes opaque", int((A > 0.3).sum()))


if __name__ == "__main__":
    main()
