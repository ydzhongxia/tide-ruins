"""v8 美术资源：低像素掌柜/收藏商/黑市商，以及潮穴、号手、旗手、六种新敌怪的内嵌像素精灵。
素材来源：
- assets/source/v8-den.webp（潮穴）；v8-horner.jpg / v8-vice.jpg（主人 2026-12-29 重新拉宽间距的四姿态图）
- assets/merchant.png（章鱼掌柜原立绘，仅作降采样，不改其像素密度风格）
- 六种新敌怪由本脚本以“低分辨率画布 → 最近邻放大”手绘成像素图，保证和 Q 版小人/旧敌怪同一像素密度。
"""
import base64, hashlib, json, math
from io import BytesIO
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "assets" / "source"
OUT = ROOT / "assets" / "v8-art.js"


def b64_png(im):
    buf = BytesIO(); im.save(buf, "PNG", optimize=True); raw = buf.getvalue()
    return "data:image/png;base64," + base64.b64encode(raw).decode("ascii"), raw


def entry(im):
    uri, raw = b64_png(im)
    return {"uri": uri, "w": im.width, "h": im.height, "sha256": hashlib.sha256(raw).hexdigest()}


def cutout_white(im, keep=205, chroma=26, clear_holes=False, crop=True):
    """白底摄影棚素材抠透明：去除和四边连通的近白低色差区域，保留角色内部白色高光。

    clear_holes 只给旗手的新四姿态图用：旗面、旗杆与鳍/身体围出的封闭空隙仍是
    纯白摄影棚底色，并非角色的白色腹部/高光；按「大面积、纯中性白、低方差」清掉。
    """
    im = im.convert("RGB")
    a = np.asarray(im).astype(np.int16)
    mn, mx = a.min(axis=2), a.max(axis=2)
    cand = (mn >= keep) & ((mx - mn) <= chroma)
    labels, count = ndimage.label(cand)
    edge = set(np.unique(np.concatenate([labels[0,:], labels[-1,:], labels[:,0], labels[:,-1]])).tolist())
    edge.discard(0)
    bg = np.isin(labels, list(edge))
    alpha = np.where(bg, 0, 255).astype(np.uint8)
    if clear_holes:
        for idx, sl in enumerate(ndimage.find_objects(labels), 1):
            if idx in edge or sl is None:
                continue
            mask = labels[sl] == idx
            area = int(mask.sum())
            if area < 100:
                continue
            region = a[sl][mask]
            mean, std = region.mean(axis=0), region.std(axis=0)
            # 旗手的角色白腹带一点粉/蓝且方差更大；摄影棚纯白空隙为中性 252–255、近乎纯色。
            if min(mean) >= 251.8 and max(mean) - min(mean) <= 1.6 and max(std) <= 4.0:
                alpha[sl][mask] = 0
    alpha = Image.fromarray(alpha, "L").filter(ImageFilter.GaussianBlur(0.5))
    rgba = Image.merge("RGBA", (*im.split(), alpha))
    box = rgba.getchannel("A").point(lambda v: 255 if v > 24 else 0).getbbox()
    return rgba.crop(box) if crop and box else rgba


def cutout_native_alpha(im, target_w=86):
    """潮穴源图外层有椭圆 alpha，但椭圆里面仍是摄影棚白底。先把外透明区与
    和它连通的近白背景一并清掉，再用源 alpha 保留石头的软轮廓；降采样前把
    透明区的 RGB 换成最近实色，避免黑/白底混进边缘。"""
    rgba = im.convert("RGBA")
    arr = np.asarray(rgba).copy()
    alpha = arr[:, :, 3]
    rgb = arr[:, :, :3].astype(np.int16)
    mn, mx = rgb.min(axis=2), rgb.max(axis=2)
    matte = (alpha <= 20) | ((mn >= 222) & ((mx - mn) <= 26))
    labels, _ = ndimage.label(matte)
    border = set(np.unique(np.concatenate([labels[0, :], labels[-1, :], labels[:, 0], labels[:, -1]])).tolist())
    border.discard(0)
    alpha[np.isin(labels, list(border))] = 0
    arr[:, :, 3] = alpha
    solid = alpha > 20
    if solid.any() and not solid.all():
        idx = ndimage.distance_transform_edt(~solid, return_distances=False, return_indices=True)
        arr[:, :, :3] = arr[:, :, :3][idx[0], idx[1]]
    cleaned = Image.fromarray(arr, "RGBA")
    box = cleaned.getchannel("A").point(lambda v: 255 if v > 24 else 0).getbbox()
    if box:
        cleaned = cleaned.crop(box)
    return pixelize(cleaned, target_w)


