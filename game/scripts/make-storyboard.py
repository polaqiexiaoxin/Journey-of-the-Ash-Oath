#!/usr/bin/env python3
"""把某目录下 frame_0.png .. frame_3.png 与 meta.json 拼成 2x2 四联分镜审图板（不遮挡原图像素）。"""
import argparse
import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

FONTS = [
    r"C:\Windows\Fonts\msyhbd.ttc",
    r"C:\Windows\Fonts\msyh.ttc",
    r"C:\Windows\Fonts\simhei.ttf",
    r"C:\Windows\Fonts\simsun.ttc",
]


def load_font(size):
    for p in FONTS:
        if Path(p).exists():
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dir", required=True, help="包含 frame_0..3.png 和 meta.json 的目录")
    ap.add_argument("--out", required=True, help="输出 PNG 路径")
    ap.add_argument("--panel-w", type=int, default=1280)
    ap.add_argument("--panel-h", type=int, default=720)
    args = ap.parse_args()

    d = Path(args.dir)
    meta = json.loads((d / "meta.json").read_text(encoding="utf-8"))
    pw, ph = args.panel_w, args.panel_h
    gap, head_h, label_h = 14, 68, 38
    W = pw * 2 + gap * 3
    H = head_h + (label_h + ph) * 2 + gap * 3

    canvas = Image.new("RGB", (W, H), (13, 10, 18))
    draw = ImageDraw.Draw(canvas)
    f_title = load_font(28)
    f_sub = load_font(19)
    f_label = load_font(21)

    title = meta.get("title", "v3.5 技能特效重制样板")
    note = meta.get("note", "黑曜熔铸 · 体积流体 ｜ 实机 2048×1152 原帧截取")
    draw.text((gap + 6, 18), title, font=f_title, fill=(243, 210, 140))
    bbox = draw.textbbox((0, 0), note, font=f_sub)
    draw.text((W - gap - 6 - (bbox[2] - bbox[0]), 28), note, font=f_sub, fill=(164, 148, 178))
    draw.line([(gap, head_h - 4), (W - gap, head_h - 4)], fill=(92, 72, 48), width=2)

    subs = meta.get("subtitles", ["阶段 1", "阶段 2", "阶段 3", "阶段 4"])
    for i in range(4):
        r, c = divmod(i, 2)
        x = gap + c * (pw + gap)
        y = head_h + gap + r * (label_h + ph + gap)
        draw.rectangle([x, y, x + pw, y + label_h], fill=(25, 19, 34))
        draw.text((x + 14, y + 6), subs[i], font=f_label, fill=(230, 198, 132))
        draw.text((x + pw - 120, y + 9), f"0{i + 1} / 04", font=f_sub, fill=(118, 102, 134))
        im = Image.open(d / f"frame_{i}.png").convert("RGB").resize((pw, ph), Image.Resampling.LANCZOS)
        canvas.paste(im, (x, y + label_h))
        draw.rectangle([x, y, x + pw, y + label_h + ph], outline=(66, 52, 42), width=1)

    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(out, "PNG", optimize=True)
    print(f"saved {out} ({W}x{H})")


if __name__ == "__main__":
    main()
