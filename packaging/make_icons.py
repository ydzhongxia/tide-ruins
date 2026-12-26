"""Build the Tide Ruins icon family from the game's own Lumi portrait.

No new illustration style is introduced: the same little whale spirit appears
on a deep-ocean roundel for Windows, Android and the launcher splash.
"""
from pathlib import Path
import math

from PIL import Image, ImageDraw, ImageFilter, ImageEnhance

ROOT = Path(__file__).resolve().parent.parent
PORTRAIT = ROOT / "tide-ruins/assets/gen/lumi-portrait.png"
OUT = ROOT / "packaging/artwork"
OUT.mkdir(parents=True, exist_ok=True)


def roundel(size=1024, inset=0.0):
    """Navy-teal radial roundel with soft bubbles and a lightly glowing Lumi."""
    bg = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    px = bg.load()
    for y in range(size):
        for x in range(size):
            nx = (x / (size - 1) - 0.5) * 2
            ny = (y / (size - 1) - 0.46) * 2
            r = min(1.0, math.hypot(nx, ny) / 1.38)
            # deep ink at the rim, luminous tide behind the figure
            glow = (1 - r) ** 2
            px[x, y] = (
                int(7 + 15 * glow),
                int(29 + 70 * glow),
                int(51 + 92 * glow),
                255,
            )
    # mist behind the portrait
    mist = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    md = ImageDraw.Draw(mist)
    md.ellipse((size * .18, size * .15, size * .82, size * .79), fill=(84, 215, 230, 52))
    mist = mist.filter(ImageFilter.GaussianBlur(size * .075))
    bg = Image.alpha_composite(bg, mist)
    # sparse rising bubbles, drawn before the figure
    bub = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    bd = ImageDraw.Draw(bub)
    for cx, cy, rr, aa in [(0.75, .25, .035, 120), (0.81, .42, .018, 145),
                            (0.21, .38, .022, 110), (0.25, .23, .012, 130),
                            (0.72, .68, .014, 100), (0.17, .66, .016, 80)]:
        x, y, r = cx * size, cy * size, rr * size
        bd.ellipse((x - r, y - r, x + r, y + r), outline=(170, 238, 245, aa), width=max(2, int(size * .006)))
    bg = Image.alpha_composite(bg, bub)

    face = Image.open(PORTRAIT).convert("RGBA")
    # strengthen the pale spirit just enough to hold up at 32 px
    face = ImageEnhance.Contrast(face).enhance(1.10)
    target_h = int(size * .77)
    target_w = round(face.width * target_h / face.height)
    face = face.resize((target_w, target_h), Image.Resampling.LANCZOS)
    fx = (size - target_w) // 2
    fy = int(size * .105)
    glow_alpha = face.getchannel("A").point(lambda v: int(v * .50))
    halo = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    halo.paste((120, 230, 245), (fx, fy), glow_alpha)
    halo = halo.filter(ImageFilter.GaussianBlur(size * .015))
    bg = Image.alpha_composite(bg, halo)
    bg.alpha_composite(face, (fx, fy))

    # fine double tide ring and rounded-square mask for platform icons
    ring = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    rd = ImageDraw.Draw(ring)
    pad = int(size * .015)
    rd.rounded_rectangle((pad, pad, size - pad - 1, size - pad - 1), radius=int(size * .205),
                         outline=(115, 221, 232, 165), width=max(2, int(size * .008)))
    bg = Image.alpha_composite(bg, ring)
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, size - 1, size - 1), radius=int(size * .215), fill=255)
    bg.putalpha(mask)
    return bg


def foreground(size=1024):
    """Adaptive-icon foreground: transparent Lumi within the safe zone."""
    face = Image.open(PORTRAIT).convert("RGBA")
    h = int(size * .47)
    w = round(face.width * h / face.height)
    face = face.resize((w, h), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    halo = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    fx, fy = (size - w) // 2, int(size * .265)
    g = face.getchannel("A").point(lambda v: int(v * .55))
    halo.paste((130, 235, 245), (fx, fy), g)
    halo = halo.filter(ImageFilter.GaussianBlur(size * .012))
    canvas = Image.alpha_composite(canvas, halo)
    canvas.alpha_composite(face, (fx, fy))
    return canvas


def opaque(size=1024):
    """Android legacy / splash artwork without rounded transparent corners."""
    base = Image.new("RGBA", (size, size), (6, 25, 43, 255))
    face = roundel(size).resize((size, size), Image.Resampling.LANCZOS)
    base.alpha_composite(face)
    return base.convert("RGB")


icon = roundel(1024)
icon.save(OUT / "icon.png", optimize=True)
icon.save(OUT / "icon.ico", format="ICO", sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
foreground(1024).save(OUT / "android-foreground.png", optimize=True)
opaque(1024).save(OUT / "android-icon.png", optimize=True)

# Splash: large centered mark on the game's deep-water colour, generous margins.
splash = Image.new("RGB", (2732, 2732), (6, 25, 43))
mark = opaque(1024).resize((820, 820), Image.Resampling.LANCZOS)
splash.paste(mark, ((2732 - 820) // 2, (2732 - 820) // 2))
splash.save(OUT / "android-splash.png", optimize=True)
splash.save(OUT / "android-splash-dark.png", optimize=True)

pcbuild = ROOT / "packaging/pc/build"
pcbuild.mkdir(parents=True, exist_ok=True)
icon.save(pcbuild / "icon.png", optimize=True)
icon.save(pcbuild / "icon.ico", format="ICO", sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])

preview = Image.new("RGB", (1120, 520), (14, 23, 35))
preview.paste(opaque(320), (30, 30))
preview.paste(Image.alpha_composite(Image.new("RGBA", (320, 320), (14, 23, 35, 255)), foreground(320)).convert("RGB"), (400, 30))
small = icon.resize((64, 64), Image.Resampling.LANCZOS).resize((256, 256), Image.Resampling.NEAREST)
preview.paste(small, (820, 55))
preview.save(OUT / "icon-preview.png")
print("icons written to", OUT)