def pixelize(rgba, target_w):
    w, h = rgba.size
    th = max(1, round(h * target_w / w))
    small = rgba.resize((target_w, th), Image.LANCZOS)
    arr = np.asarray(small).copy()
    alpha = arr[:, :, 3].astype(np.float32)
    # 去掉低 alpha 的抠图毛边，保留硬边像素轮廓
    alpha = np.where(alpha < 86, 0, np.minimum(255, (alpha - 86) * 1.7 + 120))
    arr[:, :, 3] = alpha.astype(np.uint8)
    return Image.fromarray(arr, "RGBA")


def split_sheet(path, n, prefix, target_w):
    im = Image.open(path)
    rgba = cutout_white(im, 220 if prefix == "v8horner" else 225, 24, clear_holes=(prefix == "v8vice"))
    w, h = rgba.size
    # 新素材已将四帧拉开，且不再带底部标注：直接保留完整高度。
    # 四个最大的前景连通域就是四个主姿态；号手的声波弧、旗手的风纹等小碎块
    # 按横向最近原则归到对应姿态，不再靠等分或裁底，避免切到角色或丢装饰。
    alpha = np.asarray(rgba.getchannel("A"))
    labels, count = ndimage.label(alpha > 40)
    comps = []
    for idx, sl in enumerate(ndimage.find_objects(labels), 1):
        if sl is None:
            continue
        ys, xs = sl
        area = int((labels[sl] == idx).sum())
        comps.append({"area": area, "x0": xs.start, "y0": ys.start, "x1": xs.stop, "y1": ys.stop})
    if len(comps) < n:
        raise ValueError(f"{path.name}: expected {n} poses, found only {len(comps)} components")
    mains = sorted(sorted(comps, key=lambda b: b["area"], reverse=True)[:n], key=lambda b: (b["x0"] + b["x1"]) / 2)
    groups = [[m["x0"], m["y0"], m["x1"], m["y1"]] for m in mains]
    centers = [(m["x0"] + m["x1"]) / 2 for m in mains]
    for c in comps:
        if c in mains or c["area"] < 4:
            continue
        cx = (c["x0"] + c["x1"]) / 2
        owner = min(range(n), key=lambda i: abs(cx - centers[i]))
        g = groups[owner]
        g[0] = min(g[0], c["x0"]); g[1] = min(g[1], c["y0"])
        g[2] = max(g[2], c["x1"]); g[3] = max(g[3], c["y1"])
    out = {}
    for i, (x0, y0, x1, y1) in enumerate(groups):
        pad = 1
        piece = rgba.crop((max(0, x0-pad), max(0, y0-pad), min(w, x1+pad), min(h, y1+pad)))
        # 先缩放成目标像素高度附近（按宽），保留统一尺度
        ratio = target_w(prefix, i) / piece.width
        tw = max(8, round(piece.width * ratio)); th = max(8, round(piece.height * ratio))
        px = pixelize(piece, tw)
        out[f"{prefix}_{i}"] = entry(px)
    return out


def new_canvas(w, h, scale):
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    return img, ImageDraw.Draw(img), scale


def upscale(img, scale):
    return img.resize((img.width * scale, img.height * scale), Image.NEAREST)


def outline(d, pts, fill, outline_col, w=1):
    d.polygon(pts, fill=fill)
    d.line(list(pts) + [pts[0]], fill=outline_col, width=w)


