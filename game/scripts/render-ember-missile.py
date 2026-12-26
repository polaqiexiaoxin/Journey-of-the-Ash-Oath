"""Bake the Ember Bolt's original RGBA atlases (numpy + Pillow, no input art).

Run: python scripts/render-ember-missile.py
Core: 12 yaw angles in six columns; the cool rows precede the hot rows.
Impact: 25 frames in a 5 × 5 atlas, with the point of contact at (112, 144).
"""

from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter


OUT = Path(__file__).resolve().parents[1] / 'assets' / 'fx'
ROCK, BURST, FRAMES = 96, 224, 25


def smooth(lo, hi, a):
    a = np.clip((a - lo) / (hi - lo), 0, 1)
    return a * a * (3 - 2 * a)


def texture(x, y, z):
    # Banded, directionally varied strata; the coordinates rotate with the stone.
    return (np.sin(14*x - 9*y + 8*z) + .58*np.sin(29*y + 24*z + 6*x)
            + .35*np.sin(57*x - 33*y - 30*z) + .19*np.sin(93*x + 123*y - 62*z)) / 2.12


def rgb(r, g, b):
    return np.array([r, g, b], dtype=np.float32) / 255


def rgba(color, alpha):
    data = np.concatenate((np.clip(color, 0, 1), np.clip(alpha, 0, 1)[..., None]), axis=-1)
    return Image.fromarray(np.uint8(data * 255 + .5))


def ramp(a, stops, colors):
    return np.stack([np.interp(a, stops, colors[:, channel]) for channel in range(3)], axis=-1).astype(np.float32)


