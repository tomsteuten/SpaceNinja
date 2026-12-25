"""Make the Moon landing's ground from real measurements: src/space/moon-land/{height.bin,tone.jpg,dust.jpg}.

    pip install numpy scipy pillow rasterio
    python3 scripts/prepare-moon-land.py <folder for the originals, about 1.4 GB> [height] [tone] [dust]

Whatever is not in the folder yet is downloaded, or, for the very big files, only the part needed is
read. Sources and credits are in src/space/maps/README.md; what is true and what is squeezed is in
src/space/moon.ts. `moonLand.ts` reads the files, and its grid must match the one here.
"""
import math
import subprocess
import sys
from pathlib import Path
import numpy as np
import rasterio
from PIL import Image
from rasterio.windows import Window
from scipy import ndimage as nd

SOURCE, OUT = Path(sys.argv[1]), Path(__file__).parent.parent / 'src/space/moon-land'
PARTS = sys.argv[2:] or ['height', 'tone', 'dust']
LROC = 'https://pds.lroc.im-ldi.com/data/LRO-L-LROC-5-RDR-V1.0/LROLRC_2001'
PDS = 'https://pds.mcp.nasa.gov/data/store/img/lunar_reconnaissance_orbiter/pds4/lroc/lro-l-lroc-5-rdr/LROLRC_2001'
USGS = 'https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic'

# Where Apollo 17's lander stands, and where that is in the scene. The view faces this way from there.
LAT, LON, FACING = 20.1911, 30.7723, 147
LANDER = (-3.3, -1.2)
# The grid: a fan from a point behind the camera, finest near it. Same numbers in moonLand.ts.
COLS, ROWS, APEX, NEAR, FAR, SOFT = 1024, 512, 50, 4, 42000, 64
METRES = math.pi * 1737400 / 180  # in one degree
SQUASH = math.cos(math.radians(20))  # the LROC maps are true to scale at 20 degrees


def fetch(name, url):
    path = SOURCE / name
    if not path.exists():
        subprocess.run(['curl', '-fL', '-o', str(path), url], check=True)
    return path


def part(name, url, window):
    """A piece of a file too big to download, kept for next time."""
    path = SOURCE / name
    if not path.exists():
        with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', CPL_VSIL_CURL_CHUNK_SIZE=10485760), rasterio.open(url) as d:
            np.save(path, d.read(1, window=window))
    return np.load(path)


def heights(name):
    """Only the southern part: nothing north of the lander is in the view."""
    with rasterio.open(SOURCE / name) as d:
        skip = int((d.bounds.top / METRES - LAT - 0.06) * METRES / d.res[0])
        z = d.read(1, window=Window(0, skip, d.width, d.height - skip))
        return np.where(z < -1e5, np.nan, z).astype('float32'), d.bounds.top - skip * d.res[0], d.bounds.left, d.res[0]


def at(a, row, col, order=1):
    return nd.map_coordinates(a, [row, col], order=order, mode='nearest')


def lat_lon(e, n):
    """From metres east and north of the lander, along the ground."""
    r, az = np.hypot(e, n) / 1737400, np.arctan2(e, n)
    p = math.radians(LAT)
    lat = np.arcsin(math.sin(p) * np.cos(r) + math.cos(p) * np.sin(r) * np.cos(az))
    return np.degrees(lat), LON + np.degrees(np.arctan2(np.sin(az) * np.sin(r) * math.cos(p), np.cos(r) - math.sin(p) * np.sin(lat)))


class Layer:
    """A map on an even grid, with blurred copies, so far places are not sampled as noise."""
    def __init__(self, a, top, left, up, across, size):
        self.top, self.left, self.up, self.across, self.size = top, left, up, across, size
        self.levels = [a]
        while min(self.levels[-1].shape) > 40 and len(self.levels) < 7:
            self.levels.append(nd.gaussian_filter(self.levels[-1], 0.9)[::2, ::2])

    def sample(self, lat, lon, wide):
        level = np.clip(np.log2(np.maximum(wide / self.size, 1)), 0, len(self.levels) - 1.001)
        row, col, out = (self.top - lat) * self.up, (lon - self.left) * self.across, 0
        for k, a in enumerate(self.levels):
            w = np.clip(1 - np.abs(level - k), 0, 1)
            if w.any():
                out = out + w * at(a, row / 2 ** k, col / 2 ** k)
        return out