def draw_reefturtle():
    img, d, _ = new_canvas(58, 48, 4)
    oc = (16, 30, 42, 255); shell = (48, 96, 112, 255); shell2 = (58, 124, 134, 255); edge = (23, 50, 68, 255)
    skin = (158, 192, 166, 255); skin_d = (108, 150, 128, 255); belly = (219, 213, 168, 255); gold = (255, 211, 128, 255)
    # rear flipper + front flippers
    d.polygon([(8,30),(19,34),(14,41),(5,38)], fill=skin_d); d.line([(8,30),(19,34),(14,41),(5,38),(8,30)], fill=oc, width=2)
    d.polygon([(30,35),(39,37),(43,45),(36,46),(28,40)], fill=skin); d.line([(30,35),(39,37),(43,45),(36,46),(28,40),(30,35)], fill=oc, width=2)
    d.polygon([(46,37),(54,40),(50,45),(43,43)], fill=skin_d); d.line([(46,37),(54,40),(50,45),(43,43),(46,37)], fill=oc, width=2)
    # head + neck
    d.ellipse([37,16,55,30], fill=skin, outline=oc, width=2)
    d.ellipse([44,13,56,27], fill=skin_d, outline=oc, width=2)
    d.ellipse([50,19,54,23], fill=(10,22,33,255)); d.rectangle([52,19,53,21], fill=(170,247,255,255))
    d.arc([39,18,48,28], 300, 100, fill=oc, width=2)
    d.ellipse([42,27,51,31], fill=skin, outline=oc, width=1)  # jaw
    # shell dome (back) with honeycomb pattern
    d.pieslice([4,10,45,44], 180, 360, fill=shell, outline=oc, width=2)
    d.rectangle([4,26,45,38], fill=shell, outline=oc, width=2)
    d.ellipse([8,17,24,29], fill=shell2, outline=edge, width=2); d.ellipse([20,11,35,25], fill=shell2, outline=edge, width=2)
    d.ellipse([31,16,43,28], fill=shell2, outline=edge, width=2)
    d.ellipse([15,24,30,35], fill=shell2, outline=edge, width=2); d.ellipse([28,24,42,36], fill=shell2, outline=edge, width=2)
    d.ellipse([20,19,24,23], fill=gold); d.ellipse([33,21,36,24], fill=gold)
    # belly and rim
    d.rounded_rectangle([5,33,44,41], radius=4, fill=belly, outline=oc, width=2)
    d.line([(6,35),(43,35)], fill=(247,235,190,255), width=1)
    d.arc([7,31,44,42], 200, 345, fill=shell2, width=2)
    # bubbles
    d.ellipse([52,8,56,12], outline=(141,232,255,220), width=1); d.ellipse([46,5,49,8], fill=(141,232,255,200))
    return upscale(img, 4)


def draw_barnacle():
    img, d, _ = new_canvas(46, 46, 4)
    oc=(18,26,38,255); rock=(66,78,92,255); rock2=(88,102,116,255); dark=(26,35,48,255)
    shell=(188,208,196,255); shell2=(126,168,160,255); mouth=(16,28,40,255); glow=(255,175,120,255); gold=(255,214,130,255)
    # volcano-shaped barnacle on rock base
    d.rounded_rectangle([3,36,43,43], radius=4, fill=rock, outline=oc, width=2)
    d.rectangle([8,38,16,41], fill=rock2); d.rectangle([27,39,37,42], fill=rock2)
    d.polygon([(10,37),(15,16),(22,10),(30,16),(36,37)], fill=shell, outline=oc, width=2)
    d.polygon([(15,16),(22,10),(30,16),(29,19),(19,15),(13,21)], fill=shell2, outline=oc, width=1)
    for y in (24,29,33):
        d.arc([12,y-4,34,y+5], 200, 340, fill=shell2, width=2)
        d.arc([12,y-4,24,y+5], 20, 150, fill=(224,236,214,255), width=1)
    d.ellipse([16,11,29,22], fill=mouth, outline=oc, width=2)
    d.ellipse([19,13,26,19], fill=glow); d.ellipse([21,14,24,17], fill=(255,236,190,255))
    d.polygon([(11,35),(17,28),(22,37)], fill=shell2); d.polygon([(25,37),(31,27),(35,36)], fill=shell2)
    d.ellipse([22,32,27,37], fill=gold, outline=oc, width=1)
    d.line([(38,8),(41,13)], fill=(255,180,120,255), width=2); d.line([(41,8),(38,13)], fill=(255,180,120,255), width=2)
    d.ellipse([5,13,9,17], outline=(147,231,255,220), width=1); d.ellipse([7,5,11,9], outline=(147,231,255,180), width=1)
    return upscale(img,4)


