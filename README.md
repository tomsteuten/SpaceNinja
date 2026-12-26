# Space Ninja

A 3D space game for young children about why the Sun rises and sets. Blast off from a garden, see the Sun stay still while
the garden turns away, then turn Earth yourself. Take the Moon round it, take Earth round the Sun, and fly to the other worlds.

**Play:** https://tomsteuten.github.io/SpaceNinja/ (works on phones, tablets and computers, and with no signal after the
first visit)

The game before this one is still there at [`classic.html`](https://tomsteuten.github.io/SpaceNinja/classic.html), and is
described in [`docs/old-game/`](docs/old-game/README.md).

## Running it

```bash
npm install
npm run dev        # also shows an address for a phone on the same Wi-Fi
npm test
npm run build
```

Pushing to `main` puts it live through GitHub Actions, once the checks pass. How to work on it is in
[AGENTS.md](AGENTS.md), and how it is designed, and why, in [docs/design.md](docs/design.md).

## Credits

- **World maps:** mostly [Solar System Scope](https://www.solarsystemscope.com/textures/), from NASA data,
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), resized and some recoloured. Most moons, Pluto, Charon and
  Ceres are from [USGS Astrogeology](https://astrogeology.usgs.gov/), from NASA missions.
- **The Moon's ground:** the Taurus-Littrow valley, from Lunar Reconnaissance Orbiter, Kaguya and Clementine
  measurements and an Apollo 17 photograph (NASA/GSFC/Arizona State University, USGS).
- **Button pictures:** [Fluent Emoji](https://github.com/microsoft/fluentui-emoji) by Microsoft, MIT
  ([licence](src/pictures/LICENSE-fluent-emoji.txt)).

[`src/space/maps/README.md`](src/space/maps/README.md) has every source, its terms and what was changed. The old game's
own credits are in [its README](docs/old-game/README.md#credits).
