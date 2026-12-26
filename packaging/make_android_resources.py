"""把 originals 里的小鲸灵图标铺进 Capacitor 的 Android 资源位。

只改 app/src/main/res；源图在 packaging/artwork，由 make_icons.py 生成。
运行：python packaging/make_android_resources.py
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageOps

ROOT = Path(__file__).resolve().parent
ART = ROOT / "artwork"
RES = ROOT / "android" / "android" / "app" / "src" / "main" / "res"

DENSITIES = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}


def main() -> None:
    icon = Image.open(ART / "android-icon.png").convert("RGB")
    foreground = Image.open(ART / "android-foreground.png").convert("RGBA")
    splash = Image.open(ART / "android-splash-dark.png").convert("RGB")

    # 传统图标 48dp，圆形版本同样给旧启动器一个干净的圆边。
    round_icon = icon.convert("RGBA")
    mask = Image.new("L", icon.size, 0)
    ImageDraw.Draw(mask).ellipse((18, 18, icon.width - 19, icon.height - 19), fill=255)
    round_icon.putalpha(mask)

    for density, ratio in DENSITIES.items():
        size = round(48 * ratio)
        folder = RES / f"mipmap-{density}"
        folder.mkdir(parents=True, exist_ok=True)
        icon.resize((size, size), Image.Resampling.LANCZOS).save(folder / "ic_launcher.png")
        round_icon.resize((size, size), Image.Resampling.LANCZOS).save(folder / "ic_launcher_round.png")
        # 自适应前景 108dp；四周留空由启动器的圆形/圆角方形蒙版裁切。
        fsize = round(108 * ratio)
        foreground.resize((fsize, fsize), Image.Resampling.LANCZOS).save(folder / "ic_launcher_foreground.png")

    # Capacitor 的旧式启动图槽位：等比居中裁到每个屏幕密度对应的横/竖尺寸。
    for p in sorted(RES.glob("drawable*/splash.png")):
        with Image.open(p) as old:
            w, h = old.size
        ImageOps.fit(splash, (w, h), method=Image.Resampling.LANCZOS, centering=(.5, .5)).save(p)

    (RES / "values" / "ic_launcher_background.xml").write_text(
        "<?xml version=\"1.0\" encoding=\"utf-8\"?>\n<resources>\n"
        "    <color name=\"ic_launcher_background\">#06192B</color>\n"
        "    <color name=\"splash_background\">#06192B</color>\n"
        "</resources>\n",
        encoding="utf-8",
    )
    print("Android launcher icons, adaptive foreground and splash screens updated.")


if __name__ == "__main__":
    main()
