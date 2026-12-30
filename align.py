#!/usr/bin/env python3
"""محاذاة كلمات الآيات مع الصوت بواسطة stable-ts.
التثبيت: pip install stable-ts   (ينزّل نموذج Whisper عند أول تشغيل)
"""
import json
import os
import subprocess
import sys
import tempfile


def main(src, dst):
    import stable_whisper

    with open(src, encoding="utf-8") as f:
        data = json.load(f)
    model = stable_whisper.load_model(os.environ.get("WHISPER_MODEL", "small"))
    out = []
    with tempfile.TemporaryDirectory() as tmp:
        for i, verse in enumerate(data["verses"]):
            clip = os.path.join(tmp, f"{i}.wav")
            subprocess.run(
                ["ffmpeg", "-y", "-v", "error", "-ss", str(verse["start"]), "-t", str(verse["end"] - verse["start"]),
                 "-i", data["audio"], "-ar", "16000", "-ac", "1", clip],
                check=True,
            )
            # original_split: سطر لكل كلمة حتى يبقى العدد مطابقاً
            result = model.align(clip, "\n".join(verse["words"]), language="ar", original_split=True)
            out.append([[verse["start"] + s.start, verse["start"] + s.end] for s in result.segments])
    with open(dst, "w", encoding="utf-8") as f:
        json.dump(out, f)


if __name__ == "__main__":
    main(*sys.argv[1:3])
