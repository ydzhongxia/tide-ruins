"""把主人给的章鱼掌柜立绘处理成可内嵌的透明 PNG 与离线 JS 清单。

白底是连成一片的摄影棚背景：只去掉与画幅边缘连通的近白区域，围裙、面具与
贝壳里的白色仍保留；随后轻微羽化透明边缘并裁掉多余留白，输出适合高分屏
Canvas 绘制的高分辨率透明 PNG（高 1200 px）。
"""
import base64
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "assets" / "source" / "merchant.jpg"
PNG = ROOT / "assets" / "merchant.png"
JS = ROOT / "assets" / "merchant-art.js"
TARGET_HEIGHT = 1200


def main():
    if not SOURCE.exists():
        raise FileNotFoundError(f"missing merchant source: {SOURCE}")
    im = Image.open(SOURCE).convert("RGB")
    arr = np.asarray(im).astype(np.int16)
    minc = arr.min(axis=2)
    maxc = arr.max(axis=2)
    # 与边缘连通的近白/浅灰背景视作背景。阈值覆盖底部地面的柔和灰影和
    # 触手之间的亮缝，同时仍会被深色描边挡住，不会渗进围裙、面具与贝壳。
    candidate = (minc >= 200) & ((maxc - minc) <= 30)
    labels, count = ndimage.label(candidate)
    edge_labels = set(np.unique(np.concatenate([
        labels[0, :], labels[-1, :], labels[:, 0], labels[:, -1],
    ])).tolist())
    edge_labels.discard(0)
    background = np.isin(labels, list(edge_labels))
    # 头部右侧、披风与吊挂海螺之间还有两块被描边围住的纯白背景缝隙；
    # 用位置 + 纯中性白统计单独剔除，避免误伤眼睛、围裙或海螺高光。
    objects = ndimage.find_objects(labels)
    for idx, slices in enumerate(objects, start=1):
        if idx in edge_labels or slices is None:
            continue
        ys, xs = slices
        if not (1100 <= xs.start and xs.stop <= 1340 and 790 <= ys.start and ys.stop <= 1050):
            continue
        region = (labels[slices] == idx)
        pix = arr[slices][region]
        brightfrac = float((pix.min(axis=1) > 240).mean())
        chroma = float((pix.max(axis=1) - pix.min(axis=1)).mean())
        if brightfrac > .75 and chroma < 12:
            background |= labels == idx
    alpha = np.where(background, 0, 255).astype(np.uint8)
    # 细羽化透明边缘，去掉缩放后常见的白边；不模糊角色本体。
    alpha_img = Image.fromarray(alpha, "L").filter(ImageFilter.GaussianBlur(0.65))
    rgba = Image.merge("RGBA", (*im.split(), alpha_img))
    bbox = rgba.getchannel("A").point(lambda v: 255 if v > 24 else 0).getbbox()
    if bbox:
        pad = 10
        bbox = (max(0, bbox[0] - pad), max(0, bbox[1] - pad),
                min(rgba.width, bbox[2] + pad), min(rgba.height, bbox[3] + pad))
        rgba = rgba.crop(bbox)
    scale = TARGET_HEIGHT / rgba.height
    rgba = rgba.resize((round(rgba.width * scale), TARGET_HEIGHT), Image.Resampling.LANCZOS)
    PNG.parent.mkdir(parents=True, exist_ok=True)
    rgba.save(PNG, optimize=True)
    raw = PNG.read_bytes()
    uri = "data:image/png;base64," + base64.b64encode(raw).decode("ascii")
    manifest = {
        "version": 1,
        "type": "merchant-npc",
        "title": "潮汐货栈 · 章鱼掌柜",
        "sourceFile": "merchant.jpg",
        "codec": "PNG RGBA",
        "width": rgba.width,
        "height": rgba.height,
        "uri": uri,
        "credit": "主人提供的章鱼掌柜立绘；白底去除后保留高分辨率透明 PNG。",
    }
    JS.write_text(
        "window.TIDE_ART_MERCHANT=" + json.dumps(manifest, ensure_ascii=False, separators=(",", ":")) + ";\n",
        encoding="utf-8",
    )
    print("merchant", rgba.size, len(raw), "bytes", hashlib.sha256(raw).hexdigest().upper())


if __name__ == "__main__":
    main()
