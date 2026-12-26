"""把主人这版《深海战歌》压成轻量的离线循环素材。

原件已经是纯 AAC-LC 立体声（约 5 分 52 秒，积分响度 -11.0 LUFS）。
只重编码为更轻的 AAC，并整体降低约 10.8 dB；游戏端还有独立的配乐增益与主增益。
上一版的视频容器音源另存为 abyss-bgm-v45.mp3，不再参与生成。
"""
import base64
import hashlib
import json
import math
import subprocess
from pathlib import Path

import imageio_ffmpeg

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "assets" / "source" / "abyss-bgm.m4a"
AUDIO = ROOT / "assets" / "audio" / "abyss-bgm.m4a"
OUT_JS = ROOT / "assets" / "abyss-bgm-art.js"

# 《深海战歌》原母带 -11.0 LUFS / 真峰值 -0.1 dBFS，时长 352.24 秒。
# 烘焙后实测 -21.7 LUFS，再过 master .6 与 music gain .38，约 -34.5 LUFS 的背景层。
ORIGINAL_LUFS = -11.0
ORIGINAL_TRUE_PEAK_DBFS = -0.1
DURATION_SECONDS = 352.24
BAKED_GAIN_DB = -10.8
BAKED_LUFS = -21.7
OUTPUT_GAIN = 0.38
MASTER_GAIN = 0.6


def main():
    AUDIO.parent.mkdir(parents=True, exist_ok=True)
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    subprocess.run(
        [
            ffmpeg, "-hide_banner", "-loglevel", "error", "-y", "-i", str(SOURCE),
            "-map", "0:a:0", "-vn", "-af", f"volume={BAKED_GAIN_DB}dB",
            "-c:a", "aac", "-b:a", "64k", "-ar", "44100", "-ac", "2",
            "-movflags", "+faststart", "-map_metadata", "-1", str(AUDIO),
        ],
        check=True,
    )
    raw = AUDIO.read_bytes()
    uri = "data:audio/mp4;base64," + base64.b64encode(raw).decode("ascii")
    manifest = {
        "version": 2,
        "type": "abyss-bgm",
        "title": "潮汐遗迹 · 深海战歌",
        "sourceFile": "深海战歌.m4a",
        "codec": "AAC-LC 44.1 kHz stereo 64 kbps",
        "durationSeconds": DURATION_SECONDS,
        "originalLufs": ORIGINAL_LUFS,
        "originalTruePeakDbfs": ORIGINAL_TRUE_PEAK_DBFS,
        "bakedGainDb": BAKED_GAIN_DB,
        "integratedLufs": BAKED_LUFS,
        "outputGain": OUTPUT_GAIN,
        "masterGain": MASTER_GAIN,
        "effectiveLufs": round(BAKED_LUFS + 20 * math.log10(OUTPUT_GAIN * MASTER_GAIN), 1),
        "loop": True,
        "uri": uri,
        "credit": "主人提供的《深海战歌.m4a》原件存于 assets/source/abyss-bgm.m4a；重编码为 AAC 并做整体响度衰减。",
    }
    OUT_JS.write_text("window.TIDE_ART_ABYSS_BGM=" + json.dumps(manifest, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
    print("abyss bgm", len(raw), "bytes", hashlib.sha256(raw).hexdigest().upper())
    print("effective target LUFS", manifest["effectiveLufs"], "; manifest", OUT_JS.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
