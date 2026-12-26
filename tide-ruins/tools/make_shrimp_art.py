"""潮汐遗迹 · 棘尾虾双姿态像素美术管线

输入（主人提供的两张立绘，原始 JPEG 原样保存在 assets/source）：
  shrimp-move.jpg —— 巡游/抬枪立绘
  shrimp-dash.jpg —— 冲刺姿态
输出：
  assets/gen/shrimp-move.png / shrimp-dash.png —— 去底、像素化后的 RGBA 精灵
  assets/gen/shrimp-preview.png                —— 深海底上的放大对照预览
  assets/shrimp-art.js                        —— 随包离线加载的 data URI 与锚点

两张图共用同一“原图像素 → 逻辑像素”比例，冲刺图不单独放大；游戏里两姿态大小一致。
原图的浅蓝背景、绘在身体后面的水纹与气泡都去掉；水花和疾游残影交给运行时按动作绘制。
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
# 主人 02:36 说「棘尾虾像素可以再稍微低一点，跟牡蛎守卫的画风贴近些」：
# 逻辑底图从108px宽降到72px（约为原来的2/3），显示倍率由1.2抬到1.8，
# 海床里的占屏尺寸保持不变，像素块更明确；色板也收窄，向牡蛎的块面感靠拢。
# 牡蛎底图为72px宽、2倍最近邻显示；虾的像素间隔1.8px，已经很接近。
DISPLAY_SCALE = 1.8
MOVE_SOURCE_WIDTH = 1199
LOGICAL_WIDTH = 72
PIXEL_SCALE = LOGICAL_WIDTH / MOVE_SOURCE_WIDTH

# 以“虾身重心”为旋转轴，而不是连枪尖一起取包围盒中心；数值是各姿态逻辑像素的左上锚点。
SPRITES = {
    "move": {"file": "shrimp-move.jpg", "anchor": [42.0, 38.8], "oldSize": [108, 80], "colors": 32},
    "dash": {"file": "shrimp-dash.jpg", "anchor": [34.0, 30.3], "oldSize": [94, 50], "colors": 28},
}


def flood_background(rgb: np.ndarray) -> np.ndarray:
    """从四边泛洪浅而偏冷的背景；保留被暖色描边包住的宝石、高光与内部阴影。"""
    h, w, _ = rgb.shape
    r = rgb[:, :, 0].astype(np.int32)
    g = rgb[:, :, 1].astype(np.int32)
    b = rgb[:, :, 2].astype(np.int32)
    lum = (r * 299 + g * 587 + b * 114) // 1000
    # 橙红甲壳、枪杆都是暖色；背景与身后的水纹是低–中饱和冷蓝。晶石高饱和的蓝不当作背景。
    cand = (b >= r + 2) & (lum > 105) & ((b - r) < 86)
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
    """只保留连通的主体（包括连在手上的长枪），丢掉游离的墨点/气泡。"""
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


def premul_drop(rgba: np.ndarray, size: tuple[int, int]) -> tuple[np.ndarray, np.ndarray]:
    """预乘 alpha 后降采样，避免浅色原底混进透明像素；再由调用方量化色板。"""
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


def quantize(rgb: np.ndarray, alpha: np.ndarray, colors: int) -> Image.Image:
    im = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8), "RGB")
    # 不像原画那样靠大量细碎的粉白渐变撑体积；用稍强的色差/明暗让甲壳高光成块。
    im = ImageEnhance.Color(im).enhance(1.07)
    im = ImageEnhance.Contrast(im).enhance(1.04)
    q = im.quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert("RGB")
    out = np.dstack([np.asarray(q), np.where(alpha >= 105, 255, 0).astype(np.uint8)])
    return Image.fromarray(out, "RGBA")


def data_uri(im: Image.Image) -> str:
    buf = io.BytesIO()
    im.save(buf, format="PNG", optimize=True)
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode("ascii")


def main() -> None:
    GEN.mkdir(parents=True, exist_ok=True)
    out: dict[str, Image.Image] = {}
    manifest_sprites: dict[str, dict] = {}
    for key, cfg in SPRITES.items():
        rgb = np.asarray(Image.open(SOURCE / cfg["file"]).convert("RGB"))
        mask = main_component(~flood_background(rgb))
        yy, xx = mask.nonzero()
        if len(xx) == 0:
            raise RuntimeError(f"没有从 {cfg['file']} 抠出棘尾虾")
        x0, x1, y0, y1 = int(xx.min()), int(xx.max()), int(yy.min()), int(yy.max())
        rgba = np.dstack([rgb, mask])
        out_w = int(round((x1 - x0 + 1) * PIXEL_SCALE))
        out_h = int(round((y1 - y0 + 1) * PIXEL_SCALE))
        crop = rgba[y0:y1 + 1, x0:x1 + 1]
        small_rgb, small_a = premul_drop(crop, (out_w, out_h))
        pix = quantize(small_rgb, small_a, cfg["colors"])
        pix.save(GEN / f"shrimp-{key}.png")
        out[key] = pix
        # 锚点同样随逻辑底图缩放；再由更高的最近邻倍率还原到原来的占屏大小。
        ax = cfg["anchor"][0] * out_w / cfg["oldSize"][0]
        ay = cfg["anchor"][1] * out_h / cfg["oldSize"][1]
        manifest_sprites[key] = {
            "w": out_w, "h": out_h, "anchor": [round(ax, 2), round(ay, 2)],
            "uri": data_uri(pix),
        }
        print(f"{key}: source bbox {(x0, y0, x1, y1)} -> logical {out_w}x{out_h}, opaque {int((small_a >= 105).sum())}")

    # 原图里的身体色仍在，添加一圈深海底预览供人工检查透明边缘、宝石与轮廓。
    pad = 18
    pw = max(im.width for im in out.values()) + pad * 2
    ph = sum(im.height for im in out.values()) + pad * 3
    sheet = Image.new("RGBA", (pw, ph), (6, 24, 39, 255))
    y = pad
    for key in SPRITES:
        im = out[key]
        sheet.alpha_composite(im, ((pw - im.width) // 2, y))
        y += im.height + pad
    sheet.resize((pw * 4, ph * 4), Image.Resampling.NEAREST).convert("RGB").save(GEN / "shrimp-preview.png")

    manifest = {
        "version": 1, "type": "shrimp", "display": {"scale": DISPLAY_SCALE},
        "sprites": manifest_sprites,
        "credit": "棘尾虾移动/冲刺双姿态来自主人提供的立绘；去底与像素化由 tools/make_shrimp_art.py 生成。",
    }
    text = "/* 自动生成：由 tools/make_shrimp_art.py 产出；游戏运行时不依赖此脚本。 */\nwindow.TIDE_ART_SHRIMP = " + json.dumps(manifest, ensure_ascii=False, separators=(",", ":")) + ";\n"
    (ROOT / "assets" / "shrimp-art.js").write_text(text, encoding="utf-8")
    print("manifest bytes", len(text.encode("utf-8")))


if __name__ == "__main__":
    main()