def draw_thunderloach():
    img, d, _ = new_canvas(64, 38, 4)
    oc=(13,22,38,255); body=(44,94,132,255); body2=(74,158,188,255); belly=(224,212,142,255); fin=(26,64,100,255); spark=(255,236,128,255); spark2=(136,237,255,255)
    # sinuous eel body as stacked thick strokes, head at right
    pts=[(5,22),(12,17),(19,20),(25,12),(32,17),(38,10),(45,16),(51,15),(56,18)]
    d.line(pts, fill=oc, width=13, joint='curve')
    d.line(pts, fill=body, width=9, joint='curve')
    d.line([(p[0],p[1]+2) for p in pts], fill=body2, width=4, joint='curve')
    d.line([(p[0],p[1]+4) for p in pts], fill=belly, width=2, joint='curve')
    # tail fin
    d.polygon([(5,22),(1,15),(8,18)], fill=fin, outline=oc, width=2); d.polygon([(5,22),(0,28),(9,25)], fill=fin, outline=oc, width=2)
    # dorsal fin zigzag
    for x,y in [(20,14),(28,8),(36,7),(43,11)]:
        d.polygon([(x-3,y+4),(x,y-4),(x+4,y+3)], fill=fin, outline=oc, width=1)
    # head
    d.ellipse([48,8,62,25], fill=body, outline=oc, width=2)
    d.ellipse([52,16,60,23], fill=belly, outline=oc, width=1)
    d.ellipse([55,12,58,16], fill=(10,20,32,255)); d.rectangle([56,12,57,13], fill=(190,250,255,255))
    d.arc([52,18,60,24], 20, 140, fill=oc, width=1)
    d.arc([49,17,59,23], 15, 150, fill=oc, width=1)
    # lightning zigzag around body
    zz=[(17,3),(22,7),(19,11),(25,12)]; d.line(zz, fill=spark2, width=2)
    zz=[(33,24),(37,28),(34,32),(40,34)]; d.line(zz, fill=spark, width=2)
    d.rectangle([7,13,10,14], fill=spark2); d.rectangle([42,4,44,5], fill=spark)
    return upscale(img,4)


def draw_crownstar():
    img, d, _ = new_canvas(52, 52, 4)
    oc=(42,26,48,255); body=(200,104,132,255); body2=(238,148,160,255); tip=(255,208,150,255); eye=(20,24,40,255); glow=(160,237,255,255)
    cx,cy=26,27
    for i in range(5):
        ang=-math.pi/2 + i*2*math.pi/5
        p1=(cx+math.cos(ang-0.32)*8, cy+math.sin(ang-0.32)*8)
        p2=(cx+math.cos(ang)*22, cy+math.sin(ang)*22)
        p3=(cx+math.cos(ang+0.32)*8, cy+math.sin(ang+0.32)*8)
        d.polygon([p1,p2,p3], fill=body, outline=oc)
        d.line([p1,p2,p3], fill=oc, width=2)
        # arm ridge + tip spines
        mid=((p1[0]+p2[0])/2,(p1[1]+p2[1])/2)
        d.line([(cx,cy),mid], fill=body2, width=3)
        d.ellipse([p2[0]-2,p2[1]-2,p2[0]+2,p2[1]+2], fill=tip, outline=oc)
        # side spines
        for t in (0.55,0.78):
            bx=cx+(p2[0]-cx)*t; by=cy+(p2[1]-cy)*t
            d.line([(bx-2,by-2),(bx+2,by+2)], fill=tip, width=2)
    d.ellipse([cx-7,cy-7,cx+7,cy+7], fill=body2, outline=oc, width=2)
    d.rectangle([cx-4,cy-2,cx-2,cy], fill=eye); d.rectangle([cx+2,cy-2,cx+4,cy], fill=eye)
    d.arc([cx-4,cy+1,cx+4,cy+6], 20, 160, fill=oc, width=1)
    d.ellipse([cx-1,cy-1,cx+1,cy+1], fill=glow)
    for dx,dy in [(-19,-16),(17,-18),(21,15),(-21,13)]:
        d.ellipse([cx+dx-1,cy+dy-1,cx+dx+1,cy+dy+1], fill=glow)
    return upscale(img,4)


