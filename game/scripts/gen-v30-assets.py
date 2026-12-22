# -*- coding: utf-8 -*-
"""v3.0 美术资源生成器（Pillow，本地可复现）。

用途：仅在加 `--force` 时重建占位美术（用于极端情况下的降级，例如外部素材全部丢失）。
v3.0 全部 37 张美术（A 批 24 + B 批 13）现已由 Seedream 5.0 Flash 重绘并入库，
默认运行时整批跳过，不会覆盖真美术。

A 批 24 张：灰烬行者立绘、16 张新卡图、无昼之王三阶段、4 张结局 CG；
B 批 13 张：5 名新敌（灰潮溺者/誓翼哨兵/焚名书吏/逆潮祭司/誓影）+ 8 张剧情插画
（幕间·归潮 / 登陆烬滩 / 钟楼崩解 / 篝火余谈 / 4 条支线）。

v3.1 修复（对应评测 P0-01）：
- 不再用字体绘制 emoji / 汉字：缺字形会变成白色空心矩形；
- 不在卡图、立绘、场景里烘焙卡名、“攻击/技能”等文字——文字由 UI 渲染；
- 不再把边框/铭牌烘焙进画面。

用法：python scripts/gen-v30-assets.py [--force]
"""
import os, sys, math, random
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RNG = random.Random(30303)

# 已由 AI 重绘的 37 张（A 批 24 + B 批 13）：默认不覆盖，仅 --force 重建占位
AI_DONE = {
    "assets/ash_wanderer.png",
    "assets/enemies/tidehusk.png", "assets/enemies/oathwing.png", "assets/enemies/namescribe.png",
    "assets/enemies/tidepriest.png", "assets/enemies/oathshade.png",
    "assets/enemies/noctking_p1.png", "assets/enemies/noctking_p2.png", "assets/enemies/noctking_p3.png",
    "assets/story/act3_interlude.webp", "assets/story/act3_landing.webp",
    "assets/story/act3_belltower.webp", "assets/story/act3_campfire.webp",
    "assets/story/side_vera.webp", "assets/story/side_knight.webp",
    "assets/story/side_morn.webp", "assets/story/side_wanderer.webp",
    "assets/story/end_rekindle.webp", "assets/story/end_break.webp",
    "assets/story/end_crown.webp", "assets/story/end_shore.webp",
} | {"assets/cards/%s.webp" % c for c in (
    "shahen", "yujin_bizhang", "duanchao_yinran", "buxi_bilei", "shihuo_qiang", "huichao_hufu",
    "chaoluo_zhan", "wangzuo_yuwen", "nichaobu", "shiyue_huixiang", "huijin_xiji", "bumie_yuhuo",
    "canwang_caijue", "chaoxia_diyu", "poye_zhiren", "zhongshi_bilei",
)}


def vgrad(w, h, top, bottom):
    img = Image.new("RGB", (w, h), top)
    px = img.load()
    for y in range(h):
        t = y / max(1, h - 1)
        r = int(top[0] * (1 - t) + bottom[0] * t)
        g = int(top[1] * (1 - t) + bottom[1] * t)
        b = int(top[2] * (1 - t) + bottom[2] * t)
        for x in range(w):
            px[x, y] = (r, g, b)
    return img


