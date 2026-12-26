"""潮汐遗迹 · 小鲸灵角色美术流水线（仅使用 Pillow + numpy，本地可复现）

输入：assets/source/portrait.jpg（主人给的图一·局外立绘）
      assets/source/chibi.jpg（主人给的图二·局内 Q 版）
输出：assets/gen/lumi-portrait.png      局外像素立绘（176×254 逻辑像素，RGBA）
      assets/gen/lumi-swim-sheet.png    局内横向 8 帧游泳精灵图（68×46/帧，RGBA）
      assets/gen/lumi-swim-preview.gif  放大的游泳动画预览
      assets/gen/portrait-preview.png   放大的立绘预览
      assets/character-art.js           内嵌 data URI，源项目与单文件版共用

步骤：从暗海底背景按颜色梯度泛洪得到初蒙版 → 扣掉发丝间残留的深蓝底色 →
降采样到逻辑像素网格 → 限制色板 → 给局内精灵加 1px 深海描边。
局内游泳帧在原图上对不同部位施加相位不同的柔和位移（尾鳍摆幅大、发梢次之、
头与身体稳定），再像素化，因此是真正的逐帧动画，不是整张图左右晃。
"""
from collections import deque
from pathlib import Path
import base64
import io
import json
import math
import numpy as np
from PIL import Image, ImageEnhance, ImageFilter

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
SRC = ROOT / "assets" / "source"
GEN = ROOT / "assets" / "gen"
GEN.mkdir(parents=True, exist_ok=True)


def flood_background(rgb, diff_limit=9, lum_limit=215):
    """从四边向内泛洪；背景是平滑的深蓝渐变，遇到角色轮廓即停。"""
    a = rgb.astype(np.int16)
    h, w = a.shape[:2]
    seen = np.zeros((h, w), bool)
    q = deque()

    def push(y, x):
        if seen[y, x]:
            return
        seen[y, x] = True
        q.append((y, x))

    for x in range(w):
        push(0, x); push(h - 1, x)
    for y in range(h):
        push(y, 0); push(y, w - 1)
    while q:
        y, x = q.popleft()
        c = a[y, x]
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            ny, nx = y + dy, x + dx
            if ny < 0 or ny >= h or nx < 0 or nx >= w or seen[ny, nx]:
                continue
            d = a[ny, nx]
            if int(np.abs(d - c).sum()) <= diff_limit and (int(d[0]) + int(d[1]) + int(d[2])) // 3 < lum_limit:
                seen[ny, nx] = True
                q.append((ny, nx))
    return seen


def keep_big_components(mask, min_size):
    h, w = mask.shape
    seen = np.zeros((h, w), bool)
    out = np.zeros((h, w), bool)
    for sy, sx in zip(*np.where(mask)):
        if seen[sy, sx]:
            continue
        comp = []
        q = deque([(int(sy), int(sx))])
        seen[sy, sx] = True
        while q:
            y, x = q.popleft()
            comp.append((y, x))
            for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
                ny, nx = y + dy, x + dx
                if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not seen[ny, nx]:
                    seen[ny, nx] = True
                    q.append((ny, nx))
        if len(comp) > min_size:
            for y, x in comp:
                out[y, x] = True
    return out


