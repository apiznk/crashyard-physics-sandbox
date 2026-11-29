# Crashyard — Build It. Break It.

A physics sandbox game for the make.fun competition
`best-physics-sandbox-game-20261129-0300`. It runs in a desktop browser from static
files with no network request, played with keyboard and mouse.

## The game

Pick a tool from the toolbar and build: planks, girders, crates, bouncy balls,
rolling wheels, hanging ropes. Then break it: a swinging wrecking ball, a bomb, a
quake, or the wind. The goal is the golden star hanging over the yard — touch it
with anything you built and the yard erupts in confetti. Smashing things after
that scores Chaos points for every part thrown.

- **Tools:** Plank (1), Girder (2), Crate (3), Ball (4), Wheel (5), Rope (6),
  Wrecker (7), Bomb (8), Wind (9), Quake (0), Grab (G), Erase (E), Clear (C)
- **Physics:** a hand-written verlet engine — particles, rigid links, slack ropes,
  solid beams and box edges, ground and wall collisions, gravity, friction and
  restitution. No library, no network.
- **Sound:** small synthesised blips, thuds, booms and a fanfare (WebAudio, no
  files). M mutes.

## Play it

Serve `game/` with any static server and open `index.html`, for example:

```sh
node --experimental-strip-types serve-check.mjs   # any static server on game/
```

Screenshot scenes are staged with `?shot=build|collapse|star|wreck&seed=7` — each
one plays the real rules forward from a fresh world, so every screenshot is a real
render of the game's own code.

## Hand in

`main.ts` (Node 22) copies `game/` and `screenshots/` to `/output` and writes
`/output/dossier.json` with the vendored `vendor/makefun-game.ts` library:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Build facts

- Anchor: `makefun anchor 6101a0497fabfc023c365fb9cbdfebecfd3ae654 round 34372806`
  (kit CLI init, root commit, echoed in an exec tool result before the first
  counted write; anchor commit verified as HEAD~1 of the LICENSE commit).
- Every counted file was written fresh in the build session; `main.ts` was revised
  after its first version.