def radial(img, cx, cy, radius, color, strength=0.85):
    w, h = img.size
    glow = Image.new("RGB", (w, h), (0, 0, 0))
    gp = glow.load()
    for y in range(max(0, cy - radius), min(h, cy + radius)):
        for x in range(max(0, cx - radius), min(w, cx + radius)):
            d = math.hypot(x - cx, y - cy) / radius
            if d < 1:
                f = (1 - d) ** 2 * strength
                gp[x, y] = (int(color[0] * f), int(color[1] * f), int(color[2] * f))
    glow = glow.filter(ImageFilter.GaussianBlur(max(2, radius // 12)))
    base = img.load()
    gp2 = glow.load()
    for y in range(h):
        for x in range(w):
            r, g, b = base[x, y]
            ar, ag, ab = gp2[x, y]
            base[x, y] = (min(255, r + ar), min(255, g + ag), min(255, b + ab))
    return img


def add_noise(img, amount=7):
    px = img.load()
    w, h = img.size
    for y in range(0, h, 2):
        for x in range(0, w, 2):
            n = RNG.randint(-amount, amount)
            r, g, b = px[x, y]
            px[x, y] = (max(0, min(255, r + n)), max(0, min(255, g + n)), max(0, min(255, b + n)))
    return img


def silhouettes(img, palette, horizon=0.68, count=10):
    w, h = img.size
    d = ImageDraw.Draw(img, "RGBA")
    base_y = int(h * horizon)
    for i in range(count):
        cx = int(w * (i + 0.5) / count + RNG.randint(-40, 40))
        bw = RNG.randint(int(w * 0.04), int(w * 0.11))
        bh = RNG.randint(int(h * 0.12), int(h * 0.42))
        col = palette[i % len(palette)]
        if i % 3 == 0:  # 方尖碑 / 断塔
            d.rectangle([cx - bw // 3, base_y - bh, cx + bw // 3, base_y + 20], fill=col)
            d.polygon([(cx - bw // 2, base_y - bh), (cx, base_y - bh - int(bh * 0.45)), (cx + bw // 2, base_y - bh)], fill=col)
        elif i % 3 == 1:  # 丘岩
            d.ellipse([cx - bw, base_y - bh // 2, cx + bw, base_y + bh // 2], fill=col)
        else:
            d.polygon([(cx - bw, base_y + 10), (cx - bw * 0.3, base_y - bh), (cx + bw * 0.25, base_y - bh // 2), (cx + bw, base_y + 10)], fill=col)
    for k in range(4):  # 潮线
        y = base_y + 14 + k * 12
        d.line([(0, y), (w, y + RNG.randint(-4, 4))], fill=(110, 205, 220, 26), width=2)


def emblem(draw, cx, cy, r, color, seed=0):
    """矢量纹章：同心环 + 菱形 + 放射短线，不依赖任何字体字形。"""
    rng = random.Random(seed)
    col = tuple(color[:3]) + (215,)
    soft = tuple(color[:3]) + (70,)
    s = r * (0.55 + rng.random() * 0.2)
    draw.polygon([(cx, cy - r), (cx + s, cy), (cx, cy + r), (cx - s, cy)], outline=col, width=max(2, r // 28))
    draw.polygon([(cx, cy - s), (cx + s * 0.55, cy), (cx, cy + s), (cx - s * 0.55, cy)], outline=soft, width=max(1, r // 40))
    draw.ellipse([cx - r * 0.86, cy - r * 0.86, cx + r * 0.86, cy + r * 0.86], outline=soft, width=max(1, r // 36))
    draw.ellipse([cx - r * 0.22, cy - r * 0.22, cx + r * 0.22, cy + r * 0.22], fill=col)
    for k in range(8):
        a = k * math.pi / 4 + rng.random() * 0.2
        x0 = cx + math.cos(a) * s * 1.05
        y0 = cy + math.sin(a) * s * 1.05
        x1 = cx + math.cos(a) * r * 1.12
        y1 = cy + math.sin(a) * r * 1.12
        draw.line([(x0, y0), (x1, y1)], fill=soft, width=max(1, r // 44))


def card_art(cid, kind, hue, seed):
    """占位卡图（A 批已由 AI 重绘）：暗色渐层 + 抽象纹章，无文字、无边框、无铭牌。"""
    w = h = 768
    img = vgrad(w, h, (22, 14, 20), (7, 9, 14))
    col = (255, 138, 60) if kind == "attack" else (79, 168, 184)
    img = radial(img, w // 2, int(h * 0.5), 300, col, 0.9)
    d = ImageDraw.Draw(img, "RGBA")
    emblem(d, w // 2, h // 2, 150, col, seed)
    for i in range(7):
        y = 150 + i * 78
        d.line([(70, y), (w - 70, y + RNG.randint(-10, 10))], fill=(*col, 22), width=2)
    border_pts = 18
    d.rectangle([border_pts, border_pts, w - border_pts, h - border_pts], outline=(232, 196, 119, 70), width=2)
    add_noise(img, 6)
    out = os.path.join(ROOT, "assets", "cards", cid + ".webp")
    img.save(out, "WEBP", quality=82, method=4)


def portrait(path, color, w=560, h=720, boss=False, seed=0):
    """占位立绘（B 批）：渐层 + 剪影 + 矢量纹章，无文字、无空心矩形。"""
    img = vgrad(w, h, (14, 20, 26), (5, 7, 11))
    img = radial(img, w // 2, int(h * 0.36), int(w * 0.62), color, 0.95 if boss else 0.75)
    silhouettes(img, [(8, 12, 18, 190), (10, 16, 22, 150)], horizon=0.78, count=8 if boss else 6)
    d = ImageDraw.Draw(img, "RGBA")
    cx = w // 2
    base = int(h * 0.8)
    # 连帽披风剪影
    d.polygon([(cx - 105, base), (cx - 72, base - 190), (cx - 62, base - 300), (cx, base - 372),
               (cx + 62, base - 300), (cx + 72, base - 190), (cx + 105, base)], fill=(6, 10, 14, 236))
    d.ellipse([cx - 52, base - 345, cx + 52, base - 240], fill=(8, 12, 18, 244))
    if boss:
        d.polygon([(cx - 90, base - 330), (cx - 55, base - 430), (cx - 20, base - 350), (cx, base - 460),
                   (cx + 22, base - 350), (cx + 58, base - 432), (cx + 90, base - 330)], fill=(232, 196, 119, 200))
    emblem(d, cx, int(h * 0.42), 78, color, seed) if not boss else None
    # 底部渐暗，不烘焙文字
    fade = Image.new("L", (1, h), 0)
    for y in range(h):
        t = max(0.0, (y - h * 0.78) / (h * 0.22))
        fade.putpixel((0, y), int(190 * t))
    dark = Image.new("RGBA", (w, h), (5, 7, 11, 255))
    img = Image.composite(dark, img.convert("RGBA"), fade.resize((w, h)))
    img = add_noise(img.convert("RGB"), 7)
    img.save(path, "PNG", optimize=True)


def scene(path, palette, w=1280, h=720, seed=0):
    """占位场景（B 批）：氛围色调 + 剪影 + 月轮，无文字、无边框、无 emoji。"""
    img = vgrad(w, h, palette[0], palette[1])
    img = radial(img, int(w * 0.5), int(h * 0.38), int(w * 0.45), palette[2], 0.9)
    silhouettes(img, [(4, 8, 12, 210), (6, 12, 18, 160), (8, 16, 22, 120)], horizon=0.7, count=12)
    d = ImageDraw.Draw(img, "RGBA")
    r = 160
    cx = w - 360
    d.ellipse([cx - r, 70, cx + r, 70 + 2 * r], outline=(*palette[2], 130), width=4)
    d.ellipse([cx - r + 20, 90, cx + r - 20, 90 + 2 * r - 20], fill=(*palette[2], 45))
    for k in range(9):
        x = 120 + k * 135
        d.polygon([(x, 0), (x + 34, 0), (x - 120, h), (x - 190, h)], fill=(*palette[2], 10))
    add_noise(img, 6)
    img.save(path, "WEBP", quality=84, method=4)


def main():
    force = "--force" in sys.argv[1:]
    for d in ("assets/cards", "assets/enemies", "assets/story"):
        os.makedirs(os.path.join(ROOT, d), exist_ok=True)
    made = skipped = 0

    def guard(rel):
        nonlocal skipped
        if rel in AI_DONE and not force:
            skipped += 1
            return False
        return True

    enemies = [
        ("tidehusk", (79, 168, 184), False, 1), ("oathwing", (200, 150, 90), False, 2),
        ("namescribe", (255, 120, 72), False, 3), ("tidepriest", (70, 190, 180), False, 4),
        ("oathshade", (150, 130, 210), False, 5),
        ("noctking_p1", (150, 120, 220), True, 6), ("noctking_p2", (255, 138, 60), True, 7), ("noctking_p3", (255, 70, 110), True, 8),
    ]
    for eid, col, boss, seed in enemies:
        rel = "assets/enemies/%s.png" % eid
        if guard(rel):
            portrait(os.path.join(ROOT, rel), col, boss=boss, seed=seed)
            made += 1

    cards = [
        ("shahen", "skill", 18, 1), ("yujin_bizhang", "skill", 20, 2), ("duanchao_yinran", "attack", 12, 3), ("buxi_bilei", "skill", 16, 4),
        ("shihuo_qiang", "attack", 30, 5), ("huichao_hufu", "skill", 190, 6), ("chaoluo_zhan", "attack", 195, 7), ("wangzuo_yuwen", "skill", 40, 8),
        ("nichaobu", "skill", 185, 9), ("shiyue_huixiang", "skill", 45, 10), ("huijin_xiji", "skill", 15, 11), ("bumie_yuhuo", "attack", 22, 12),
        ("canwang_caijue", "attack", 350, 13), ("chaoxia_diyu", "skill", 200, 14), ("poye_zhiren", "attack", 50, 15), ("zhongshi_bilei", "skill", 210, 16),
    ]
    for cid, kind, hue, seed in cards:
        rel = "assets/cards/%s.webp" % cid
        if guard(rel):
            card_art(cid, kind, hue, seed)
            made += 1

    scenes = [
        ("act3_interlude.webp", [(16, 34, 44), (4, 8, 12), (79, 168, 184)], 21),
        ("act3_landing.webp", [(18, 38, 46), (5, 8, 12), (92, 178, 190)], 22),
        ("act3_belltower.webp", [(36, 32, 46), (6, 8, 12), (190, 150, 230)], 23),
        ("act3_campfire.webp", [(40, 28, 20), (6, 8, 12), (255, 138, 60)], 24),
        ("side_vera.webp", [(28, 30, 48), (5, 8, 12), (188, 156, 230)], 25),
        ("side_knight.webp", [(44, 34, 26), (6, 8, 12), (232, 196, 119)], 26),
        ("side_morn.webp", [(22, 36, 38), (5, 8, 12), (140, 205, 190)], 27),
        ("side_wanderer.webp", [(14, 38, 48), (4, 8, 12), (79, 168, 184)], 28),
        ("end_rekindle.webp", [(64, 38, 22), (8, 10, 14), (255, 170, 90)], 29),
        ("end_break.webp", [(18, 40, 50), (4, 8, 12), (92, 178, 190)], 30),
        ("end_crown.webp", [(30, 22, 52), (4, 6, 10), (170, 130, 250)], 31),
        ("end_shore.webp", [(24, 48, 44), (5, 9, 12), (150, 232, 196)], 32),
    ]
    for fn, pal, seed in scenes:
        rel = "assets/story/%s" % fn
        if guard(rel):
            scene(os.path.join(ROOT, rel), pal, seed=seed)
            made += 1

    # 第四角色立绘为 A 批，已有 AI 版本；仅 --force 时重建占位
    rel = "assets/ash_wanderer.png"
    if guard(rel):
        portrait(os.path.join(ROOT, rel), (79, 168, 184), boss=False, seed=40)
        made += 1

    print("v3.0 placeholder assets generated: %d, skipped (AI redrawn): %d" % (made, skipped))


if __name__ == "__main__":
    main()