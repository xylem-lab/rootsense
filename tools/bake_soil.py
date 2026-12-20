"""Bake the soil texture for the sides of the descent blocks.
One profile, surface at the top: root mat, dark topsoil, red Kenyan subsoil,
gravelly murram, weathered rock. A thin block shows only the top of it; the field block, the
thickest, shows all the way down. Pillow only.
Usage: python3 tools/bake_soil.py <site dir>"""
import math, random, sys
from PIL import Image, ImageChops, ImageDraw, ImageFilter
site = sys.argv[1]
random.seed(11)
W, H = 2400, 640

def smooth_walk(n, step, span):
    v, out = 0.0, []
    for _ in range(n):
        v = max(-span, min(span, v + random.uniform(-step, step)))
        out.append(v)
    k = 40
    return [sum(out[max(0, i - k):i + k]) / len(out[max(0, i - k):i + k]) for i in range(n)]

# horizons: (top as fraction of depth, colour)
HOR = [(0.00, (58, 50, 30)), (0.035, (66, 40, 26)), (0.20, (92, 46, 28)), (0.30, (132, 58, 32)),
       (0.52, (148, 72, 40)), (0.62, (160, 104, 62)), (0.78, (118, 96, 78)), (1.00, (92, 78, 66))]
waves = [smooth_walk(W, 0.004, 0.025) for _ in HOR]
def colour_at(x, y):
    f = y / H
    for i in range(1, len(HOR)):
        top = HOR[i][0] + waves[i][x]
        if f <= top or i == len(HOR) - 1:
            a, b = HOR[i - 1], HOR[i]
            t0 = a[0] + waves[i - 1][x]
            t = max(0.0, min(1.0, (f - t0) / max(1e-3, top - t0)))
            t = t * t * (3 - 2 * t)
            return tuple(int(a[1][k] + (b[1][k] - a[1][k]) * t) for k in range(3))
base = Image.new("RGB", (W, H))
base.putdata([colour_at(x, y) for y in range(H) for x in range(W)])

