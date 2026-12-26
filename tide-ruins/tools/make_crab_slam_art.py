"""巨钳砸地：把主人给的一张完整岩刺喷发图画成离线像素素材。

白底原图的岩体、青蓝裂纹、暖金裂边和浅色烟尘用亮度/彩度反算软透明度，
再按固定小格预乘降采样、无抖动量化；整幅就是“一次砸地”的单段素材。
游戏把同一个单段沿挥击方向排成数个落点，分时钻出、撑开、回落，形成连串喷发。
"""
import base64
import io
import json
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageEnhance

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "assets" / "source" / "crab-slam.jpg"
GEN = ROOT / "assets" / "gen"
OUT_JS = ROOT / "assets" / "crab-slam-art.js"

GRID = 6
COLORS = 72
SOURCE_SIZE = (1706, 1279)
INK_CUT = 8.0
INK_FULL = 118.0
ALPHA_GAMMA = 0.86
ALPHA_LEVELS = 16
DISPLAY_SCALE = 0.90
BRIGHTNESS = 0.76
CONTRAST = 1.12
SATURATION = 0.92


def data_uri(image):
    buf = io.BytesIO()
    image.save(buf, format="PNG", optimize=True)
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode("ascii")


def pixelate(orig, graded):
    w, h = orig.size
    cols = math.ceil(w / GRID)
    rows = math.ceil(h / GRID)
    pad = Image.new("RGB", (cols * GRID, rows * GRID), (254, 254, 254))
    pad.paste(orig, (0, 0))
    rgb = np.asarray(pad).astype(np.float32) / 255.0
    # 透明度必须从原图的白底判断；调暗颜色不能让白纸也变成半透明。
    ink = (1.0 - rgb.min(axis=2)) * 255.0
    alpha = np.clip((ink - INK_CUT) / (INK_FULL - INK_CUT), 0.0, 1.0) ** ALPHA_GAMMA
    alpha[ink <= INK_CUT] = 0.0
    # 预乘后取格均值：格内覆盖率决定像素透明程度，而不是把浅色背景一起揉进 RGB。
    paint_pad = Image.new("RGB", (cols * GRID, rows * GRID), (254, 254, 254))
    paint_pad.paste(graded, (0, 0))
    paint = np.asarray(paint_pad).astype(np.float32) / 255.0
    prem = paint * alpha[..., None]
    prem = prem.reshape(rows, GRID, cols, GRID, 3).mean(axis=(1, 3))
    cov = alpha.reshape(rows, GRID, cols, GRID).mean(axis=(1, 3))
    straight = (prem / np.maximum(cov[..., None], 1e-5)).clip(0, 1)
    # 硬透明阈值只丢掉格内不足 2% 的浮尘，保留边缘和光纹的软过渡。
    cov[cov < 0.018] = 0.0
    rgb8 = (straight * 255 + 0.5).astype(np.uint8)
    a8 = (np.round(cov * ALPHA_LEVELS) / ALPHA_LEVELS * 255).astype(np.uint8)
    rgba = np.dstack([rgb8, a8])
    rgba[a8 == 0, :3] = 0
    return Image.fromarray(rgba, "RGBA")


def main():
    GEN.mkdir(parents=True, exist_ok=True)
    orig = Image.open(SOURCE).convert("RGB")
    assert orig.size == SOURCE_SIZE
    # 稍微压住纯白边里的暖色噪点；岩蓝、青裂光、暖金裂边都保留原来的冷暖对照。
    graded = ImageEnhance.Brightness(orig).enhance(BRIGHTNESS)
    graded = ImageEnhance.Contrast(graded).enhance(CONTRAST)
    graded = ImageEnhance.Color(graded).enhance(SATURATION)
    pixel = pixelate(orig, graded)
    bbox = pixel.getbbox()
    x0, y0, x1, y1 = bbox
    sprite = pixel.crop(bbox)
    w, h = sprite.size
    # 底部中心为地面落点；向上生长时位置与宽度保持不变。
    anchor = [w * 0.5, h]
    out = GEN / "crab-slam.png"
    sprite.save(out)
    print("sprite", w, h, "bytes", out.stat().st_size, "alpha stats", {
        "clear": int((np.array(sprite)[..., 3] == 0).sum()),
        "soft": int(((np.array(sprite)[..., 3] > 0) & (np.array(sprite)[..., 3] < 255)).sum()),
        "solid": int((np.array(sprite)[..., 3] == 255).sum()),
    })
    manifest = {
        "version": 1, "type": "crab-slam-burst",
        "display": {"scale": DISPLAY_SCALE},
        "pixelGrid": GRID, "colors": COLORS, "alphaLevels": ALPHA_LEVELS,
        "sourceSize": list(SOURCE_SIZE),
        "sprite": {"w": w, "h": h, "anchor": anchor, "uri": data_uri(sprite)},
        "credit": "主人提供的巨钳砸地岩刺原图 assets/source/crab-slam.jpg；白底抠图、预乘像素化，作为一次砸地的单段素材。",
    }
    OUT_JS.write_text("window.TIDE_ART_CRAB_SLAM=" + json.dumps(manifest, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
    # 对照预览：左原图缩略；中为深海底色上的整幅像素素材。
    sheet = Image.new("RGB", (1500, 500), "#071a2a")
    d = ImageDraw.Draw(sheet)
    thumb = orig.resize((340, 255), Image.Resampling.LANCZOS)
    sheet.paste(thumb, (24, 64))
    d.text((24, 32), "SOURCE / supplied slam image", fill="#cfe9f0")
    full = sprite.resize((int(w * 1.12), int(h * 1.12)), Image.Resampling.NEAREST)
    sheet.paste(full, (390, 52), full)
    d.text((390, 32), f"PIXEL SPRITE / {w} x {h} / grid {GRID}", fill="#cfe9f0")
    # 右侧展示一次单段素材放大后的像素棱角，便于核对青裂光、暖金边和软烟尘仍可辨。
    close = sprite.crop((38, 0, 204, 187))
    close = close.resize((int(close.width * 1.74), int(close.height * 1.74)), Image.Resampling.NEAREST)
    sheet.paste(close, (790, 46), close)
    d.text((790, 32), "PIXEL DETAIL / 1.74x", fill="#cfe9f0")
    sheet.save(GEN / "crab-slam-preview.png")
    print("sprite", w, h, "manifest", OUT_JS.stat().st_size, "preview saved")


if __name__ == "__main__":
    main()
