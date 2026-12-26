"""潮汐遗迹 · 牡蛎卫兵美术管线

输入：assets/source/oyster.jpg（主人提供的例图）
输出：
  assets/gen/oyster-base.png      —— 去掉原图奶白长臂后的像素底图（RGBA）
  assets/gen/oyster-ribbon.png    —— 由原图长臂重采样、拉直、像素化后的多段切片图集
  assets/gen/oyster-preview.png   —— 4 倍放大的静态合成预览
  assets/oyster-art.js            —— 游戏离线加载的 data URI + 骨架参数

游戏运行时按 angles / widths 将小切片接回原姿势；甩鞭时逐节旋转、沿长度伸展。
所有坐标都在 768×1024 的分析图（study）中，局部坐标再按缩放换算到逻辑像素。
"""
from __future__ import annotations

import base64
import io
import json
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
GEN = ROOT / "assets" / "gen"
SOURCE = ROOT / "assets" / "source" / "oyster.jpg"
STUDY_SIZE = (768, 1024)
LOGICAL_WIDTH = 72
DISPLAY_SCALE = 2
BONES = 8

# 奶白长臂在 study 图中的实测轮廓（y, 左边界x, 右边界x）。从右下圆根到左上尖梢。
SPANS = [
    (388, 97, 104), (390, 98, 108), (396, 98, 114), (400, 98, 114), (408, 99, 110),
    (416, 100, 116), (424, 101, 123), (432, 102, 129), (440, 104, 136), (448, 106, 147),
    (452, 107, 147), (456, 108, 151), (460, 109, 155), (464, 110, 159), (468, 111, 162),
    (472, 113, 166), (476, 114, 170), (480, 115, 174), (484, 117, 178), (488, 119, 181),
    (492, 121, 185), (496, 123, 188), (500, 125, 192), (504, 127, 195), (508, 129, 198),
    (512, 132, 201), (516, 135, 204), (520, 138, 207), (524, 141, 211), (528, 144, 214),
    (532, 148, 217), (536, 152, 220), (540, 156, 224), (544, 161, 227), (548, 166, 231),
    (552, 171, 234), (556, 176, 238), (560, 182, 243), (564, 188, 248), (568, 195, 259),
    (572, 203, 263), (576, 213, 264), (580, 223, 265), (584, 234, 264), (588, 245, 262),
    (590, 249, 260),
]


def flood_bg(rgb: np.ndarray) -> np.ndarray:
    """从四条边泛洪比色背景，返回布尔背景蒙版；不碰被深色描边包围的高光。"""
    h, w, _ = rgb.shape
    a = rgb.astype(np.int16)
    mx = a.max(axis=2); mn = a.min(axis=2)
    lum = a @ np.array([0.299, 0.587, 0.114])
    candidate = (lum > 188) & ((mx - mn) < 65) & (mn > 165)
    seen = np.zeros((h, w), dtype=bool)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if candidate[y, x] and not seen[y, x]:
                seen[y, x] = True; q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if candidate[y, x] and not seen[y, x]:
                seen[y, x] = True; q.append((x, y))
    while q:
        x, y = q.popleft()
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < w and 0 <= ny < h and candidate[ny, nx] and not seen[ny, nx]:
                seen[ny, nx] = True; q.append((nx, ny))
    return seen


def arm_polygon_mask(size: tuple[int, int]) -> Image.Image:
    """按实测轮廓画臂内域，再外扩纳入抗锯齿边与深酒红描边。"""
    w, h = size
    scale = 3
    m = Image.new("L", (w * scale, h * scale), 0)
    d = ImageDraw.Draw(m)
    rows = []
    for y in range(SPANS[0][0], SPANS[-1][0] + 1):
        lo = max(r for r in SPANS if r[0] <= y)
        hi = min(r for r in SPANS if r[0] >= y)
        t = 0 if hi[0] == lo[0] else (y - lo[0]) / (hi[0] - lo[0])
        rows.append((y, round(lo[1] + (hi[1] - lo[1]) * t), round(lo[2] + (hi[2] - lo[2]) * t)))
    poly = [(x, y) for y, x, _ in rows] + [(x + 1, y + 1) for y, _, x in reversed(rows)]
    d.polygon([(x * scale, y * scale) for x, y in poly], fill=255)
    m = m.resize((w, h), Image.Resampling.LANCZOS)
    # 1.5 px 以内保持实心，之后迅速衰减；外扩约 4px 包括描边。
    m = m.filter(ImageFilter.MaxFilter(9))
    return m