def noise(scale, sigma=60):
    n = Image.effect_noise((max(2, W // scale), max(2, H // scale)), sigma)
    return n.resize((W, H), Image.BICUBIC)
grain = ImageChops.add(ImageChops.add(noise(1, 40), noise(4, 50), 2.0), noise(24, 70), 1.5)
grain = Image.merge("RGB", [grain] * 3)
img = Image.blend(base, ImageChops.overlay(base, grain), 0.32)
mottle = Image.merge("RGB", [noise(60, 90)] * 3)
img = Image.blend(img, ImageChops.soft_light(img, mottle), 0.22)
d = ImageDraw.Draw(img, "RGBA")

# roots from the surface
for _ in range(70):
    x, y = random.uniform(0, W), random.uniform(0, 12)
    ang, w = math.pi / 2 + random.uniform(-0.4, 0.4), random.uniform(1.5, 4)
    for _s in range(int(random.uniform(30, 120))):
        nx, ny = x + math.cos(ang) * 3, y + math.sin(ang) * 3
        d.line([(x, y), (nx, ny)], fill=(40, 28, 18, 200), width=max(1, int(w)))
        x, y, ang, w = nx, ny, ang + random.uniform(-0.25, 0.25), w * 0.985
        if random.random() < 0.02:
            ang += random.choice([-0.7, 0.7])
# grass at the lip
for _ in range(900):
    x = random.uniform(0, W)
    d.line([(x, 0), (x + random.uniform(-3, 3), random.uniform(3, 10))], fill=(78, 92, 44, 220), width=1)

def pebble(cx, cy, r, tone):
    rx, ry = r * random.uniform(0.8, 1.4), r * random.uniform(0.55, 0.95)
    d.ellipse([cx - rx + 2, cy - ry + 3, cx + rx + 2, cy + ry + 3], fill=(20, 12, 8, 110))
    d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=tone + (255,))
    d.ellipse([cx - rx * .55, cy - ry * .75, cx + rx * .1, cy - ry * .1], fill=(255, 245, 225, 55))
    d.ellipse([cx - rx * .2, cy + ry * .1, cx + rx * .9, cy + ry * .9], fill=(0, 0, 0, 45))
for _ in range(1400):
    y = H * (random.random() ** 0.6)
    f = y / H
    r = 1 + 9 * f ** 1.6 * random.random() + (2 if f > 0.6 else 0)
    tone = random.choice([(150, 120, 92), (120, 98, 80), (176, 150, 118), (98, 82, 70), (188, 120, 72)])
    pebble(random.uniform(0, W), y, r, tone)
# burrows and pores
for _ in range(500):
    x, y = random.uniform(0, W), random.uniform(10, H * 0.6)
    r = random.uniform(1, 3)
    d.ellipse([x - r, y - r, x + r, y + r], fill=(30, 18, 12, 150))

BONE, BONE_D = (222, 208, 176, 255), (150, 132, 102, 255)
def bone(p, q, w):
    d.line([p, q], fill=BONE_D, width=w + 3)
    d.line([p, q], fill=BONE, width=w)
    for c in (p, q):
        d.ellipse([c[0] - w * .9, c[1] - w * .9, c[0] + w * .9, c[1] + w * .9], fill=BONE, outline=BONE_D)

def skeleton(cx, cy, s):
    """a small antelope, lying on its side"""
    spine = [(cx + i * 15 * s, cy + math.sin(i / 3.2) * 8 * s) for i in range(18)]
    for i, (x, y) in enumerate(spine):
        rw, rh = 6 * s, 5 * s
        d.ellipse([x - rw, y - rh, x + rw, y + rh], fill=BONE, outline=BONE_D, width=2)
        if 3 <= i <= 11:   # ribs
            d.arc([x - 22 * s, y - 2 * s, x + 14 * s, y + 52 * s], 200, 330, fill=BONE_D, width=int(5 * s))
            d.arc([x - 22 * s, y - 2 * s, x + 14 * s, y + 52 * s], 200, 330, fill=BONE, width=int(3 * s))
    hx, hy = spine[0][0] - 30 * s, spine[0][1] - 10 * s     # skull
    d.polygon([(hx + 26 * s, hy - 12 * s), (hx - 34 * s, hy + 2 * s), (hx - 40 * s, hy + 12 * s), (hx + 24 * s, hy + 18 * s)], fill=BONE, outline=BONE_D)
    d.ellipse([hx + 2 * s, hy - 16 * s, hx + 34 * s, hy + 18 * s], fill=BONE, outline=BONE_D, width=2)
    d.ellipse([hx + 8 * s, hy - 6 * s, hx + 18 * s, hy + 4 * s], fill=(40, 26, 18, 255))
    d.line([(hx + 20 * s, hy - 14 * s), (hx + 52 * s, hy - 46 * s)], fill=BONE_D, width=int(7 * s))   # horn
    d.line([(hx + 20 * s, hy - 14 * s), (hx + 52 * s, hy - 46 * s)], fill=BONE, width=int(5 * s))
    px, py = spine[-3]                                                       # pelvis
    d.ellipse([px - 18 * s, py - 14 * s, px + 18 * s, py + 16 * s], fill=BONE, outline=BONE_D, width=2)
    for (ox, oy) in [(spine[4][0], spine[4][1]), (spine[5][0] + 10 * s, spine[5][1]), (px, py), (px + 12 * s, py)]:
        k = (ox + 10 * s, oy + 40 * s)
        bone((ox, oy + 18 * s), k, int(5 * s))
        bone(k, (k[0] + random.uniform(-30, 30) * s, k[1] + 46 * s), int(4 * s))
    for _ in range(6):   # scattered fragments
        fx, fy = cx + random.uniform(-60, 320) * s, cy + random.uniform(40, 110) * s
        bone((fx, fy), (fx + random.uniform(-20, 20) * s, fy + random.uniform(-8, 8) * s), int(3 * s))

def ammonite(cx, cy, R):
    d.ellipse([cx - R, cy - R, cx + R, cy + R], fill=(196, 178, 146, 255), outline=(120, 104, 80, 255), width=3)
    pts = []
    for i in range(400):
        t = i / 400 * 4.2 * math.pi
        r = R * math.exp(-0.14 * t)
        pts.append((cx + r * math.cos(t), cy + r * math.sin(t)))
    d.line(pts, fill=(110, 94, 70, 255), width=3)
    for i in range(0, 400, 9):
        t = i / 400 * 4.2 * math.pi
        r1, r2 = R * math.exp(-0.14 * t), R * math.exp(-0.14 * (t + 2 * math.pi))
        d.line([(cx + r1 * math.cos(t), cy + r1 * math.sin(t)), (cx + r2 * math.cos(t), cy + r2 * math.sin(t))], fill=(150, 132, 104, 255), width=2)

def fish(cx, cy, L):
    d.line([(cx, cy), (cx + L, cy)], fill=BONE_D, width=5)
    d.line([(cx, cy), (cx + L, cy)], fill=BONE, width=3)
    for i in range(1, 16):
        x = cx + i * L / 17
        h = math.sin(i / 16 * math.pi) * L * 0.22
        d.line([(x, cy - h), (x + 6, cy), (x, cy + h)], fill=BONE, width=2)
    d.polygon([(cx - 4, cy), (cx - 26, cy - 14), (cx - 30, cy + 10)], fill=BONE, outline=BONE_D)
    d.polygon([(cx + L, cy), (cx + L + 26, cy - 18), (cx + L + 26, cy + 18)], fill=BONE, outline=BONE_D)


img = img.filter(ImageFilter.GaussianBlur(0.7))
# fold the grain back over everything so the bones sit IN the soil
img = Image.blend(img, ImageChops.overlay(img, grain), 0.15)
# a shadow just under the surface lip
shade = Image.new("L", (W, H), 0)
sd = ImageDraw.Draw(shade)
for y in range(60):
    sd.line([(0, y), (W, y)], fill=int(90 * (1 - y / 60) ** 2))
img = Image.composite(Image.new("RGB", (W, H), (0, 0, 0)), img, shade)
img = img.filter(ImageFilter.UnsharpMask(1.2, 60, 2))
out = f"{site}/img/soil"
img.save(out + "-s.jpg", quality=84, optimize=True)                           # surface at top
img.transpose(Image.FLIP_TOP_BOTTOM).save(out + "-n.jpg", quality=84, optimize=True)  # surface at bottom
img.transpose(Image.ROTATE_90).transpose(Image.FLIP_LEFT_RIGHT).save(out + "-e.jpg", quality=84, optimize=True)  # surface at left
img.transpose(Image.ROTATE_270).transpose(Image.FLIP_LEFT_RIGHT).save(out + "-w.jpg", quality=84, optimize=True)  # surface at right
img.resize((1200, 320)).save("/private/tmp/claude-501/s/741179906499/scratchpad/soil-preview.png")
print("ok")