def lava_tiles():
    rng = np.random.default_rng(216)
    phi = np.arange(22) * 2.39996 + rng.uniform(-.22, .22, 22)
    sy = np.linspace(-.94, .94, 22) + rng.uniform(-.05, .05, 22)
    seeds = np.stack((np.cos(phi)*np.sqrt(1-sy*sy), sy, np.sin(phi)*np.sqrt(1-sy*sy)))
    facets = rng.uniform(-.13, .15, len(sy))
    py, px = np.mgrid[:ROCK, :ROCK].astype(np.float32)
    x, y = (px - 48) / 29, (46 - py) / 29
    theta = np.arctan2(y, x)
    cold_rock, warm_rock = rgb(54, 46, 56), rgb(83, 55, 50)
    heat_stops = np.stack((rgb(82, 14, 5), rgb(215, 41, 5), rgb(255, 126, 22), rgb(255, 213, 100), rgb(255, 243, 182)))
    atlas = Image.new('RGBA', (6*ROCK, 4*ROCK))
    for i in range(12):
        a = i * np.pi / 6
        rim = .96 + .085*np.sin(4*theta+a) + .054*np.sin(7*theta-a*2) + .028*np.sin(13*theta+a*3)
        radial = np.hypot(x*.92, y*1.12) / rim
        stone = 1 - smooth(.98, 1.035, radial)
        z = np.sqrt(np.maximum(0, 1-radial**2))
        sx = x*.92*np.cos(a) + z*np.sin(a)
        sz = z*np.cos(a) - x*.92*np.sin(a)
        sy0 = y*1.12
        grain = texture(sx, sy0, sz)
        warped = np.stack((sx+.14*texture(sy0, sz, sx), sy0+.13*texture(sz, sx, sy0), sz+.16*grain), axis=-1)
        dots = warped @ seeds
        gap = -np.diff(np.partition(dots, -2, axis=-1)[..., -2:][..., ::-1], axis=-1)[..., 0]
        light = np.clip(.38+.58*z-.27*x+.34*y+.28*grain+facets[dots.argmax(axis=-1)], .19, 1.4)
        grit = .11 * np.maximum(0, texture(4*sx, 4*sy0, 4*sz))
        stone_light = (light*(.66+.29*smooth(.008, .105, gap)) + grit)[..., None]
        anchor = .54+.46*np.sin(5.9*sx + 4.2*sy0 - 3.3*sz + 1.1*grain)
        roots = np.exp(-gap / (.024+.017*anchor))
        channels = np.exp(-((gap/(.009+.013*anchor))**1.35))
        cold = stone_light*cold_rock + (roots*(.19+.35*anchor))[..., None]*rgb(116, 24, 6)
        hot = stone_light*warm_rock + (roots*(.35+.36*anchor))[..., None]*rgb(169, 36, 7)
        hot += channels[..., None]*ramp(.27+.65*anchor, [0,.28,.57,.82,1], heat_stops)
        # Flames wrap only a few sides of the contour and curl back into the wake.
        spin = .53*np.sin(3*theta-2*a) + .29*np.sin(7*theta+a) + .18*np.sin(12*theta+3*a)
        fringe = np.maximum(0, spin + .24) * (.3 + .7*smooth(-.65, .6, -x+.5*y))
        tongue = smooth(.91, 1.05, radial) * (1 - smooth(1.04+.23*fringe, 1.12+.33*fringe, radial))
        tongue *= smooth(.14, .67, fringe)
        fire = ramp(np.clip(1-(radial-1)*3.5, .12, .95), [0,.28,.57,.82,1], heat_stops)
        plate = rgba(cold, stone)
        lit = rgba(fire, tongue*.86)
        lit.alpha_composite(rgba(hot, stone))
        atlas.paste(plate, ((i%6)*ROCK, (i//6)*ROCK))
        atlas.paste(lit, ((i%6)*ROCK, (2+i//6)*ROCK))
    return atlas


def noise(x, y, z, freq, seed):
    """Smooth periodic 3D value noise; shape is inferred by broadcasting x/y/z."""
    rng = np.random.default_rng(seed)
    grid = rng.uniform(-1, 1, (64, 64, 64)).astype(np.float32)
    pos = [p*freq+32 for p in (x,y,z)]
    ijk = [np.floor(p).astype(np.int32) for p in pos]
    a, b, c = [smooth(0, 1, p-j).astype(np.float32) for p,j in zip(pos,ijk)]
    i,j,k = ijk
    def xy(dz):
        near = grid[i%64,j%64,(k+dz)%64]*(1-a) + grid[(i+1)%64,j%64,(k+dz)%64]*a
        far = grid[i%64,(j+1)%64,(k+dz)%64]*(1-a) + grid[(i+1)%64,(j+1)%64,(k+dz)%64]*a
        return near*(1-b)+far*b
    return xy(0)*(1-c)+xy(1)*c


def impact_tiles():
    # Ray march an expanding, turbulent fuel cloud. Temperature falls before the
    # expanding volume does, so the same folds cool into soot instead of crossfading
    # to a different ring/smoke sprite. Screen Y grows upward in the volume.
    x = ((np.arange(BURST, dtype=np.float32) - 112) / 75)[None, None, :]
    y = ((144 - np.arange(BURST, dtype=np.float32)) / 75)[None, :, None]
    z = np.linspace(1.07, -1.07, 42, dtype=np.float32)[:, None, None]
    low = noise(x,y,z,3.7,198)
    mid = noise(x,y,z,9.4,513)
    fine = noise(x,y,z,21.5,796)
    warp_z = noise(x,y,z,5.3,901)
    py,px = np.mgrid[:BURST,:BURST]
    safe_edge = smooth(1, 9, np.minimum.reduce([px,py,BURST-1-px,BURST-1-py]))
    heat_colors = np.stack([rgb(73, 39, 39), rgb(119, 35, 19), rgb(224, 42, 5), rgb(255, 108, 12), rgb(255, 192, 57), rgb(255, 231, 146), rgb(255, 247, 209)])
    atlas = Image.new('RGBA', (5*BURST, 5*BURST))
    # Endpoint, radii and stagger; these define a rising asymmetric silhouette.
    lobes = [(-.52,.06,.13,.44,.30,.36,0), (-.42,.39,.12,.38,.42,.34,.03),
             (-.28,.76,-.03,.34,.49,.36,.054), (.10,.83,.03,.38,.50,.38,0),
             (.46,.63,.06,.39,.41,.38,.057), (.64,.21,.01,.37,.33,.30,.024),
             (.12,.35,.37,.44,.40,.22,0), (-.13,.26,-.33,.52,.40,.29,0),
             (.32,-.08,.04,.48,.29,.37,.063), (-.31,-.16,.22,.42,.25,.32,.088)]
    for i in range(FRAMES):
        t = i / (FRAMES - 1)
        k = np.roll(low, -round(28*t), axis=1)
        detail = np.roll(mid, -round(44*t), axis=1)
        grit = np.roll(fine, -round(61*t), axis=1)
        wx = x + (.13+.15*t)*k + .068*detail
        wy = y + (.13+.13*t)*np.roll(k, 19, axis=2) + .055*grit
        wz = z + .19*np.roll(warp_z, -round(t*24), axis=1) + .04*detail
        volume = np.zeros_like(low)
        crest = np.zeros_like(low)
        for j, (cx,cy,cz,rx,ry,rz,delay) in enumerate(lobes):
            age = max(0, t-delay)
            spread = 1-np.exp(-6.8*age)
            swell = .16+.86*spread
            float_up = .17*smooth(.17, 1, t)
            dd = (((wx-cx*spread)/(rx*swell))**2 + ((wy-cy*spread-float_up)/(ry*swell))**2
                  + ((wz-cz*spread)/(rz*swell))**2)
            puff = np.maximum(0, 1 - .87*dd)*(1 if j in (0,3,6,7) else smooth(0,.11,age))
            volume += puff
            np.maximum(crest, puff, out=crest)
        body = (.77*crest+.24*volume)
        edge = .27*k + .20*detail+.10*grit
        density = np.maximum(0,body + edge*np.minimum(1,2*body) - .055)**1.20
        # Light the billows from above-left. Warm fissures between dark folds cool first.
        light = np.clip(.54+1.2*(density - np.roll(density, (-4,4,4), axis=(0,1,2)))+.12*detail, .22,1.15)
        temp = 1 - smooth(.19,.82,t)
        ignition = np.clip(.44+.56*body+.46*k-.27*detail-.069*y,0,1.25)*temp
        ignition += .24*np.exp(-6*(x*x+.65*(y-.16)**2+.4*z*z))*temp
        flame = ramp(ignition,[0,.15,.32,.48,.64,.85,1.15],heat_colors)
        coal = rgb(61,52,59)+(rgb(164,148,131)-rgb(61,52,59))*light[...,None]
        warm = smooth(.14,.61,ignition)[...,None]
        source = coal*(1-warm) + flame*warm

        # Front-to-back absorption/emission through the overlapping billows.
        opacity = 1-np.exp(-.29*density)
        transmitted = np.cumprod(1-opacity, axis=0)
        weights = opacity.copy()
        weights[1:] *= transmitted[:-1]
        alpha = 1-transmitted[-1]
        color = np.sum(weights[...,None]*source, axis=0) / np.maximum(.0001,alpha[...,None])
        fade = 1-smooth(.66,1,t)
        picture = impact_light(t)
        picture.alpha_composite(rgba(color, alpha*fade))
        picture.alpha_composite(sparks(t))
        picture.putalpha(Image.fromarray(np.uint8(np.asarray(picture.getchannel('A'))*safe_edge+.5)))
        atlas.paste(picture, ((i%5)*BURST,(i//5)*BURST))
    return atlas


def impact_light(t):
    y,x = np.mgrid[:BURST,:BURST].astype(np.float32)
    spread = 10 + 29*smooth(0,.32,t)
    haze = np.exp(-((x-112)**2+(y-137)**2*.9)/(2*spread**2))
    glow = haze * (.52*(1-smooth(.055,.34,t)) + .32*(1-smooth(.20,.61,t)))
    lens = np.exp(-((x-112)**2+(y-144)**2)/(2*(4+11*smooth(0,.12,t))**2))
    color = np.broadcast_to(rgb(247, 81, 13),(BURST,BURST,3))
    plate = rgba(color, glow)
    plate.alpha_composite(rgba(np.broadcast_to(rgb(255,215,124),color.shape),lens*(1-smooth(.04,.20,t))))
    return plate


def sparks(t):
    # A few longer jets launch first, followed by the smaller incandescent chips.
    glow = Image.new('L',(BURST,BURST))
    tips = Image.new('RGBA',(BURST,BURST))
    gd, td = ImageDraw.Draw(glow), ImageDraw.Draw(tips)
    rng = np.random.default_rng(431)
    for i in range(18):
        major = i < 4
        a = [-1.08,-.54,-.12,.66][i] if major else rng.uniform(-1.34,1.34)
        speed = [132,153,192,147][i] if major else rng.uniform(78,160)
        lateral = rng.uniform(-19,19)
        delay = rng.uniform(.025,.14)
        life = rng.uniform(.23,.48) if major else rng.uniform(.16,.51)
        age = t-delay
        if not 0 <= age < life:
            continue
        alpha = int(250*smooth(0,.055,age)*(1-smooth(life*.53,life,age)))
        length = (20 if major else 4.0)*(1-smooth(life*.35,life,age)*.75)*smooth(0,.1,age)
        thrust = speed*(age+.42*(1-np.exp(-5*age)))
        x = 112 + lateral*.35 + np.sin(a)*thrust
        y = 144 - np.cos(a)*thrust + 78*age*age
        stem = (x-np.sin(a)*length, y+np.cos(a)*length, x, y)
        gd.line(stem, fill=alpha, width=7 if major else 3)
        td.line(stem, fill=(255,154,34,alpha), width=3 if major else 1)
        td.line((x-np.sin(a)*length*.68,y+np.cos(a)*length*.68,x,y), fill=(255,229,158,alpha), width=1)
    softened = Image.new('RGBA', (BURST, BURST), (252,90,11,0))
    softened.putalpha(glow.filter(ImageFilter.GaussianBlur(2.4)))
    softened.alpha_composite(tips)
    return softened


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    for name, make in [('ember-missile-core.webp', lava_tiles), ('ember-missile-impact.webp', impact_tiles)]:
        target = OUT / name
        make().save(target, format='WEBP', quality=88, alpha_quality=90, method=6)
        print(f'{name}: {target.stat().st_size:,} bytes', flush=True)