# --- The fan -------------------------------------------------------------------------------------
u = np.arange(ROWS) / (ROWS - 1)
ring = NEAR + SOFT * (np.exp(u * math.log((FAR - NEAR) / SOFT + 1)) - 1)
half = np.radians(52 + 28 * np.exp(-ring / 120))
turn = (np.arange(COLS) / (COLS - 1) * 2 - 1)[None] * half[:, None]
r = ring[:, None]
x, z = np.sin(turn) * r, APEX - np.cos(turn) * r
right, ahead = x - LANDER[0], -(z - LANDER[1])
f = math.radians(FACING)
east, north = ahead * math.sin(f) + right * math.cos(f), ahead * math.cos(f) - right * math.sin(f)
lat, lon = lat_lon(east, north)
wide = np.maximum(np.gradient(ring)[:, None] * 0.35, r * half[:, None] * 2 / COLS)

# --- Shape ---------------------------------------------------------------------------------------
# Everywhere: 59 m, from laser heights and Kaguya's cameras.
sldem = part('sldem.npy', f'{USGS}/LolaKaguya_Topo/Lunar_LRO_LOLAKaguya_DEMmerge_60N60S_512ppd.tif', Window(int(209.2 * 512), int(38.5 * 512), 1700, 1400)).astype('float32') * 0.5
fetch('NAC_DTM_APOLLO17.TIF', f'{LROC}/DATA/SDP/NAC_DTM/APOLLO17/NAC_DTM_APOLLO17.TIF')


def over(name, base, crop, soft):
    """A sharper map laid on a coarser one, fading into it at the edges and holes."""
    a, top, left, size = heights(name)
    top, left = top / METRES, 180 + left / (METRES * SQUASH)
    up, across = METRES / size, METRES * SQUASH / size
    if crop:
        row, col = int((top - LAT) * up), int((LON - left) * across)
        a, top, left = a[row - crop:row + crop, col - crop:col + crop], top - (row - crop) / up, left + (col - crop) / across
    rows, cols = np.mgrid[0:a.shape[0], 0:a.shape[1]].astype('float32')
    under = base(top - (rows + 0.5) / up, left + (cols + 0.5) / across)
    hole = np.isnan(a)
    hole[[0, -1]] = hole[:, [0, -1]] = True
    fade = np.clip(nd.distance_transform_edt(~hole).astype('float32') * size / soft, 0, 1)
    fade = fade * fade * (3 - 2 * fade)
    return Layer(under + np.where(hole, 0, a - under) * fade, top - 0.5 / up, left + 0.5 / across, up, across, size)


coarse = lambda la, lo: at(sldem, (21.5 - la) * 512 - 0.5, (lo - 29.2) * 512 - 0.5, 3 if la.ndim < 2 or la.size < 1e6 else 1)
valley = over('NAC_DTM_APOLLO17.TIF', coarse, 0, 500)
near = None
if 'height' in PARTS:
    fetch('NAC_DTM_APOLLO17_2M.TIF', f'{LROC}/DATA/SDP/NAC_DTM/APOLLO17_2M/NAC_DTM_APOLLO17_2M.TIF')
    near = over('NAC_DTM_APOLLO17_2M.TIF', lambda la, lo: valley.sample(la, lo, np.full(la.shape, 5, 'float32')), 700, 300)

