# -*- coding: utf-8 -*-
"""v3.5 技能特效体积图集离线烘焙工具（纯本地 Python + Pillow，无联网、无外部生图依赖）。

工艺：周期三维平滑值噪声 + 域扭曲团块密度场（metaball cluster + domain-warped fBm）
     + 有限差分法线光照与缝隙环境遮蔽（AO）+ 生命周期色温/透明度包络。
产物：
  game/assets/fx/skill-fx-blood.webp  5x5x128：血浆血雾爆裂 -> 猩红血团翻涌 -> 暗红血雾沉降
  game/assets/fx/skill-fx-arcane.webp 5x5x128：能量白炽闪核 -> 银灰冷调翻涌烟云 -> 冷烟丝缕消散
重跑：python scripts/bake-skill-fx.py
"""
import math
import os
import random
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.normpath(os.path.join(HERE, '..', 'assets', 'fx'))

V = 64
MASK = V - 1


def build_noise(seed):
    rng = random.Random(seed)
    data = [rng.random() for _ in range(V * V * V)]
    # 一轮 3D 邻域平滑消除高频锯齿，随后做 min-max 归一化恢复满幅对比（避免方差衰减导致湍流失效）
    src = data[:]
    for z in range(V):
        zm, zp = ((z - 1) & MASK) * V * V, ((z + 1) & MASK) * V * V
        zc = z * V * V
        for y in range(V):
            ym, yp = ((y - 1) & MASK) * V, ((y + 1) & MASK) * V
            yc = y * V
            base = zc + yc
            for x in range(V):
                xm, xp = (x - 1) & MASK, (x + 1) & MASK
                data[base + x] = (
                    src[base + x] * 2.0
                    + src[base + xm] + src[base + xp]
                    + src[zc + ym + x] + src[zc + yp + x]
                    + src[zm + yc + x] + src[zp + yc + x]
                ) / 8.0
    lo, hi = min(data), max(data)
    span = (hi - lo) or 1.0
    return [(v - lo) / span for v in data]


NOISE = build_noise(20261225)


def noise3(x, y, z):
    ix = int(x) if x >= 0 else int(x) - 1
    iy = int(y) if y >= 0 else int(y) - 1
    iz = int(z) if z >= 0 else int(z) - 1
    fx = x - ix
    fy = y - iy
    fz = z - iz
    ux = fx * fx * (3.0 - 2.0 * fx)
    uy = fy * fy * (3.0 - 2.0 * fy)
    uz = fz * fz * (3.0 - 2.0 * fz)
    x0 = ix & MASK
    x1 = (ix + 1) & MASK
    y0 = (iy & MASK) * V
    y1 = ((iy + 1) & MASK) * V
    z0 = (iz & MASK) * V * V
    z1 = ((iz + 1) & MASK) * V * V
    n = NOISE
    c000 = n[z0 + y0 + x0]
    c100 = n[z0 + y0 + x1]
    c010 = n[z0 + y1 + x0]
    c110 = n[z0 + y1 + x1]
    c001 = n[z1 + y0 + x0]
    c101 = n[z1 + y0 + x1]
    c011 = n[z1 + y1 + x0]
    c111 = n[z1 + y1 + x1]
    a = c000 + (c100 - c000) * ux
    b = c010 + (c110 - c010) * ux
    c = c001 + (c101 - c001) * ux
    d = c011 + (c111 - c011) * ux
    return (a + (b - a) * uy) * (1.0 - uz) + (c + (d - c) * uy) * uz


def fbm(x, y, z):
    return noise3(x, y, z) * 0.62 + noise3(x * 2.13 + 11.7, y * 2.13 + 5.3, z * 2.13 + 9.1) * 0.38


def clamp(v, lo=0.0, hi=1.0):
    return lo if v < lo else (hi if v > hi else v)


def smooth(a, b, x):
    t = clamp((x - a) / (b - a))
    return t * t * (3.0 - 2.0 * t)


def mix(a, b, t):
    t = clamp(t)
    return a + (b - a) * t


def mix_rgb(c1, c2, t):
    return (mix(c1[0], c2[0], t), mix(c1[1], c2[1], t), mix(c1[2], c2[2], t))


# 12 个不对称主膨胀团 (px, py, 相对半径, 浮力系数, 外扩偏向)：模拟顶部火舌翘卷、两翼外扩、底部宽厚的体积云团
PUFFS = [
    (0.02, 0.08, 1.02, 0.85, 1.0),
    (-0.34, 0.12, 0.78, 0.75, 1.12),
    (0.40, 0.05, 0.82, 0.85, 1.10),
    (-0.14, -0.30, 0.80, 1.55, 1.0),
    (0.22, -0.36, 0.72, 1.85, 1.05),
    (-0.42, -0.26, 0.58, 1.70, 1.12),
    (0.46, -0.18, 0.60, 1.50, 1.18),
    (-0.64, 0.02, 0.48, 1.05, 1.26),
    (0.66, -0.04, 0.50, 1.15, 1.24),
    (-0.24, 0.36, 0.58, 0.35, 1.22),
    (0.26, 0.34, 0.56, 0.40, 1.22),
    (0.06, -0.62, 0.48, 2.50, 1.0),
]