def premul_drop(arr: np.ndarray, size: tuple[int, int]) -> tuple[np.ndarray, np.ndarray]:
    """预乘 alpha 后降采样，避免透明边缘混入黑边。返回 (premult RGB uint8, alpha float)。"""
    a = arr[:, :, 3:4].astype(np.float32) / 255.0
    pm = np.concatenate([arr[:, :, :3].astype(np.float32) * a, arr[:, :, 3:4].astype(np.float32)], axis=2)
    chans = []
    for c in range(4):
        im = Image.fromarray(np.clip(pm[:, :, c], 0, 255).astype(np.uint8), "L")
        # 对于预乘色，缩放时允许小数值；这里用浮点 resize 更准确
        imf = Image.fromarray(pm[:, :, c].astype(np.float32), "F").resize(size, Image.Resampling.LANCZOS)
        chans.append(np.asarray(imf, dtype=np.float32))
    out = np.stack(chans, axis=2)
    alpha = np.clip(out[:, :, 3], 0, 255)
    rgb = np.where(alpha[:, :, None] > .01, out[:, :, :3] / np.maximum(alpha[:, :, None] / 255.0, .001), 0)
    return np.clip(rgb, 0, 255), alpha


def quantize_pixel_art(rgb: np.ndarray, alpha: np.ndarray, colors: int, cutoff: float = 115) -> Image.Image:
    """统一色板 + 透明阈值，保持硬朗像素边。"""
    im = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8), "RGB")
    q = im.quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert("RGB")
    out = np.dstack([np.asarray(q), np.where(alpha >= cutoff, 255, 0).astype(np.uint8)])
    return Image.fromarray(out, "RGBA")


def build_spans() -> tuple[np.ndarray, np.ndarray]:
    ys = np.arange(388, 591, dtype=np.float32)
    centers = np.empty(len(ys), dtype=np.float32)
    for i, y in enumerate(ys):
        lo = max(r for r in SPANS if r[0] <= y)
        hi = min(r for r in SPANS if r[0] >= y)
        t = 0 if hi[0] == lo[0] else (y - lo[0]) / (hi[0] - lo[0])
        l = lo[1] + (hi[1] - lo[1]) * t
        rr = lo[2] + (hi[2] - lo[2]) * t
        centers[i] = (l + rr) / 2
    # 平滑去毛刺，同时保留弯弧。
    k = np.array([1, 2, 3, 4, 3, 2, 1], dtype=np.float32); k /= k.sum()
    pad = np.pad(centers, (3, 3), mode="edge")
    smooth = np.convolve(pad, k, mode="valid")
    # 从尖到根，中线 x 只应一路向右展开；消除尖端实测宽度误差造成的微小回勾。
    smooth = np.maximum.accumulate(smooth)
    return ys, smooth


def sample_bilinear(arr: np.ndarray, x: np.ndarray, y: np.ndarray) -> np.ndarray:
    h, w = arr.shape[:2]
    x = np.clip(x, 0, w - 1.001); y = np.clip(y, 0, h - 1.001)
    x0 = np.floor(x).astype(int); y0 = np.floor(y).astype(int)
    fx = (x - x0).astype(np.float32); fy = (y - y0).astype(np.float32)
    if arr.ndim == 3:
        fx = fx[..., None]; fy = fy[..., None]
    return ((arr[y0, x0] * (1 - fx) + arr[y0, x0 + 1] * fx) * (1 - fy)
            + (arr[y0 + 1, x0] * (1 - fx) + arr[y0 + 1, x0 + 1] * fx) * fy)