box = lambda l, la, lo: (la < l.top) & (la > l.top - l.levels[0].shape[0] / l.up) & (lo > l.left) & (lo < l.left + l.levels[0].shape[1] / l.across)
if near:
    h = at(nd.gaussian_filter(sldem, 0.6), (21.5 - lat) * 512 - 0.5, (lon - 29.2) * 512 - 0.5, 3)
    h = np.where(box(valley, lat, lon), valley.sample(lat, lon, wide), h)
    h = np.where(box(near, lat, lon), near.sample(lat, lon, np.maximum(wide, 2.5)), h)
    h -= near.sample(np.array([LAT]), np.array([LON]), np.array([4.0]))[0]
    # The ground curves away: far mountains stand a little lower.
    h -= (east ** 2 + north ** 2) / (2 * 1737400)

    # Each number is the difference from what its neighbours would suggest, so all fit in one byte. Every
    # row has its own size of step, in metres, as fine as its roughest place allows. Those come first.
    known = np.pad(h, ((1, 0), (1, 0)))
    known[1:, 0], known[0] = np.concatenate([[0], h[:-1, 0]]), 0
    rough = np.abs(h - (known[1:, :-1] + known[:-1, 1:] - known[:-1, :-1]))
    rough[1:, 0] = np.abs(h[1:, 0] - h[:-1, 0])
    step, packed = np.maximum(rough.max(1) / 122, 0.0005).astype('float32'), np.zeros((ROWS, COLS), 'int8')
    made = np.zeros((ROWS + 1, COLS + 1))
    worst = 0
    for i in range(ROWS):
        above, row, now, s = made[i], made[i + 1], h[i], step[i]
        for j in range(COLS):
            guess = row[j] + above[j + 1] - above[j] if i and j else above[j + 1] if i else row[j]
            d = round((now[j] - guess) / s)
            worst = max(worst, abs(d))
            d = max(-127, min(127, d))
            packed[i, j] = d
            row[j + 1] = guess + d * s
    error = np.abs(made[1:, 1:] - h) / step[:, None]
    print(f'height: biggest number {worst}, worst error {error.max():.2f} steps, steps in metres', step[::64])
    (OUT / 'height.bin').write_bytes(step.tobytes() + packed.tobytes())

# --- Brightness ----------------------------------------------------------------------------------
if 'tone' in PARTS:
    # How bright the ground is by itself: Clementine, taken with the Sun high.
    clem = part('clementine.npy', f'{USGS}/Lunar_Clementine_UVVIS_750nm_Global_Mosaic_118m_v2.1.tif', Window(53555, 17536, 850, 700)).astype('float32')
    scale = METRES / 118.45059
    tone = at(nd.gaussian_filter(clem, 1.1), (21.5 - lat) * scale - 0.5, (lon - 29.2) * scale - 0.5, 3)
    # Finer marks: the LROC photo mosaic, less whatever its own sunlight and shadows did.
    photo = part('mosaic.npy', f'GTIFF_DIR:4:/vsicurl/{PDS}/EXTRAS/BROWSE/NAC_DTM/APOLLO17_2M/NAC_DTM_APOLLO17_2M_MOSAIC_60CM.PYR.TIF', None).astype('float32')
    skip = 3600  # rows north of the lander
    photo = photo[skip:]
    top, left, up, across = 20.7744854 - skip * 4.8 / METRES, 30.2905914, METRES / 4.8, METRES * SQUASH / 4.8
    rows, cols = np.mgrid[0:photo.shape[0], 0:photo.shape[1]].astype('float32')
    ground = valley.sample(top - (rows + 0.5) / up, left + (cols + 0.5) / across, np.full(photo.shape, 5, 'float32'))
    known = nd.binary_erosion(photo > 3, iterations=4).astype('float32')
    def blur(a, s):  # wide blurs, worked out small
        small = nd.gaussian_filter(nd.uniform_filter(a, 8)[::8, ::8], s / 8)
        return at(small, rows / 8, cols / 8)

    soft = lambda a, s: blur(a * known, s) / np.maximum(blur(known, s), 1e-3)
    marks = np.log(np.maximum(photo, 3))
    marks -= soft(marks, 40)
    sy, sx = np.gradient(ground, 4.8)
    sx, sy = sx - soft(sx, 40), sy - soft(sy, 40)
    # Over each patch, find how brightness goes with slope, which is the photo's sunlight, and take it off.
    xx, yy, xy, mx, my = (soft(a, 60) for a in (sx * sx, sy * sy, sx * sy, marks * sx, marks * sy))
    det = xx * yy - xy * xy + 1e-7
    marks -= sx * (mx * yy - my * xy) / det + sy * (my * xx - mx * xy) / det
    marks = np.maximum(marks, -0.06)  # shadow has no slope to read it by, so dark marks are not trusted
    marks *= np.clip(blur(known, 25) * 2 - 1, 0, 1)
    fine = Layer(marks, top - 0.5 / up, left + 0.5 / across, up, across, 4.8)
    inside = box(fine, lat, lon)
    tone = tone * np.exp(np.where(inside, fine.sample(lat, lon, np.maximum(wide, 5)), 0) * 0.8)
    print('tone', np.percentile(tone, (1, 50, 99)).round(1))
    Image.fromarray(np.clip(tone * 2.4, 0, 255).astype('uint8')).save(OUT / 'tone.jpg', quality=82, optimize=True)

