# Adding a saver

A saver is one `AG.add({...})` call in a file under `web/savers`. There is no build step: open `web/index.html` in a browser and reload.

```js
(function () {
  const AG = window.AG, { TAU, noise } = AG;
  AG.add({
    id: 'paper-boats', name: 'Paper Boats', cat: 'nature',
    desc: 'Folded boats follow each other down a slow river.',
    tags: ['water', 'calm', 'paper'],
    opts: { boats: [1, 60, 20, 'Boats', 1], fog: { on: true, label: 'Fog' }, pal: 'Aurora' },
    make({ g, W, H, u, R, o, P, bg, circ }) {
      const B = AG.times(Math.round(o.boats * W / H / 1.8), () => ({ x: R() * W, s: R() * 99 }));
      return {
        draw(t, dt) {
          bg(P.bg);
          for (const b of B) { b.x = (b.x + 40 * u * dt) % W; circ(b.x, H * (0.5 + 0.3 * noise(b.s, t * 0.1)), 14 * u, P.at(b.s)); }
        },
      };
    },
  });
})();
```

- `g` is a Canvas 2D context, `W` and `H` its size, and `u` a unit that keeps things the same visual size everywhere. Multiply lengths and line widths by `u`.
- `R()` is a seeded random number. Use it instead of `Math.random`, so mirrored screens match.
- `o` holds the options and `P` the chosen palette: `P.bg`, `P.i(n)`, `P.at(0..1)`.
- Options: `[min, max, default, 'Label', step]`, `{ sel: [...], label }`, `{ on: true, label }`, `{ text: '...', label }`, and `pal: 'Palette name'`. Speed is added for you.
- `AG.shader({...})` makes a full-screen WebGL2 saver from a fragment shader. `AG.get('sys')` and friends return live data, or demo data when a source is off.

## Live data

Public sources live in `web/engine/feeds.js`: an address, how often it may be asked, and a function that trims the answer to what savers draw. In a saver, `AG.feed('quakes').d` is always there, live or sample, and `AG.credit(S, ['quakes'])` names the source on screen. To add one:

1. Add it to `feeds.js`. It must be free, need no key, allow this use, and send nothing about the viewer.
2. Add its host to `WorldHosts` in `host/Data.cs`. The program refuses every other address, and `tools/check.mjs` fails when the two lists differ.
3. `node tools/feeds.mjs yourid --save` tests it for real and stores a sample. Look at the sample before committing it.
4. `node tools/list.mjs --data > docs/DATA.md`

## What makes a good one

1. **It fits every shape.** Look at it in 16:9, portrait and something wide. Add more world when there is more room. Never stretch, and never leave the sides empty.
2. **It keeps changing.** Something new should happen every ten seconds or so, for hours.
3. **It is light**: under 8 ms a frame at 4K, and ready to draw in about a second.
4. **It is gentle, or says so.** If it is meant to flash, like lightning, give it `flash: true` so people who need to can leave it out.
5. **It is yours.** Moods, eras and genres are fair game. Other people's characters, levels, logos, quotes and interfaces are not, and neither are lightly changed copies of them.

## Before a pull request

```bash
node tools/shoot.mjs --ids paper-boats --w 1920 --h 1080 --v                                 # picture and frame time
node tools/shoot.mjs --thumbs --out web/thumbs --w 1280 --h 720 --ids paper-boats            # gallery picture
node tools/traits.mjs --ids paper-boats                                                      # does it flash, how busy, how bright
node tools/list.mjs --md > docs/SAVERS.md
node tools/check.mjs                                                                         # what CI runs, with test-plays.mjs
```

If you changed the Windows program, build it and run `node tools/test-host.mjs`. It opens everything on a hidden desktop with its own settings folder, so your screen and settings are left alone. Two of its checks need two displays.
