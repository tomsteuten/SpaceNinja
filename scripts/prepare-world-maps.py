"""Turn downloaded planet and moon maps into the small ones the game ships.

    python3 scripts/prepare-world-maps.py <folder of originals>

Sources, credits and what was done to each are in src/space/maps/README.md. Every map becomes
<id>.jpg (loaded when the child flies there) and <id>-small.jpg (always loaded).
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
SOURCE, OUT = Path(sys.argv[1]), Path(__file__).parent.parent / 'src/space/maps'

# id: (file, width, dark tint, bright tint). Tints colour greyscale mosaics like the real surface.
MAPS = {
    'mercury': ('8k_mercury.jpg', 2048, None), 'venus': ('4k_venus_atmosphere.jpg', 1024, None),
    'moon': ('8k_moon.jpg', 2048, None), 'mars': ('8k_mars.jpg', 2048, None),
    'jupiter': ('8k_jupiter.jpg', 2048, None), 'saturn': ('8k_saturn.jpg', 1024, None),
    'uranus': ('2k_uranus.jpg', 512, None), 'neptune': ('2k_neptune.jpg', 1024, None),
    'haumea': ('4k_haumea_fictional.jpg', 1024, None), 'makemake': ('4k_makemake_fictional.jpg', 1024, None),
    'eris': ('4k_eris_fictional.jpg', 1024, None), 'sun': ('8k_sun.jpg', 2048, None),
    'ceres': ('usgs/ceres1.jpg', 1024, ((30, 28, 27), (190, 184, 176))),
    'io': ('usgs/io-big.png', 2048, None), 'europa': ('usgs/europa-big.png', 2048, ((112, 62, 36), (252, 244, 228))),
    'ganymede': ('usgs/ganymede-big.png', 2048, ((48, 40, 34), (232, 222, 208))),
    'callisto': ('usgs/callisto.jpg', 2048, ((34, 28, 24), (236, 222, 204))),
    'titan': ('usgs/titan.jpg', 1024, ((120, 70, 24), (240, 182, 96))),
    'rhea': ('usgs/rhea.jpg', 1024, ((52, 52, 54), (240, 238, 234))),
    'iapetus': ('usgs/iapetus.jpg', 1024, ((38, 28, 20), (238, 230, 216))),
    'triton': ('usgs/triton-big.png', 2048, None), 'pluto': ('usgs/pluto-big.png', 2048, ((70, 40, 26), (250, 234, 212))),
    'charon': ('usgs/charon-big.png', 1024, ((48, 44, 44), (220, 214, 208))),
}
# Never photographed, or photographed only in the dark: black in the mosaic.
GAPS = {'europa', 'ganymede', 'titan', 'triton', 'pluto', 'charon', 'callisto', 'ceres'}
# These start at longitude 0; the game wants 0, the side facing the planet, in the middle.
HALF_TURN = {'europa', 'ganymede', 'titan', 'pluto', 'charon'}
STRETCH = {'ceres', 'europa', 'ganymede', 'callisto', 'titan', 'rhea', 'iapetus', 'pluto', 'charon'}


def blur(a, r):
    """Gaussian blur, wrapping round the globe sideways and mirrored at the poles."""
    a = np.concatenate([a, a[::-1]], 0)
    fy, fx = np.fft.fftfreq(a.shape[0])[:, None], np.fft.rfftfreq(a.shape[1])[None]
    kernel = np.exp(-2 * (np.pi * r) ** 2 * (fx * fx + fy * fy))[..., None]
    soft = np.fft.irfft2(np.fft.rfft2(a, axes=(0, 1)) * kernel, s=a.shape[:2], axes=(0, 1))
    return soft[: a.shape[0] // 2].astype('float32')


def fill(a):
    """Soft, plain colour carried in from the edges of the real picture."""
    known = (a.max(-1) > 7).astype('float32')
    # Shrink the edge a little: mosaics fade to black there.
    solid = blur(known[..., None], 3)
    known = np.clip((solid - 0.8) * 5, 0, 1)
    real, k = a.copy(), known.copy()
    out = np.zeros_like(a); have = np.zeros_like(k)
    for r in (6, 18, 54, 140):
        w = blur(known, r)
        soft = blur(a * known, r) / np.maximum(w, 1e-4)
        use = np.clip(w * 6, 0, 1) * (1 - have)
        out += soft * use; have += use
    mean = (a * known).sum((0, 1)) / known.sum()
    out += mean * (1 - have)
    return real * k + out * (1 - k)


for name, (file, width, tint) in MAPS.items():
    image = Image.open(SOURCE / file)
    image.draft('RGB', (width * 2, width))
    image = image.convert('RGB')
    if name == 'titan':  # stops at 65 south and 45 north
        full = Image.new('RGB', (width, width // 2))
        top = round((90 - 45) / 180 * width / 2)
        full.paste(image.resize((width, round(110 / 180 * width / 2)), Image.LANCZOS), (0, top))
        image = full
    a = np.asarray(image.resize((width, width // 2), Image.LANCZOS)).astype('float32')
    if name in HALF_TURN:
        a = np.roll(a, width // 2, 1)
    if name in GAPS:
        a = fill(a)
    if name in STRETCH:
        lo, hi = np.percentile(a, (1, 99.6))
        a = np.clip((a - lo) / (hi - lo), 0, 1) * 255
    if tint:
        grey = (a.mean(-1, keepdims=True) / 255) ** (0.62 if name in ('callisto', 'ceres') else 0.9)
        dark, bright = (np.array(t, 'float32') for t in tint)
        a = dark + (bright - dark) * grey
    if name == 'triton':  # stronger than the eye would see: halve the colour, and warm it
        grey = a.mean(-1, keepdims=True)
        a = (grey + (a - grey) * 0.35) * np.array((1.06, 0.99, 0.94), 'float32') * 1.08
    if name == 'io':  # sulphur yellow rather than green
        a = a * np.array((1.14, 1.0, 0.86), 'float32')
    if name == 'mars':  # the source is redder than Mars
        grey = a.mean(-1, keepdims=True)
        a = (grey + (a - grey) * 0.72) * np.array((1.02, 1.0, 0.92), 'float32')
    result = Image.fromarray(np.clip(a, 0, 255).astype('uint8'))
    result.save(OUT / f'{name}.jpg', quality=78, optimize=True, progressive=True)
    result.resize((256, 128), Image.LANCZOS).save(OUT / f'{name}-small.jpg', quality=74, optimize=True)