# --- Dust ----------------------------------------------------------------------------------------
if 'dust' in PARTS:
    # Apollo 17's own ground, by the wheels of the rover, seen from above: a square 2.3 m wide.
    picture = np.asarray(Image.open(fetch('as17-147-22526.jpg', 'https://images-assets.nasa.gov/image/as17-147-22526/as17-147-22526~orig.jpg')).convert('L')).astype('float32')
    SIZE, SPAN, LAP = 512, 2.3, 96
    lens, tip, eye = 3446, math.radians(10), 1.5  # 60 mm lens, tipped down, held at the chest
    full = SIZE + LAP
    gx, gy = np.meshgrid((np.arange(full) / SIZE - full / SIZE / 2) * SPAN * 0.86, 2.55 + (np.arange(full)[::-1] / SIZE) * SPAN)
    down, forward = eye * math.cos(tip) - gy * math.sin(tip), gy * math.cos(tip) + eye * math.sin(tip)
    patch = at(picture, 1500 + lens * down / forward, 1500 + lens * gx / forward)
    patch /= nd.gaussian_filter(patch, 45)
    patch = np.clip(patch, 0.25, 2.2)
    # Lay the two ends over each other, so it repeats without a seam.
    for _ in range(2):
        w = np.linspace(0, 1, LAP)[:, None]
        w = w * w * (3 - 2 * w)
        a = patch[:SIZE].copy()
        a[:LAP] = (patch[:LAP] - 1) * np.sqrt(w) + (patch[SIZE:] - 1) * np.sqrt(1 - w) + 1
        patch = a.T
    # The Sun came from the left, so a bright grain slopes left and a dark one right. Adding the slopes up
    # gives the shape, which the game then lights from wherever its own Sun is.
    light = np.fft.fft2(patch - patch.mean())
    kx, ky = np.meshgrid(np.fft.fftfreq(SIZE), np.fft.fftfreq(SIZE))
    shape = light * -1j * kx / (kx * kx + 0.12 * ky * ky + 1e-5)
    size = np.hypot(kx, ky)
    shape *= np.exp(-(size / 0.32) ** 4) * (1 - np.exp(-(size * SIZE / 2.5) ** 2))
    slope_x, slope_y = np.fft.ifft2(shape * 2j * np.pi * kx).real, np.fft.ifft2(shape * 2j * np.pi * ky).real
    much = 40 / np.std(np.hypot(slope_x, slope_y))
    grain = nd.gaussian_filter(patch, 0.7, mode='wrap')
    Image.fromarray(np.stack([np.clip(slope_x * much + 128, 0, 255), np.clip(slope_y * much + 128, 0, 255), np.clip(128 + (grain - 1) * 110, 0, 255)], -1).astype('uint8')).save(OUT / 'dust.jpg', quality=84, subsampling=0, optimize=True)
for file in sorted(OUT.iterdir()):
    print(file.name, file.stat().st_size)