def draw_spinedray():
    img, d, _ = new_canvas(64, 40, 4)
    oc=(16,28,44,255); body=(84,112,152,255); body2=(118,160,190,255); wing=(58,84,124,255); belly=(212,220,204,255); gold=(255,220,132,255); tail=(40,56,86,255)
    # diamond manta wings
    d.polygon([(30,18),(8,5),(18,20),(6,29),(31,23)], fill=wing, outline=oc)
    d.polygon([(34,18),(56,5),(46,20),(58,29),(33,23)], fill=wing, outline=oc)
    d.line([(30,18),(8,5),(18,20),(6,29),(31,23),(30,18)], fill=oc, width=2)
    d.line([(34,18),(56,5),(46,20),(58,29),(33,23),(34,18)], fill=oc, width=2)
    # body
    d.ellipse([18,11,46,27], fill=body, outline=oc, width=2)
    d.ellipse([23,17,42,26], fill=belly, outline=oc, width=1)
    d.arc([22,11,36,22], 200, 340, fill=body2, width=2); d.arc([30,11,44,22], 200, 340, fill=body2, width=2)
    # eyes
    d.ellipse([24,11,28,15], fill=(10,20,32,255)); d.rectangle([25,11,26,12], fill=(190,250,255,255))
    d.ellipse([35,11,39,15], fill=(10,20,32,255)); d.rectangle([36,11,37,12], fill=(190,250,255,255))
    # tail whip + barb
    d.line([(31,24),(38,31),(47,34),(57,32)], fill=oc, width=6, joint='curve')
    d.line([(31,24),(38,31),(47,34),(57,32)], fill=tail, width=3, joint='curve')
    d.polygon([(52,32),(57,30),(55,36)], fill=gold, outline=oc, width=1)
    # sand ripples
    for x,y in [(6,35),(17,36),(41,37),(54,38)]: d.arc([x-6,y-2,x+6,y+2], 200, 340, fill=(173,206,218,220), width=1)
    return upscale(img,4)


def draw_inksquid():
    img, d, _ = new_canvas(50, 54, 4)
    oc=(18,18,42,255); body=(80,62,140,255); body2=(120,100,190,255); light=(184,166,232,255); ink=(33,26,62,255); ink2=(70,52,110,255); gold=(255,214,136,255)
    # mantle + fins
    d.polygon([(16,8),(8,2),(20,14)], fill=body2, outline=oc, width=2); d.polygon([(34,8),(42,2),(30,14)], fill=body2, outline=oc, width=2)
    d.rounded_rectangle([14,8,36,29], radius=10, fill=body, outline=oc, width=2)
    d.arc([17,10,33,26], 200, 340, fill=body2, width=3)
    d.pieslice([18,17,32,34], 0, 180, fill=light, outline=oc, width=2)
    # big eyes
    d.ellipse([16,22,25,31], fill=(232,224,255,255), outline=oc, width=2); d.ellipse([27,21,37,31], fill=(232,224,255,255), outline=oc, width=2)
    d.ellipse([20,24,25,29], fill=(13,15,28,255)); d.ellipse([29,23,34,29], fill=(13,15,28,255))
    d.rectangle([21,25,22,26], fill=(180,240,255,255)); d.rectangle([30,24,31,25], fill=(180,240,255,255))
    # tentacles
    curls=[[(18,32),(12,38),(15,44),(10,48),(7,45)], [(22,33),(21,41),(25,46),(22,51),(18,49)], [(28,33),(29,42),(25,47),(29,52),(33,50)], [(33,32),(38,38),(36,44),(41,48),(44,45)]]
    for c in curls:
        d.line(c, fill=oc, width=6, joint='curve'); d.line(c, fill=body2, width=3, joint='curve')
    # ink motes
    for x,y,r in [(5,16,2),(44,24,2),(41,12,1),(4,29,1)]:
        d.ellipse([x-r,y-r,x+r,y+r], fill=ink2)
    return upscale(img,4)