# 光源：左上前侧（法线朝 -y 上方与 -x 左侧为受光面，+z 朝向镜头）
LX, LY, LZ = -0.44, -0.62, 0.65
LN = math.sqrt(LX * LX + LY * LY + LZ * LZ)
LX, LY, LZ = LX / LN, LY / LN, LZ / LN


def render_frame(size, t, kind):
    """生成单帧 RGBA 像素列表（row-major，长度 size*size）。"""
    is_blood = kind == 'blood'
    # 膨胀与分离曲线：前 15% 极速膨胀，中期团块向外漂移分离成独立烟团，后期稀散成烟丝
    grow = 0.36 + 0.88 * (1.0 - (1.0 - min(1.0, t * 1.8)) ** 2.6) + 0.16 * t
    spread = 0.24 + 1.48 * (1.0 - (1.0 - min(1.0, t)) ** 1.7)
    th = (0.30 if is_blood else 0.28) + (0.68 if is_blood else 0.72) * smooth(0.14, 1.0, t)
    alpha_env = (1.0 - 0.38 * smooth(0.25, 0.72, t)) * (1.0 - smooth(0.66, 1.0, t))
    warp_amp = (0.13 + 0.20 * t) if is_blood else (0.12 + 0.24 * t)
    noise_freq = 2.6 + 1.3 * t
    rise = 0.55 * t ** 1.6
    seed = (11.3 if is_blood else 47.7)

    # 预计算当前帧每个团块中心与半径
    puffs = []
    for idx, (px, py, pr, buoy, sp) in enumerate(PUFFS):
        drift = 0.86 + (idx % 4) * 0.11  # 每个团块外扩速度略有差异，避免同步缩成圆
        cx = px * spread * sp * drift
        cy = py * spread * drift - buoy * t ** 1.6 * 0.44 + 0.06
        r = pr * grow * (1.0 - 0.34 * smooth(0.38, 1.0, t))
        inv_r2 = 1.0 / max(0.001, r * r)
        puffs.append((cx, cy, inv_r2, idx))

    F = [0.0] * (size * size)
    Q = [0.0] * (size * size)  # 内部厚度 / 炽热芯强度
    inv_half = 2.35 / size  # 像素步长（映射到 [-1.17, 1.17]，给外扩烟云留足透明边距）

    for j in range(size):
        v = (j + 0.5) * inv_half - 1.175 + 0.06
        row = j * size
        for i in range(size):
            u = (i + 0.5) * inv_half - 1.175
            # 域扭曲：两层不同频率的三维湍流，让边界像翻滚的花椰菜云团
            nx = u * noise_freq + seed
            ny = v * noise_freq - t * 2.8
            nz = t * 3.6 + seed
            w1 = fbm(nx, ny, nz) - 0.5
            w2 = fbm(nx * 1.7 + 19.1, ny * 1.7 - 4.7, nz + 31.7) - 0.5
            wx = u + (w1 * 1.3 + w2 * 0.7) * 2.0 * warp_amp
            wy = v + (w2 * 1.3 - w1 * 0.6) * 2.0 * warp_amp

            h = 0.0
            for cx, cy, inv_r2, _ in puffs:
                dx = wx - cx
                dy = wy - cy
                q = (dx * dx + dy * dy) * inv_r2
                if q < 1.0:
                    # C1 连续球冠 (1-q)^1.65：中心圆润、边界斜率为零，不产生交界硬折线
                    k = 1.0 - q
                    h += k * k * math.sqrt(k)
            # 高度方向三维湍流：团块表面自身鼓出细小云朵花椰菜包
            detail = fbm(u * (noise_freq * 1.75) - seed, (v - rise) * (noise_freq * 1.75) + seed, nz * 1.2 + h * 0.5)
            field0 = h * 1.15 - th + (detail - 0.5) * (0.95 + 1.15 * t)
            # 单格径向柔和保护罩：保证任何膨胀阶段的烟云都在到达 tile 边缘前平滑消散为零，绝不出现直边裁切
            guard_r = math.hypot(u, (v - 0.02) * 1.04)
            guard = 1.0 - smooth(0.86, 1.38, guard_r)
            field = field0 * (0.25 + 0.75 * guard) - (1.0 - guard) * 2.2

            # 前段径向喷溅指状流（柔和包络，不做硬折线）
            if t < 0.30:
                a = math.atan2(v + 0.05, u)
                lobes = max(0.0, math.cos(a * (9 if is_blood else 7) + seed + 0.4 * math.sin(a * 3))) ** 6
                r = math.hypot(u, v)
                spike_wave = lobes * max(0.0, 1.0 - r / (0.50 + 1.6 * t)) ** 1.5 * (1.0 - t / 0.30)
                field += spike_wave * 0.75

            idx = row + i
            F[idx] = field
            # 炽热/亮核厚度：中心高、随时间快速冷却
            r2 = u * u + (v + 0.02) * (v + 0.02)
            hot_center = math.exp(-r2 / (0.10 + 0.26 * t)) * (1.0 - smooth(0.04, 0.30 if is_blood else 0.22, t))
            Q[idx] = clamp(field * 0.45 + hot_center)

    out = [(0, 0, 0, 0)] * (size * size)
    LSCALE = 3.2 if is_blood else 2.8
    for j in range(size):
        row = j * size
        up = row - size if j > 0 else row
        dn = row + size if j < size - 1 else row
        for i in range(size):
            f = F[row + i]
            cov = smooth(0.0, 0.36, f)
            if cov <= 0.002:
                continue
            fl = F[row + (i - 1 if i > 0 else i)]
            fr = F[row + (i + 1 if i < size - 1 else i)]
            fu = F[up + i]
            fd = F[dn + i]
            nx = (fl - fr) * LSCALE
            ny = (fu - fd) * LSCALE
            nz = 0.85
            nl = math.sqrt(nx * nx + ny * ny + nz * nz)
            diff = clamp((nx * LX + ny * LY + nz * LZ) / nl, 0.0, 1.0)
            ao = smooth(0.0, 1.05, f)  # 深缝隙遮蔽
            shade = clamp((diff * 0.78 + nz * 0.22) * (0.32 + 0.68 * ao))
            spec = (shade ** 2.4) * (0.35 + 0.65 * ao)
            q = Q[row + i]

            if is_blood:
                # 血：亮绯红受光面 + 深牛血暗部 + 暗红沉降血雾（避免发灰发粉）
                smoke_t = smooth(0.34, 0.80, t)
                hi_early = mix_rgb((255, 196, 202), (255, 98, 114), smooth(0.04, 0.32, t))
                hi_col = mix_rgb(hi_early, (186, 76, 92), smoke_t)
                mid_early = mix_rgb((232, 24, 52), (176, 10, 34), smooth(0.04, 0.42, t))
                mid_col = mix_rgb(mid_early, (94, 14, 26), smoke_t)
                deep_col = mix_rgb((72, 3, 14), (26, 3, 8), smooth(0.2, 0.8, t))
                body = mix_rgb(deep_col, mid_col, smooth(0.05, 0.72, shade))
                body = mix_rgb(body, hi_col, spec * (1.0 - 0.48 * smoke_t))
                # 中心炽亮闪核（前 3 帧亮白，迅速转为鲜红血浆）
                flash = clamp(q * 1.6) * (1.0 - smooth(0.0, 0.20, t))
                col = mix_rgb(body, (255, 224, 214), flash)
                alpha = cov * alpha_env * (0.95 + 0.05 * ao)
            else:
                # 银灰能量烟云：亮白高光、银灰中调、深靛紫阴影（百搭彩色垫底光）
                smoke_t = smooth(0.30, 0.80, t)
                hi_col = mix_rgb((255, 255, 255), (218, 228, 246), smoke_t)
                mid_col = mix_rgb((168, 186, 214), (128, 136, 160), smoke_t)
                deep_col = mix_rgb((38, 36, 64), (44, 48, 66), smoke_t)
                body = mix_rgb(deep_col, mid_col, smooth(0.05, 0.72, shade))
                body = mix_rgb(body, hi_col, spec * 1.15)
                flash = clamp(q * 1.5) * (1.0 - smooth(0.0, 0.16, t))
                col = mix_rgb(body, (230, 250, 255), flash)
                alpha = cov * alpha_env * (0.96 + 0.04 * ao)

            out[row + i] = (int(clamp(col[0], 0, 255)), int(clamp(col[1], 0, 255)), int(clamp(col[2], 0, 255)), int(clamp(alpha, 0.0, 1.0) * 255))
    return out


def bake(kind, filename):
    size, cols, rows = 128, 5, 5
    sheet = Image.new('RGBA', (size * cols, size * rows), (0, 0, 0, 0))
    for idx in range(cols * rows):
        t = idx / (cols * rows - 1)
        px = render_frame(size, t, kind)
        im = Image.new('RGBA', (size, size))
        im.putdata(px)
        sheet.paste(im, ((idx % cols) * size, (idx // cols) * size))
        print('  %s frame %02d/24 t=%.2f' % (kind, idx, t), flush=True)
    path = os.path.join(OUT_DIR, filename)
    sheet.save(path, 'WEBP', quality=88, method=6)
    print('saved %s (%d bytes)' % (path, os.path.getsize(path)), flush=True)


if __name__ == '__main__':
    os.makedirs(OUT_DIR, exist_ok=True)
    bake('blood', 'skill-fx-blood.webp')
    bake('arcane', 'skill-fx-arcane.webp')
