# World maps

Every world has a small map (`<id>-small.jpg`, always loaded) and a sharp one (`<id>.jpg`, loaded on
the way there). Made from the originals by `scripts/prepare-world-maps.py`.

| Maps | From | Terms |
|---|---|---|
| Mercury, Venus (clouds), Moon, Mars, Jupiter, Saturn, Saturn's rings, Uranus, Neptune, Sun | [Solar System Scope](https://www.solarsystemscope.com/textures/), based on NASA elevation and imagery | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), resized; Mars made less red |
| **Haumea, Makemake, Eris** | Solar System Scope. **Artists' ideas: nobody has photographed these close up.** The game says so. | CC BY 4.0, resized |
| Io, Europa, Ganymede, Callisto | [USGS Astrogeology](https://astrogeology.usgs.gov/), Voyager and Galileo mosaics (NASA/JPL/USGS) | Public domain |
| Titan, Rhea, Iapetus | USGS, Cassini and Voyager mosaics (NASA/JPL/Space Science Institute/USGS) | Public domain, please credit |
| Triton | USGS, Voyager 2 colour mosaic (NASA/JPL/USGS) | Public domain |
| Pluto, Charon | USGS, New Horizons mosaics (NASA/JHUAPL/SwRI/USGS) | Please credit |
| Ceres | USGS, Dawn mosaic (NASA/JPL/UCLA/MPS/DLR/IDA) | Please credit |

What was changed, so nobody takes these for measurements:

- Most moon mosaics, Pluto, Charon and Ceres are black and white. They are tinted to roughly the
  colours of the real surface. Triton's colours are toned down.
- Parts nobody has photographed (much of Triton's north, the south of Pluto and Charon, the poles of
  a few others) are filled with plain blurred colour, not invented detail.
- Every map has longitude 0 in the middle: for moons, the side that always faces the planet.

## The Moon's ground (`../moon-land/`)

Where the child lands is Taurus-Littrow, the valley where Apollo 17 landed. Three files, 0.7 MB, made by
`scripts/prepare-moon-land.py`, which also downloads the originals.

| File | From | Terms |
|---|---|---|
| `height.bin`, the shape of the land | [LROC NAC terrain models](https://data.lroc.im-ldi.com/lroc/view_rdr_product/NAC_DTM_APOLLO17_2M), 2 m near the lander and [5 m](https://data.lroc.im-ldi.com/lroc/view_rdr_product/NAC_DTM_APOLLO17) further out (NASA/GSFC/Arizona State University); [SLDEM2015](https://astrogeology.usgs.gov/search/map/moon_lro_lola_selene_kaguya_tc_dem_merge_60n60s_59m), 59 m, beyond and in the gaps, which hold most of the big mountain (LOLA and Kaguya teams, USGS) | NASA's public Planetary Data System and USGS. Their pages state no limits on use; credit them |
| `tone.jpg`, how bright it is by itself | [Clementine 750 nm mosaic](https://astrogeology.usgs.gov/search/map/moon_clementine_uvvis_global_mosaic_118m), taken with the Sun high (NASA/USGS); finer marks from the [LROC photo mosaic](https://data.lroc.im-ldi.com/lroc/view_rdr_product/NAC_DTM_APOLLO17_2M_MOSAIC_60CM) | Clementine is public domain; LROC as above |
| `dust.jpg`, the ground close up | Apollo 17 photo [AS17-147-22526](https://images.nasa.gov/details/as17-147-22526) (NASA) | [NASA images](https://www.nasa.gov/nasa-brand-center/images-and-media/), not copyrighted, please credit |

What was changed:

- The photos' own sunlight was taken out, as well as it could be, because the game's Sun moves.
- `dust.jpg` is not a picture: red and green are slopes, guessed from how the photo's bumps caught the
  light, and blue is brightness. It repeats, and a second, four times larger copy is laid over it.
- Rocks and craters under a few metres are made in code. The measurements cannot see them.
