"""把主人给的商船视频转成可离线内嵌的 MP3 配乐。

原件 1798459902255.mp4（120 秒）只取音轨，不保留视频；输出 44.1 kHz 立体声
192 kbps MP3，并生成 assets/shop-bgm-art.js 供游戏以 WebAudio 解码播放。
源 MP3 实测积分响度约 -17.53 LUFS，真峰值 -1.52 dBFS；游戏端 shop gain 0.68
叠在 master 0.60 之下，约 -25.3 LUFS，作为进店专用配乐比环境底乐更靠前。
"""
import base64
import hashlib
import json
import math
import shutil
import subprocess
from pathlib import Path

import imageio_ffmpeg

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "assets" / "source" / "shop-bgm.mp4"
AUDIO = ROOT / "assets" / "audio" / "shop-bgm.mp3"
OUT_JS = ROOT / "assets" / "shop-bgm-art.js"

ORIGINAL_NAME = "1798459902255.mp4"
DURATION_SECONDS = 120.0
ORIGINAL_LUFS = -17.53
ORIGINAL_TRUE_PEAK_DBFS = -1.52
BAKED_LUFS = -17.53
OUTPUT_GAIN = 0.68
MASTER_GAIN = 0.60


def main():
    AUDIO.parent.mkdir(parents=True, exist_ok=True)
    if not SOURCE.exists():
        # 允许从 Downloads 的原始文件重建，不把个人信息写进资源清单。
        fallback = Path.home() / "Downloads" / ORIGINAL_NAME
        if fallback.exists():
            shutil.copyfile(fallback, SOURCE)
        else:
            raise FileNotFoundError(f"missing source video: {SOURCE}")
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    subprocess.run(
        [
            ffmpeg, "-hide_banner", "-loglevel", "error", "-y", "-i", str(SOURCE),
            "-map", "0:a:0", "-vn", "-c:a", "libmp3lame", "-b:a", "192k",
            "-ar", "44100", "-ac", "2", "-map_metadata", "-1",
            "-id3v2_version", "3", "-metadata", "title=潮汐货栈", "-metadata", "artist=潮汐遗迹",
            str(AUDIO),
        ],
        check=True,
    )
    raw = AUDIO.read_bytes()
    uri = "data:audio/mpeg;base64," + base64.b64encode(raw).decode("ascii")
    manifest = {
        "version": 1,
        "type": "shop-bgm",
        "title": "潮汐遗迹 · 潮汐货栈",
        "sourceFile": ORIGINAL_NAME,
        "codec": "MP3 (LAME) 44.1 kHz stereo 192 kbps",
        "durationSeconds": DURATION_SECONDS,
        "originalLufs": ORIGINAL_LUFS,
        "originalTruePeakDbfs": ORIGINAL_TRUE_PEAK_DBFS,
        "bakedGainDb": 0,
        "integratedLufs": BAKED_LUFS,
        "outputGain": OUTPUT_GAIN,
        "masterGain": MASTER_GAIN,
        "effectiveLufs": round(BAKED_LUFS + 20 * math.log10(OUTPUT_GAIN * MASTER_GAIN), 1),
        "loop": True,
        "uri": uri,
        "credit": "主人提供的视频 1798459902255.mp4 原件存于 assets/source/shop-bgm.mp4；提取音轨转为 MP3。",
    }
    OUT_JS.write_text(
        "window.TIDE_ART_SHOP_BGM=" + json.dumps(manifest, ensure_ascii=False, separators=(",", ":")) + ";\n",
        encoding="utf-8",
    )
    print("shop bgm", len(raw), "bytes", hashlib.sha256(raw).hexdigest().upper())
    print("effective target LUFS", manifest["effectiveLufs"], "; manifest", OUT_JS.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
