"""潮汐遗迹 · 灯鮟鱇精英像素美术管线

输入：assets/source/angler.jpg（主人提供的单张立绘）
输出：assets/gen/angler-swim-0..3.png（同一形态的四个游动帧）
      assets/gen/angler-preview.png（深海底放大预览）
      assets/angler-art.js（离线 data URI、锚点、灯饵位置）

沿用牡蛎/棘尾虾的去底→预乘降采样→限制色板硬边像素法。
单张立绘用柔和的局部形变派生出尾鳍摆动、灯饵摇曳的四个姿态，
游戏按步态相位轮换底图，再叠加运行时的小幅呼吸与灯饵明灭。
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
GEN = ROOT / "assets" / "gen"
SOURCE = ROOT / "assets" / "source" / "angler.jpg"
LOGICAL_WIDTH = 88
DISPLAY_SCALE = 1.8
COLORS = 42
FRAMES = 4


def flood_background(rgb: np.ndarray) -> np.ndarray:
    """从四边泛洪近白、低饱和的底；粗黑轮廓把它与牙、眼、腹部高光隔开。"""
    h, w, _ = rgb.shape
    a = rgb.astype(np.int16)
    mx = a.max(axis=2)
    mn = a.min(axis=2)
    lum = a @ np.array([0.299, 0.587, 0.114])
    cand = (lum > 196) & (mn > 168) & ((mx - mn) < 48)
    seen = np.zeros((h, w), dtype=bool)
    q: deque[tuple[int, int]] = deque()

    def seed(x: int, y: int) -> None:
        if cand[y, x] and not seen[y, x]:
            seen[y, x] = True
            q.append((x, y))

    for x in range(w):
        seed(x, 0)
        seed(x, h - 1)
    for y in range(h):
        seed(0, y)
        seed(w - 1, y)
    while q:
        x, y = q.popleft()
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < w and 0 <= ny < h and cand[ny, nx] and not seen[ny, nx]:
                seen[ny, nx] = True
                q.append((nx, ny))
    return seen


def main_component(foreground: np.ndarray) -> np.ndarray:
    """保留最大的前景连通体，剔除画纸上的零星噪点。"""
    h, w = foreground.shape
    vis = np.zeros((h, w), dtype=bool)
    best: list[tuple[int, int]] = []
    ys, xs = np.where(foreground)
    for sy, sx in zip(ys.tolist(), xs.tolist()):
        if vis[sy, sx]:
            continue
        vis[sy, sx] = True
        q: deque[tuple[int, int]] = deque([(sx, sy)])
        comp: list[tuple[int, int]] = []
        while q:
            x, y = q.popleft()
            comp.append((x, y))
            for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                if 0 <= nx < w and 0 <= ny < h and foreground[ny, nx] and not vis[ny, nx]:
                    vis[ny, nx] = True
                    q.append((nx, ny))
        if len(comp) > len(best):
            best = comp
    mask = np.zeros((h, w), dtype=np.uint8)
    if best:
        bx, by = zip(*best)
        mask[list(by), list(bx)] = 255
    return mask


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


def gauss(h: int, w: int, cx: float, cy: float, sx: float, sy: float) -> np.ndarray:
    yy, xx = np.mgrid[0:1:complex(0, h), 0:1:complex(0, w)]
    return np.exp(-(((xx - cx) / sx) ** 2 + ((yy - cy) / sy) ** 2) * 0.5)


def make_frames(rgba: np.ndarray) -> list[Image.Image]:
    """由原姿派生四个低分辨率游姿：尾鳍推水、灯饵前后摆动、身体轻微起伏。"""
    h, w = rgba.shape[:2]
    # 归一化坐标的权重区：左下是尾鳍，右上是弯杆末端的灯饵，身体中央权重最低。
    tail = gauss(h, w, 0.11, 0.71, 0.19, 0.22)
    lower_fin = gauss(h, w, 0.06, 0.55, 0.13, 0.14)
    lure = gauss(h, w, 0.79, 0.205, 0.15, 0.14)
    lure_arm = gauss(h, w, 0.72, 0.35, 0.21, 0.25)
    frames: list[Image.Image] = []
    # 相位/位移符号：两帧交替推水，中间两帧向中线回收；不是整张机械旋转。
    for i in range(FRAMES):
        phase = (i / FRAMES) * 2 * np.pi
        sway = np.sin(phase)
        recoil = np.cos(phase)
        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        # 输出像素采样回输入的位置（反向位移）。
        dx = (-46 * tail * sway) + (19 * lower_fin * recoil) + (38 * lure * sway) + (15 * lure_arm * sway)
        dy = (36 * tail * sway) + (13 * lower_fin * recoil) - (23 * lure * recoil) - (7 * lure_arm * sway)
        dx += (xx - w * 0.50) * (0.012 * recoil)  # 轻微呼吸，鳍与身体边缘因此也会走形
        dy += (yy - h * 0.52) * (0.018 * sway)
        # 尾柄连接处权重自然衰减；最外侧鳍膜推水幅度足够在 88px 底图上形成 2–3 像素差。
        warped = bilinear(rgba.astype(np.float32), xx + dx, yy + dy)
        # 形变后再对透明边界做一次阈值清理，避免双线性把颜色渗成半透明毛边。
        arr = np.clip(warped, 0, 255).astype(np.uint8)
        frames.append(Image.fromarray(arr, "RGBA"))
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


def quantize(rgb: np.ndarray, alpha: np.ndarray) -> Image.Image:
    im = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8), "RGB")
    im = ImageEnhance.Color(im).enhance(1.04)
    im = ImageEnhance.Contrast(im).enhance(1.06)
    q = im.quantize(colors=COLORS, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert("RGB")
    out = np.dstack([np.asarray(q), np.where(alpha >= 108, 255, 0).astype(np.uint8)])
    return Image.fromarray(out, "RGBA")


def data_uri(im: Image.Image) -> str:
    buf = io.BytesIO()
    im.save(buf, format="PNG", optimize=True)
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode("ascii")


def main() -> None:
    GEN.mkdir(parents=True, exist_ok=True)
    rgb = np.asarray(Image.open(SOURCE).convert("RGB"))
    mask = main_component(~flood_background(rgb))
    yy, xx = mask.nonzero()
    x0, x1, y0, y1 = int(xx.min()), int(xx.max()), int(yy.min()), int(yy.max())
    # 留出形变空间，避免摆尾/灯饵晃动被画幅裁断；四帧共享同一画幅和锚点。
    pad = 36
    x0 = max(0, x0 - pad); x1 = min(rgb.shape[1] - 1, x1 + pad)
    y0 = max(0, y0 - pad); y1 = min(rgb.shape[0] - 1, y1 + pad)
    rgba = np.dstack([rgb, mask])[y0:y1 + 1, x0:x1 + 1]
    sw, sh = rgba.shape[1], rgba.shape[0]
    out_w = LOGICAL_WIDTH
    out_h = round(sh * out_w / sw)
    # 锚点在鱼身重心（避开高伸的灯杆）；灯饵、口部逻辑坐标由实测包围盒推得，运行时使用。
    center = (xx.mean(), yy.mean())
    anchor = [round((center[0] - x0) * out_w / sw, 2), round((center[1] - y0) * out_h / sh, 2)]
    # 原图灯球在包围盒右上；更精确的灯球中心 = 高亮/近白团块中心，在源图 ROI 内寻找。
    roi = rgb[int(y0 + sh * .09):int(y0 + sh * .32), int(x0 + sw * .69):int(x0 + sw * .90)].astype(np.int16)
    lumroi = roi @ np.array([.299, .587, .114])
    gy, gx = np.where(lumroi > 225)
    if len(gx):
        lx = (gx.mean() + x0 + sw * .69 - x0) * out_w / sw
        ly = (gy.mean() + y0 + sh * .09 - y0) * out_h / sh
    else:
        lx, ly = out_w * .79, out_h * .205
    manifest_sprites = {}
    out: list[Image.Image] = []
    print("bbox", (x0, y0, x1, y1), "logical", (out_w, out_h), "center", center, "anchor", anchor)
    for key, frame in zip(("swim0", "swim1", "swim2", "swim3"), make_frames(rgba)):
        crop = np.asarray(frame)
        small_rgb, small_a = premul_drop(crop, (out_w, out_h))
        pix = quantize(small_rgb, small_a)
        pix.save(GEN / f"angler-{key}.png")
        out.append(pix)
        manifest_sprites[key] = {"w": out_w, "h": out_h, "anchor": anchor, "uri": data_uri(pix)}
        print(key, "opaque", int((small_a >= 108).sum()))
    padp = 14
    pw = out_w + padp * 2
    ph = (out_h + padp) * FRAMES + padp
    sheet = Image.new("RGBA", (pw, ph), (6, 24, 39, 255))
    for i, im in enumerate(out):
        sheet.alpha_composite(im, (padp, padp + i * (out_h + padp)))
    sheet.resize((pw * 4, ph * 4), Image.Resampling.NEAREST).convert("RGB").save(GEN / "angler-preview.png")
    manifest = {
        "version": 1, "type": "angler", "display": {"scale": DISPLAY_SCALE}, "sprites": manifest_sprites,
        "lure": [round(lx, 2), round(ly, 2)],
        "credit": "灯鮟鱇造型来自主人提供的立绘；去底、四帧低颗粒像素化由 tools/make_angler_art.py 生成。",
    }
    text = "/* 自动生成：由 tools/make_angler_art.py 产出；游戏运行时不依赖此脚本。 */\nwindow.TIDE_ART_ANGLER = " + json.dumps(manifest, ensure_ascii=False, separators=(",", ":")) + ";\n"
    (ROOT / "assets" / "angler-art.js").write_text(text, encoding="utf-8")
    print("manifest bytes", len(text.encode("utf-8")), "lure", manifest["lure"])


if __name__ == "__main__":
    main()