def draw_collector():
    img, d, _ = new_canvas(56, 60, 5)
    oc=(46,24,34,255); hood=(255,176,130,255); hood2=(214,112,86,255); skin=(255,225,196,255); ink=(62,34,48,255)
    gold=(255,211,130,255); gold2=(190,125,60,255); cyan=(150,237,255,255); pearl=(244,253,255,255); orange=(255,140,92,255)
    # curly tentacle "skirt"
    for i,(x0,x1,drop) in enumerate([(8,12,7),(16,20,10),(25,28,8),(35,38,11),(45,48,7)]):
        pts=[(28,42),(x0,48),(x0-2,54),(x0+2,57),(x1-1,54)]
        d.line(pts, fill=oc, width=7, joint='curve'); d.line(pts, fill=orange if i%2 else hood2, width=4, joint='curve')
    # little cart / chest with pearl
    d.rounded_rectangle([2,38,16,54], radius=3, fill=gold2, outline=oc, width=2)
    d.rectangle([4,38,14,42], fill=gold); d.rectangle([8,44,10,47], fill=gold)
    d.ellipse([6,33,13,40], fill=pearl, outline=oc, width=1); d.ellipse([8,35,10,37], fill=(255,255,255,255))
    # body cloak
    d.polygon([(16,34),(40,34),(43,49),(30,52),(13,49)], fill=ink, outline=oc)
    d.line([(16,34),(40,34),(43,49),(30,52),(13,49),(16,34)], fill=oc, width=2)
    d.arc([18,37,38,50], 200, 340, fill=gold, width=2)
    # hood and face
    d.ellipse([13,8,43,38], fill=hood, outline=oc, width=2)
    d.ellipse([18,17,38,37], fill=skin, outline=oc, width=2)
    d.arc([14,8,42,30], 200, 340, fill=hood2, width=3)
    # eyes / smile
    d.ellipse([21,25,25,30], fill=(50,28,40,255)); d.ellipse([31,25,35,30], fill=(50,28,40,255))
    d.rectangle([22,26,23,27], fill=(255,255,255,255)); d.rectangle([32,26,33,27], fill=(255,255,255,255))
    d.arc([24,29,32,35], 20, 160, fill=(170,70,70,255), width=2)
    d.ellipse([19,29,23,32], fill=(255,178,164,170)); d.ellipse([33,29,37,32], fill=(255,178,164,170))
    # hood emblem shell
    d.pieslice([23,10,33,21], 180, 360, fill=gold, outline=oc, width=1)
    d.line([(25,16),(26,13),(28,15),(30,12),(31,16)], fill=(255,242,190,255), width=1)
    # right tentacle holding satchel
    pts=[(40,34),(46,38),(48,44),(45,47)]; d.line(pts, fill=oc, width=7, joint='curve'); d.line(pts, fill=orange, width=4, joint='curve')
    d.rounded_rectangle([39,44,49,53], radius=3, fill=gold2, outline=oc, width=2); d.rectangle([43,47,45,50], fill=gold)
    # bubbles
    for x,y in [(47,13),(51,21),(8,26)]:
        d.ellipse([x-2,y-2,x+2,y+2], outline=cyan, width=1)
    return upscale(img,5)


def draw_blackmarket():
    img, d, _ = new_canvas(56, 60, 5)
    oc=(9,10,24,255); cloak=(30,28,60,255); cloak2=(48,40,88,255); inner=(14,16,36,255); eye=(255,218,130,255); glow=(190,146,255,255); cyan=(124,232,255,255); gold=(233,178,94,255); ember=(255,130,138,255)
    # long ragged cloak
    d.polygon([(15,22),(39,22),(48,55),(38,52),(32,57),(23,53),(14,58),(8,53)], fill=cloak, outline=oc)
    d.line([(15,22),(39,22),(48,55),(38,52),(32,57),(23,53),(14,58),(8,53),(15,22)], fill=oc, width=2)
    d.line([(17,28),(12,50)], fill=cloak2, width=2); d.line([(38,29),(43,50)], fill=cloak2, width=2)
    # hood
    d.ellipse([12,8,43,36], fill=cloak, outline=oc, width=2)
    d.pieslice([17,14,39,36], 180, 360, fill=inner, outline=oc, width=2)
    d.ellipse([21,20,35,32], fill=(21,24,44,255), outline=oc, width=1)
    # single glowing eye + monocle
    d.ellipse([27,22,34,28], fill=eye, outline=oc, width=1); d.ellipse([30,24,32,26], fill=(40,24,0,255))
    d.ellipse([34,19,39,29], outline=cyan, width=1)
    d.arc([16,21,31,34], 20, 140, fill=oc, width=2)
    # hood brim glowing runes
    d.line([(14,16),(19,11),(27,8),(35,10),(41,16)], fill=cloak2, width=3)
    d.rectangle([18,13,20,14], fill=glow); d.rectangle([36,12,38,13], fill=glow); d.rectangle([27,6,29,7], fill=cyan)
    # arms + lantern
    d.line([(39,30),(47,36),(47,45)], fill=oc, width=7, joint='curve'); d.line([(39,30),(47,36),(47,45)], fill=cloak2, width=4, joint='curve')
    d.line([(48,35),(47,45)], fill=gold, width=1)
    d.rounded_rectangle([41,44,53,56], radius=4, fill=(18,14,38,255), outline=oc, width=2)
    d.rectangle([43,45,51,54], fill=(48,26,74,255)); d.ellipse([45,47,49,51], fill=glow); d.ellipse([46,48,48,50], fill=(244,220,255,255))
    d.rectangle([42,43,52,44], fill=gold); d.rectangle([44,56,50,57], fill=gold)
    # other hand with cursed coin
    d.line([(17,31),(10,37),(12,43)], fill=oc, width=7, joint='curve'); d.line([(17,31),(10,37),(12,43)], fill=cloak2, width=4, joint='curve')
    d.ellipse([7,43,16,49], fill=(74,30,62,255), outline=gold, width=1); d.line([(10,47),(13,45)], fill=ember, width=2)
    # purple smoke/runes
    for x,y in [(5,18),(50,13),(48,25),(4,30)]:
        d.rectangle([x,y,x+2,y+2], fill=glow)
    return upscale(img,5)


