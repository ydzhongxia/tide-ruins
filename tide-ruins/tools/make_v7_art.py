"""v7 美术资源：珠光铳、珊瑚刃、弧形斩击、刃鲨分段。

主人给的原图都是白底。这里只去除与画幅或底部连通的浅色背景，保留角色内部
的白色高光，然后裁切透明画幅并内嵌为离线 JS，避免游戏运行时发网络请求。
刃鲨保留头/胸/尾三张独立透明切片，由游戏在 Canvas 里重叠拼接，隐藏切面。
"""
import base64
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "assets" / "source"
OUT = ROOT / "assets" / "v7-art.js"

SOURCES = {
    "pearlgun": "v7-pearlgun.jpg",
    "coralblade": "v7-coralblade.webp",
    "slash": "v7-slash.jpg",
    "shark": "v7-shark.jpg",
}


def cutout(im, bg_threshold=215, chroma=24):
    im = im.convert("RGB")
    arr = np.asarray(im).astype(np.int16)
    mn, mx = arr.min(axis=2), arr.max(axis=2)
    # 近白、低色差的摄影棚底；深色描边会挡住，不会渗入角色。
    cand = (mn >= bg_threshold) & ((mx - mn) <= chroma)
    labels, count = ndimage.label(cand)
    edge = set(np.unique(np.concatenate([
        labels[0, :], labels[-1, :], labels[:, 0], labels[:, -1],
    ])).tolist())
    edge.discard(0)
    bg = np.isin(labels, list(edge))
    alpha = np.where(bg, 0, 255).astype(np.uint8)
    alpha = Image.fromarray(alpha, "L").filter(ImageFilter.GaussianBlur(0.55))
    rgba = Image.merge("RGBA", (*im.split(), alpha))
    box = rgba.getchannel("A").point(lambda a: 255 if a > 24 else 0).getbbox()
    if box:
        rgba = rgba.crop(box)
    return rgba


def b64_png(im):
    from io import BytesIO
    buf = BytesIO()
    im.save(buf, "PNG", optimize=True)
    raw = buf.getvalue()
    return "data:image/png;base64," + base64.b64encode(raw).decode("ascii"), raw


def trim(im, height):
    if im.height <= height:
        return im
    w = max(1, round(im.width * height / im.height))
    return im.resize((w, height), Image.LANCZOS)


def shark_parts(im):
    """按最大的三个前景连通域分出头部、胸段、尾段。"""
    rgba = cutout(im, 225, 20)
    a = np.asarray(rgba.getchannel("A"))
    labels, count = ndimage.label(a > 128)
    comps = []
    for idx in range(1, count + 1):
        ys, xs = np.where(labels == idx)
        if len(xs) < 5000:
            continue
        comps.append((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1, len(xs)))
    comps.sort(key=lambda c: c[0])
    comps = comps[-3:] if len(comps) > 3 else comps
    parts = []
    for x0, y0, x1, y1, _area in comps:
        part = rgba.crop((max(0, x0 - 3), max(0, y0 - 3), min(rgba.width, x1 + 3), min(rgba.height, y1 + 3)))
        parts.append(part)
    if len(parts) != 3:
        raise RuntimeError(f"expected 3 shark pieces, got {len(parts)}")
    return parts  # head, chest, tail


def main():
    assets = {}
    for key, fn in SOURCES.items():
        path = SRC / fn
        if not path.exists():
            raise FileNotFoundError(path)
        im = Image.open(path)
        # 主人给的珊瑚刃原图是带透明通道的 WebP：透明背景的 RGB 可能是黑，直接转 RGB
        # 会变成一整块黑底。先把它压到白底上，后续抠白流程与其他原图完全一致。
        if im.mode in ("RGBA", "LA") or ("transparency" in im.info):
            flat = Image.new("RGB", im.size, (255, 255, 255))
            rgba_src = im.convert("RGBA")
            flat.paste(rgba_src, mask=rgba_src.getchannel("A"))
            im = flat
        if key == "shark":
            parts = shark_parts(im)
            entry = {}
            for name, part in zip(("head", "chest", "tail"), parts):
                resized = trim(part, 520)
                uri, raw = b64_png(resized)
                entry[name] = {"uri": uri, "w": resized.width, "h": resized.height,
                               "sha256": hashlib.sha256(raw).hexdigest()}
            assets[key] = entry
        else:
            rgba = cutout(im, 215, 24)
            height = 520 if key != "slash" else 420
            rgba = trim(rgba, height)
            uri, raw = b64_png(rgba)
            assets[key] = {"uri": uri, "w": rgba.width, "h": rgba.height,
                           "sha256": hashlib.sha256(raw).hexdigest()}
    manifest = {"type": "v7-art", "version": 1, "assets": assets}
    OUT.write_text("window.TIDE_ART_V7=" + json.dumps(manifest, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
    print("v7 art manifest", OUT.stat().st_size, "bytes")
    for k, v in assets.items():
        if k == "shark":
            print("shark", [(n, p["w"], p["h"]) for n, p in v.items()])
        else:
            print(k, v["w"], v["h"], v["sha256"][:12])


if __name__ == "__main__":
    main()