def main() -> None:
    GEN.mkdir(parents=True, exist_ok=True)
    src = Image.open(SOURCE).convert("RGB").resize(STUDY_SIZE, Image.Resampling.LANCZOS)
    rgb = np.asarray(src).astype(np.uint8)
    bg = flood_bg(rgb)
    alpha = np.where(bg, 0, 255).astype(np.uint8)
    # 删除边缘孤立噪点：主连通体
    seen = np.zeros(alpha.shape, dtype=bool); q = deque(); best = []
    for sy, sx in ((280, 380), (520, 300)):
        if alpha[sy, sx] == 0:
            continue
        if seen[sy, sx]:
            continue
        seen[sy, sx] = True; q.append((sx, sy)); comp = []
        while q:
            x, y = q.popleft(); comp.append((x, y))
            for nx, ny in ((x-1,y),(x+1,y),(x,y-1),(x,y+1)):
                if 0 <= nx < imgw(rgb) and 0 <= ny < imgh(rgb) and alpha[ny, nx] and not seen[ny, nx]:
                    seen[ny, nx] = True; q.append((nx, ny))
        if len(comp) > len(best):
            best = comp
    clean = np.zeros_like(alpha)
    xs, ys = zip(*best); clean[list(ys), list(xs)] = 255
    alpha = clean
    subject = np.dstack([rgb, alpha])
    Image.fromarray(subject, "RGBA").save(GEN / "_oyster-subject.png")
    yy, xx = np.where(alpha > 0)
    x0, x1, y0, y1 = int(xx.min()), int(xx.max()), int(yy.min()), int(yy.max())
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    sw, sh = x1 - x0 + 1, y1 - y0 + 1
    scale = LOGICAL_WIDTH / sw
    out_w = LOGICAL_WIDTH
    out_h = round(sh * scale)
    print(f"subject bbox {x0,y0,x1,y1} => logical {out_w}x{out_h}, scale {scale:.5f}")

    # 手臂区域（供分离与修补）
    arm_l = np.asarray(arm_polygon_mask((768, 1024))) > 128
    arm_mask_img = Image.fromarray(np.where(arm_l, 255, 0).astype(np.uint8), "L")
    arm_outer = np.asarray(arm_mask_img.filter(ImageFilter.MaxFilter(5))) > 128
    arm_outer &= alpha > 0

    # ── 底图修补：沿每一行从擦除带两侧的真实邻色做线性过渡 ──
    # 臂在壳面上时两侧都是粉壳；伸入口腔后两侧自然过渡到暗色。比镜像更不容易带入右侧描边。
    base = rgb.copy()
    erase = arm_outer
    for y in range(388, 592):
        cols = np.where(erase[y])[0]
        if len(cols) == 0:
            continue
        left, right = int(cols.min()), int(cols.max())
        # 取离边缘 2–3px 的稳定颜色，避开半透明描边；若那里仍是擦除区则向外寻找。
        ll = left - 2
        while ll > 0 and (erase[y, ll] or alpha[y, ll] == 0):
            ll -= 1
        rr = right + 2
        while rr < 767 and (erase[y, rr] or alpha[y, rr] == 0):
            rr += 1
        c_l = rgb[y, max(0, ll - 1):ll + 1].astype(np.float32).mean(axis=0)
        c_r = rgb[y, rr:min(767, rr + 2)].astype(np.float32).mean(axis=0)
        span = max(1, rr - ll)
        for x in cols:
            t = np.clip((x - ll) / span, 0.0, 1.0)
            # smoothstep 让过渡在中段柔和、边缘贴合原肤色
            ts = t * t * (3 - 2 * t)
            base[y, x] = np.clip(c_l * (1 - ts) + c_r * ts, 0, 255).astype(np.uint8)
    Image.fromarray(np.dstack([base, alpha]), "RGBA").save(GEN / "_oyster-base-hires.png")
    # 预览：放在深色底上检查抠底/补洞
    preview_bg = Image.new("RGBA", (768, 1024), (7, 22, 38, 255))
    preview_bg.alpha_composite(Image.fromarray(np.dstack([base, alpha]), "RGBA"))
    preview_bg.resize((576, 768), Image.Resampling.LANCZOS).convert("RGB").save(GEN / "_oyster-base-on-dark.jpg", quality=91)

    # 底图色板 / 像素化
    crop_base = Image.fromarray(np.dstack([base, alpha]), "RGBA").crop((x0, y0, x1 + 1, y1 + 1))
    # 先将 RGB 增强（色彩更集中，保留奶白高光）
    base_rgb_img = Image.fromarray(base, "RGB")
    base_rgb_img = ImageEnhance.Color(base_rgb_img).enhance(1.12)
    base_rgb_img = ImageEnhance.Contrast(base_rgb_img).enhance(1.05)
    aug = np.array(base_rgb_img)
    small_rgb, small_a = premul_drop(np.dstack([aug, alpha]), (out_w, out_h))
    base_pix = quantize_pixel_art(small_rgb, small_a, colors=40, cutoff=112)
    base_pix.save(GEN / "oyster-base.png")
    base_pix.resize((out_w * 4, out_h * 4), Image.Resampling.NEAREST).save(GEN / "_oyster-base-pixel4.png")

    # ── 高分辨率手臂 RGBA（实心 mask + 轮廓） ──
    arm_alpha = arm_outer.astype(np.uint8) * 255
    arm_rgba = np.dstack([rgb, arm_alpha])
    Image.fromarray(arm_rgba, "RGBA").save(GEN / "_oyster-arm-extracted.png")

    # ── 曲线中心线：study y 从589→388，等弧长密集采样 ──
    ys_s, cs = build_spans()
    pts = np.stack([cs[::-1], ys_s[::-1]], axis=1).astype(np.float32)  # root(bottom) → tip(top)
    seg = np.sqrt(((pts[1:] - pts[:-1]) ** 2).sum(axis=1))
    total = float(seg.sum())
    s_cum = np.concatenate([[0], np.cumsum(seg)])
    # 每 0.5 study px 取一个中心点
    samples_s = np.arange(0, total, .5, dtype=np.float32)
    px = np.interp(samples_s, s_cum, pts[:, 0]); py = np.interp(samples_s, s_cum, pts[:, 1])
    # 切线和法线
    tx = np.gradient(px); ty = np.gradient(py); tl = np.hypot(tx, ty); tx /= tl; ty /= tl
    nx, ny = -ty, tx
    maskf = arm_alpha.astype(np.float32) / 255.0
    neg = np.zeros(len(samples_s), dtype=np.float32); pos = np.zeros(len(samples_s), dtype=np.float32)
    steps = np.arange(.5, 50, .5, dtype=np.float32)
    for i, (x, y, ax, ay) in enumerate(zip(px, py, nx, ny)):
        for direction in (-1, 1):
            ext = 0.0
            for st in steps:
                sx = x + ax * direction * st; sy = y + ay * direction * st
                if sx < 0 or sx >= 767 or sy < 0 or sy >= 1023:
                    break
                if sample_bilinear(maskf, np.array([sx]), np.array([sy]))[0] > .35:
                    ext = float(st)
                elif st - ext > 3.0:
                    break
            if direction < 0:
                neg[i] = ext
            else:
                pos[i] = ext
    max_half = float(max(neg.max(), pos.max()))
    half_log = int(np.ceil(max_half * scale)) + 0
    rib_h = half_log * 2 + 1
    # 逻辑宽度：把弧长按比例换算，并至少每节1px。
    rib_w_f = total * scale
    # 切片宽按弧长比例分给每节，整数且合计 = round(rib_w_f)
    rib_w = int(round(rib_w_f))
    raw = np.zeros((rib_h, rib_w, 4), dtype=np.float32)
    pm_arm = np.dstack([rgb.astype(np.float32) * maskf[:, :, None], maskf * 255.0])
    for j in range(rib_h):
        for u in range(rib_w):
            # 像素中心 → 逻辑坐标（浮点）
            sl = (u + .5) / scale
            vl = (j - half_log) / scale
            idx = int(np.clip(round(sl / .5), 0, len(samples_s) - 1))
            hx = px[idx] + nx[idx] * vl; hy = py[idx] + ny[idx] * vl
            # 预乘色采样
            sample = np.array([
                sample_bilinear(pm_arm[:, :, k].astype(np.float32), np.array([hx]), np.array([hy]))[0]
                for k in range(4)
            ])
            aa = max(0.0, min(255.0, sample[3]))
            if aa > 1:
                raw[j, u, :3] = sample[:3] / (aa / 255.0)
            raw[j, u, 3] = aa
    # 增强：手臂更白润，阴影偏淡紫粉；量化前提高对比和饱和。
    rib_img = Image.fromarray(np.clip(raw[:, :, :3], 0, 255).astype(np.uint8), "RGB")
    rib_img = ImageEnhance.Color(rib_img).enhance(1.22)
    rib_img = ImageEnhance.Contrast(rib_img).enhance(1.08)
    rib_img = ImageEnhance.Brightness(rib_img).enhance(1.02)
    rr_rgb = np.array(rib_img)
    # 清理透明区的杂色：sample alpha低时设透明。
    ra = raw[:, :, 3]
    rr_rgba = quantize_pixel_art(rr_rgb, ra, colors=14, cutoff=96)
    ribbon = np.array(rr_rgba)
    # 给每一非透明像素加极细轮廓？原图描边已在 mask 内；只在透明/实心交界的实心像素外侧补1px深酒红描边会改变粗细，保持现状。
    Image.fromarray(ribbon, "RGBA").save(GEN / "oyster-ribbon.png")
    Image.fromarray(ribbon, "RGBA").resize((rib_w * 8, rib_h * 8), Image.Resampling.NEAREST).save(GEN / "_ribbon8.png")

    # 每节切片的整数宽度（按弧长均分，余数均匀分布）
    base_w = rib_w // BONES; extra = rib_w % BONES
    widths = [base_w + (1 if i >= BONES - extra else 0) for i in range(BONES)]
    # 根据每节切片中点前后 2.5 study px 的割线方向为静止角（比逐像素差分稳定）。
    atlas = []; xcur = 0; angles = []; length_classes = []
    for i, wi in enumerate(widths):
        slab = ribbon[:, xcur:xcur + wi, :].copy()
        atlas.append(slab)
        # 切片中点弧长 → 切线角
        sl_mid = (xcur + wi / 2.0) / scale
        idx = int(np.clip(round(sl_mid / .5), 1, len(samples_s) - 2))
        def at(s):
            return float(np.interp(s / .5, np.arange(len(samples_s)), px)), float(np.interp(s / .5, np.arange(len(samples_s)), py))
        a0 = at(max(0.0, sl_mid - 3.0)); a1 = at(min(total, sl_mid + 3.0))
        ang = float(np.arctan2(a1[1] - a0[1], a1[0] - a0[0]))
        angles.append(round(ang, 5))
        xcur += wi
    atlas = np.concatenate(atlas, axis=1)
    Image.fromarray(atlas, "RGBA").save(GEN / "oyster-ribbon-atlas.png")
    # 底图中心、根 pivot 的逻辑相对坐标
    root_x, root_y = px[0], py[0]
    pivot = [round(float((root_x - cx) * scale), 3), round(float((root_y - cy) * scale), 3)]
    # FK 每节静止长度：直接用纹理切片宽/scale 算弧长一致；用切线方向累积。
    lens = [round(wi / scale, 5) for wi in widths]  # study px
    # pivot 是根端底部像素中心；ribbon 第0列对应 s=0。
    print(f"ribbon {rib_w}x{rib_h}, widths {widths}, angles {angles}, pivot {pivot}")
    # 合成逻辑像素预览（2x→4x）显示静止拼回效果
    comp = Image.new("RGBA", (out_w, out_h), (0, 0, 0, 0))
    comp.alpha_composite(base_pix, (0, 0))
    # 按FK把切片拼回：与运行时相同公式（根 pivot = 底图局部中心为原点）
    jx, jy = pivot[0], pivot[1]
    ox = out_w / 2.0; oy = out_h / 2.0
    for i, wi in enumerate(widths):
        th = angles[i]
        # 切片像素按最近邻贴到预览的4x...
        x0i = int(round(ox + jx)); y0i = int(round(oy + jy - half_log))
        # 临时：旋转 RGBA 切片并 alpha 合成。上采样由外层做。
        tmp = Image.new("RGBA", (out_w * 4, out_h * 4), (0, 0, 0, 0))
        # 逻辑→4x
        piece = Image.fromarray(ribbon[:, sum(widths[:i]):sum(widths[:i+1]), :], "RGBA")
        # 以 4x 预放大再旋转，保持像素风
        piece = piece.resize((wi * 4, rib_h * 4), Image.Resampling.NEAREST)
        # 旋转中心：切片左上像素取在 (-0, -half_log) 逻辑坐标并随角度旋转
        # 用逆变换把源像素放到 canvas：直接以 anchor 为中心旋转。
        # canvas 坐标中，目的起始为 (ox+jx)*4, (oy+jy)*4 为整条曲线；切片上边中心相对起点。
        # 简化：在独立小图上以根端上中点? 直接用 Image.rotate 的 expand + 平移。
        rad = th; cosv, sinv = np.cos(rad), np.sin(rad)
        # 旋转后的四角相对 pivot: 左上局部(-?); 我们用单列：左上锚点位于起点，y=-half_log..half_log
        corners = []
        for lx, ly in ((0, 0), (wi, 0), (0, rib_h), (wi, rib_h)):
            corners.append((lx - 0.0, ly - half_log))
        # rotate piece about its center; piece center local = (wi/2, 0)
        pr = piece.rotate(-np.degrees(rad), resample=Image.Resampling.NEAREST, expand=True)
        # rotated size may differ by ceil; paste center at transformed local center
        ccx = ox * 4 + (jx + (wi / 2.0) * cosv) * 4
        ccy = oy * 4 + (jy + (wi / 2.0) * sinv) * 4
        tmp.alpha_composite(pr, (int(round(ccx - pr.width / 2)), int(round(ccy - pr.height / 2))))
        comp.alpha_composite(tmp.resize((out_w, out_h), Image.Resampling.LANCZOS))
        jx += wi * cosv; jy += wi * sinv
    # 4x 放大预览铺在深色底上
    preview = Image.new("RGBA", (out_w * 4, out_h * 4), (6, 20, 34, 255))
    preview.alpha_composite(comp.resize((out_w * 4, out_h * 4), Image.Resampling.NEAREST))
    preview.convert("RGB").save(GEN / "oyster-preview.png")
    # 联系表：底图/原臂/拉直切片
    # ── 写离线资源 ──
    def data_uri(im: Image.Image) -> str:
        buf = io.BytesIO(); im.save(buf, format="PNG", optimize=True)
        return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode("ascii")
    manifest = {
        "version": 1, "type": "oyster", "display": {"width": out_w * DISPLAY_SCALE, "height": out_h * DISPLAY_SCALE, "scale": DISPLAY_SCALE},
        "base": data_uri(base_pix), "rig": data_uri(Image.fromarray(atlas, "RGBA")),
        "rigInfo": {"ribbonWidth": rib_w, "ribbonHeight": rib_h, "half": half_log, "widths": widths, "angles": angles,
                     "pivot": pivot, "logicalWidth": out_w, "logicalHeight": out_h, "sourceCenter": [cx, cy], "studyScale": scale},
        "credit": "牡蛎卫兵造型来自主人提供的例图；离线像素化、底图修补、八节鞭臂切片由 tools/make_oyster_art.py 生成。",
    }
    text = "/* 自动生成：node 不参与运行；由 tools/make_oyster_art.py 产出。 */\nwindow.TIDE_ART_OYSTER = " + json.dumps(manifest, ensure_ascii=False, separators=(",", ":")) + ";\n"
    (ROOT / "assets" / "oyster-art.js").write_text(text, encoding="utf-8")
    print("manifest bytes", len(text.encode("utf-8")), "base", len(manifest["base"]), "rig", len(manifest["rig"]))


def imgw(a):
    return a.shape[1]


def imgh(a):
    return a.shape[0]


if __name__ == "__main__":
    main()