def main():
    assets = {}
    # 章鱼掌柜低像素版（从既有透明抠图降采样，保持 Q 版比例）
    merchant = Image.open(ROOT / "assets" / "merchant.png").convert("RGBA")
    assets["merchant"] = entry(pixelize(merchant, 56))
    assets["collector"] = entry(draw_collector())
    assets["blackmarket"] = entry(draw_blackmarket())
    assets["den"] = entry(cutout_native_alpha(Image.open(SRC / "v8-den.webp"), 86))
    # v8：把主人给的珠光铳 / 珊瑚刃降成与 Q 版小鲸灵同一密度的小像素图；游戏里再按像素放大。
    def low_pixel_weapon(name, target_w):
        im = Image.open(SRC / name)
        if im.mode in ("RGBA", "LA") or "transparency" in im.info:
            rgba0 = im.convert("RGBA")
            flat = Image.new("RGB", im.size, (255, 255, 255))
            flat.paste(rgba0, mask=rgba0.getchannel("A"))
        else:
            flat = im.convert("RGB")
        return pixelize(cutout_white(flat), target_w)
    assets["pearlgun"] = entry(low_pixel_weapon("v7-pearlgun.jpg", 44))
    assets["coralblade"] = entry(low_pixel_weapon("v7-coralblade.webp", 46))
    assets.update(split_sheet(SRC / "v8-horner.jpg", 4, "v8horner", lambda p,i: 42))
    assets.update(split_sheet(SRC / "v8-vice.jpg", 4, "v8vice", lambda p,i: 42 if i < 3 else 62))
    # 刃鲨游泳十二帧：由 tools/extract_v8_shark.py 从主人给的视频抽成固定画布的小像素帧。
    shark_dir = SRC / "v8-shark"
    shark_frames = sorted(shark_dir.glob("f*.png")) if shark_dir.exists() else []
    for i, frame in enumerate(shark_frames):
        assets[f"v8shark_{i}"] = entry(Image.open(frame).convert("RGBA"))
    assets["reefturtle"] = entry(draw_reefturtle()); assets["barnacle"] = entry(draw_barnacle())
    assets["thunderloach"] = entry(draw_thunderloach()); assets["crownstar"] = entry(draw_crownstar())
    assets["spinedray"] = entry(draw_spinedray()); assets["inksquid"] = entry(draw_inksquid())
    manifest = {"type": "v8-art", "version": 1, "assets": assets,
                "shark": {"frames": len(shark_frames), "sourceW": 96, "sourceH": 43, "anchor": [32, 22], "scale": 3}}
    OUT.write_text("window.TIDE_ART_V8=" + json.dumps(manifest, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
    print("v8 art manifest", OUT.stat().st_size, "bytes")
    for k, v in assets.items():
        print(k, v["w"], v["h"], v["sha256"][:12])
    # 预览：深色底上展示全部素材，便于目检
    keys = list(assets.keys())
    sheet = Image.new("RGBA", (1400, 620), (10, 30, 48, 255)); sd = ImageDraw.Draw(sheet)
    x = y = 16
    for k in keys:
        im = Image.open(BytesIO(base64.b64decode(assets[k]["uri"].split(",",1)[1]))).convert("RGBA")
        if x + im.width + 18 > sheet.width:
            x = 16; y += 210
        sheet.alpha_composite(im, (x, y))
        sd.text((x, y + im.height + 4), f"{k} {im.width}x{im.height}", fill=(220, 245, 255, 255))
        x += max(im.width, 110) + 18
    sheet.save(ROOT / "shots" / "_v8art-preview-all.png")

if __name__ == "__main__":
    main()