def cut_out(rgb, face, min_size):
    """深蓝背景去除。face=(cx,cy,rx,ry) 保护眼睛/脸部不被蓝底键误伤。"""
    h, w = rgb.shape[:2]
    rgb16 = rgb.astype(np.int16)
    bg = flood_background(rgb16)
    r, g, b = rgb16[:, :, 0].astype(np.float32), rgb16[:, :, 1].astype(np.float32), rgb16[:, :, 2].astype(np.float32)
    lum = .299 * r + .587 * g + .114 * b
    yy, xx = np.mgrid[0:h, 0:w]
    cx, cy, rx, ry = face
    protect = ((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2 < 1
    # 发丝间被围住的深蓝底色：比轮廓更蓝、更暗。
    residue = (b - r >= 9) & (g - r >= 0) & (lum < 166) & ~protect
    fg = ~(bg | residue)
    return keep_big_components(fg, min_size)


def enhance_rgb(rgb, saturation=1.2, contrast=1.08, brightness=1.0):
    im = rgb.convert("RGB")
    if saturation != 1:
        im = ImageEnhance.Color(im).enhance(saturation)
    if contrast != 1:
        im = ImageEnhance.Contrast(im).enhance(contrast)
    if brightness != 1:
        im = ImageEnhance.Brightness(im).enhance(brightness)
    return im


def make_portrait():
    raw = Image.open(SRC / "portrait.jpg").convert("RGB").resize((639, 853), Image.LANCZOS)
    rgb = np.array(raw)
    fg = cut_out(rgb, face=(320, 220, 75, 85), min_size=45)
    rgba = Image.fromarray(np.dstack([rgb, fg.astype("uint8") * 255]).astype("uint8"), "RGBA")
    bbox = rgba.getchannel("A").getbbox()
    crop = rgba.crop((bbox[0] - 2, bbox[1] - 2, bbox[2] + 2, bbox[3] + 2))
    W, H = 176, 254
    small = np.array(crop.resize((W, H), Image.LANCZOS))
    enhanced = enhance_rgb(Image.fromarray(small[:, :, :3]), saturation=1.22, contrast=1.07, brightness=1.02)
    # 32 色足够留下发丝的冰蓝层次、白色褶裙与尾鳍虹彩，又保有像素画色块感。
    quant = enhanced.quantize(colors=32, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert("RGB")
    out = np.dstack([np.array(quant), np.where(small[:, :, 3] >= 125, 255, 0).astype("uint8")])
    pix = Image.fromarray(out.astype("uint8"), "RGBA")
    pix.save(GEN / "lumi-portrait.png", optimize=True)
    # 放大预览：4x 最近邻铺在深海色上。
    scale = 4
    bg = Image.new("RGBA", ((W + 16) * scale, (H + 16) * scale), (4, 18, 32, 255))
    bg.alpha_composite(pix.resize((W * scale, H * scale), Image.NEAREST), (8 * scale, 8 * scale))
    bg.convert("RGB").save(GEN / "portrait-preview.png", optimize=True)
    return pix


def bilinear(premult, xs, ys):
    """premult: HxWx4 float32 (RGB 已乘 alpha)；xs/ys: 目标像素在源图的坐标。"""
    h, w = premult.shape[:2]
    xs = np.clip(xs, 0, w - 1.001); ys = np.clip(ys, 0, h - 1.001)
    x0 = np.floor(xs).astype(np.int32); y0 = np.floor(ys).astype(np.int32)
    fx = (xs - x0)[..., None]; fy = (ys - y0)[..., None]
    a00 = premult[y0, x0]; a10 = premult[y0, x0 + 1]; a01 = premult[y0 + 1, x0]; a11 = premult[y0 + 1, x0 + 1]
    return (a00 * (1 - fx) + a10 * fx) * (1 - fy) + (a01 * (1 - fx) + a11 * fx) * fy


def warp_frame(premult, pad, phase):
    """尾鳍主导的行波位移；保持头部稳定，布料与发梢带走一点余波。"""
    x0, y0, x1, y1 = pad
    yy, xx = np.mgrid[y0:y1, x0:x1].astype(np.float32)
    # 尾与裙摆位于左侧（旋转后鲸首朝右）；越靠左摆幅越大。
    tail = np.clip((430 - xx) / 340, 0, 1) ** 1.35
    hair = np.clip((xx - 660) / 140, 0, 1)
    wave = np.sin(phase - (xx - 60) * .015)
    dy = 22 * tail * wave + 5 * tail * np.cos(2 * phase - xx * .024) + 7 * hair * np.sin(phase + (xx - 660) * .03)
    dx = 3.5 * tail * np.cos(phase - (xx - 60) * .015)
    return bilinear(premult, xx - dx, yy - dy)


def darken_outline(alpha):
    """细小像素精灵加 1px 外描边，白裙白尾在深海底也轮廓清楚。"""
    m = Image.fromarray((alpha * 255).astype("uint8"), "L")
    dil = np.array(m.filter(ImageFilter.MaxFilter(3))) > 0
    return dil & ~(alpha > 0)


def make_sheet():
    # 与局内朝向一致的横姿：原图头顶朝上，顺时针转 90° 后头朝右、尾朝左。
    raw = Image.open(SRC / "chibi.jpg").convert("RGB").rotate(-90, expand=True).resize((853, 640), Image.LANCZOS)
    rgb = np.array(raw)
    fg = cut_out(rgb, face=(615, 300, 95, 110), min_size=60)
    a8 = fg.astype(np.float32) * 255
    premult = np.dstack([rgb.astype(np.float32) * fg[..., None], a8]).astype(np.float32)
    bbox = Image.fromarray((fg * 255).astype("uint8"), "L").getbbox()
    pad = 26
    x0, y0, x1, y1 = bbox[0] - pad, bbox[1] - pad, bbox[2] + pad, bbox[3] + pad
    W = 68
    H = round((y1 - y0) * W / (x1 - x0))  # 68×46
    N = 8
    base_rgb = None
    palette = None
    frames = []
    outline_color = np.array([9, 30, 48], dtype=np.uint8)
    for i in range(N):
        phase = i / N * math.tau
        warped = warp_frame(premult, (x0, y0, x1, y1), phase)
        rgb_p = Image.fromarray(np.clip(warped[:, :, :3], 0, 255).astype("uint8"), "RGB").resize((W, H), Image.LANCZOS)
        a_p = Image.fromarray(np.clip(warped[:, :, 3], 0, 255).astype("uint8"), "L").resize((W, H), Image.LANCZOS)
        # 从预乘 RGB 还原直通色，避免透明区颜色污染描边。
        af = np.maximum(1.0, np.array(a_p).astype(np.float32))
        straight = np.array(rgb_p).astype(np.float32) / (af[..., None] / 255.0)
        straight = np.clip(straight, 0, 255).astype("uint8")
        enhanced = enhance_rgb(Image.fromarray(straight, "RGB"), saturation=1.36, contrast=1.13, brightness=1.04)
        if palette is None:
            base_rgb = enhanced
            pal = enhanced.quantize(colors=24, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
            palette = pal
            q = pal.convert("RGB")
        else:
            q = enhanced.quantize(palette=palette, dither=Image.Dither.NONE).convert("RGB")
        alpha = np.array(a_p) >= 118
        arr = np.dstack([np.array(q), alpha.astype("uint8") * 255])
        ring = darken_outline(alpha)
        arr[ring, :3] = outline_color
        arr[ring, 3] = 255
        frames.append(Image.fromarray(arr.astype("uint8"), "RGBA"))
    sheet = Image.new("RGBA", (W * N, H), (0, 0, 0, 0))
    for i, fr in enumerate(frames):
        sheet.paste(fr, (i * W, 0))
    sheet.save(GEN / "lumi-swim-sheet.png", optimize=True)
    # 8 帧联系表（大图，便于检查动作差异）。
    gap = 8
    contact = Image.new("RGBA", (W * 4 + gap * 5, H * 2 + gap * 3), (3, 15, 27, 255))
    for i, fr in enumerate(frames):
        col, row = i % 4, i // 4
        contact.alpha_composite(fr.resize((W * 2, H * 2), Image.NEAREST), (gap + col * (W * 2 + gap), gap + row * (H * 2 + gap)))
    contact.convert("RGB").resize((contact.width * 2, contact.height * 2), Image.NEAREST).save(GEN / "lumi-swim-frames.png", optimize=True)
    # 循环 GIF 预览：最近邻放大 5 倍，每帧 85ms。
    gif_frames = []
    for fr in frames:
        cell = Image.new("RGBA", (W + 10, H + 10), (4, 19, 32, 255))
        cell.alpha_composite(fr, (5, 5))
        gif_frames.append(cell.resize(((W + 10) * 5, (H + 10) * 5), Image.NEAREST).convert("RGB"))
    gif_frames[0].save(GEN / "lumi-swim-preview.gif", save_all=True, append_images=gif_frames[1:], duration=85, loop=0, optimize=False)
    return sheet, {"w": W, "h": H, "count": N}


def make_manifest(portrait, sheet, frame):
    def uri(img):
        buf = io.BytesIO(); img.save(buf, format="PNG", optimize=True)
        return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode("ascii")
    payload = {
        "version": 1,
        "portrait": uri(portrait),
        "sheet": uri(sheet),
        "frame": frame,
        "display": {"portraitWidth": 352, "portraitHeight": 508, "spriteScale": 2},
        "credit": "主人提供的两张角色图；像素化、透明底与逐帧游动动画由潮汐遗迹美术流水线制作。",
    }
    (ROOT / "assets" / "character-art.js").write_text(
        "/* 自动生成：python tools/make_character_art.py；请勿手改。 */\nwindow.TIDE_ART = "
        + json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8"
    )
    print("portrait", portrait.size, "sheet", sheet.size, "frame", frame)
    print("manifest bytes", (ROOT / "assets" / "character-art.js").stat().st_size)


if __name__ == "__main__":
    portrait = make_portrait()
    sheet, frame = make_sheet()
    make_manifest(portrait, sheet, frame)
