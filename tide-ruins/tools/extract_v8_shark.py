"""从主人给的刃鲨游泳参考视频抽出 12 帧低像素透明精灵。

只做素材处理：按固定画框裁切，保留整条鱼的重心与尾摆位置，不逐帧重新居中，
以免播放时身体左右滑动；白底由四边连通的近白区域抠除，再降到 96×43 的
逻辑像素画布，游戏里以最近邻 3 倍放大并旋转到朝向。
"""
import shutil
import subprocess
import tempfile
from pathlib import Path
import imageio_ffmpeg
from PIL import Image
import make_v8_art as mk

ROOT = Path(__file__).resolve().parents[1]
VIDEO = ROOT / "assets" / "source" / "v8-shark.mp4"
OUT = ROOT / "assets" / "source" / "v8-shark"
FRAME_COUNT = 12
FRAME_W = 96
CROP = (78, 86, 922, 462)


def main():
    exe = imageio_ffmpeg.get_ffmpeg_exe()
    tmp = Path(tempfile.mkdtemp(prefix="v8-shark-"))
    try:
        # 2fps × 6.08 秒 → 取前 12 帧，正好是完整 6 秒姿态周期的一半采样密度。
        subprocess.run([exe, "-y", "-v", "error", "-i", str(VIDEO), "-vf", "fps=2,scale=960:-1",
                        str(tmp / "f%02d.png")], check=True)
        raw = sorted(tmp.glob("f*.png"))
        if len(raw) < FRAME_COUNT:
            raise RuntimeError(f"expected {FRAME_COUNT} decoded frames, got {len(raw)}")
        OUT.mkdir(parents=True, exist_ok=True)
        for old in OUT.glob("f*.png"):
            old.unlink()
        for i, path in enumerate(raw[:FRAME_COUNT]):
            im = Image.open(path).convert("RGB").crop(CROP)
            rgba = mk.cutout_white(im, 230, 22, crop=False)
            small = mk.pixelize(rgba, FRAME_W)
            small.save(OUT / f"f{i:02d}.png", optimize=True)
        print("v8 shark source frames", FRAME_COUNT, OUT)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    main()
