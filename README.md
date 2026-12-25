# Afterglow

**265 screen savers for people who miss screen savers.** They fit the screen you have, whatever its shape, and as many screens as you plug in.

![A wall of Afterglow savers](docs/screenshots/wall.jpg)

- **A real Windows screen saver** (`.scr`), with the little preview, idle start and lock-on-wake you expect.
- **Any size or shape.** Scenes are drawn for the screen they are on, so they add more world instead of stretching: laptops, 4:3, 16:9, wide, portrait, from HD to 4K and beyond.
- **One monitor or several.** Each can play its own, or all the same, or one picture across all of them, or only the main one. Wide screens can also be split into two or three.
- **Every saver has options**: about a thousand settings in total, plus a *Surprise me* button and 26 colour palettes.
- **Real data from 32 public sources, if you want it**: where the space station is, tonight's aurora, every train in Finland, today's earthquakes, the Sun as it looked minutes ago.
- **A shuffle with a memory**: nothing comes back until most of the others have had a turn, even after a restart. *Recently played* shows what you just saw, so you can watch it again or keep its colours.
- **Easy on the eyes, if you want**: leave out the ones that flash or flicker, and let only dark, quiet ones play at night.
- **Sort them full screen**: page through all of them, keep, rate or drop each one with a single key, and the good ones come up more often.
- **An optional live dashboard** over any saver: time, weather, headlines, the next rocket launch, earthquakes, how the computer is doing, and a few popular apps.
- **Also runs on macOS and Linux**, or in any modern browser. It is plain JavaScript with no build step.

![The same saver on a portrait screen, a 4:3 screen and a 16:9 screen](docs/screenshots/shapes.jpg)

[See the full list of savers.](docs/SAVERS.md) Lava lamps, snow, fluid simulations, fractals, a self-playing dungeon, furniture that assembles itself, print farms, snowboarders, a museum after closing, DNA sequencing runs, eleven clocks, and a radish with somewhere to be.

New in 1.2: a lone thunderstorm, a canyon flight, a cabin in the snow, peaks above the clouds, a window seat, ferrofluid, silk and a gyroid.

![Eight new savers](docs/screenshots/new.jpg)

## Live from the world

![The Ground Today, Every River at Once, Planet at a Glance and The Whole Earth](docs/screenshots/live.jpg)

Twenty-nine savers draw real, public information: satellites overhead, spacecraft talking to Earth, close asteroids, rocket launches, planets of other stars, storms and wildfires, wind, tides, ocean buoys, rivers, aircraft, ships, trains, bike docks, the power grid, Wikipedia edits, plants and animals people have just spotted, and paintings from a museum after closing.

This is **off until you turn it on** under *Live world data*. Until then these savers show a saved sample and say so. Every source has its own switch and a test button, none needs a key, and only what is on screen is asked for. [The full list, with addresses and licences.](docs/DATA.md)

## Install on Windows

1. Download `Afterglow-x.y.z.zip` from [**Releases**](../../releases/latest) and unzip it.
2. Double-click **install.cmd**.

It copies the app to `%LOCALAPPDATA%\Programs\Afterglow`, adds *Afterglow* and *Start Afterglow now* to the Start menu, makes Afterglow your screen saver and opens its window. No administrator rights are needed. **uninstall.cmd** puts your previous screen saver back.

The program is not code-signed, so Windows SmartScreen may ask before the first run, and some antivirus programs block a new, unsigned download until they have checked it. You can also read the code and [build it yourself](#build-it-yourself). It needs 64-bit Windows 10 or 11 and the WebView2 Runtime, which Windows 11 already includes.

## macOS and Linux

There is no native screen saver module yet. A small script plays Afterglow full screen in Chrome, Edge, Brave or Chromium. It has not been tested on a real Mac or Linux desktop yet, so please report what breaks:

```bash
./afterglow.sh settings        # browse and set up
./afterglow.sh                 # play now; any key ends it
./afterglow.sh watch 10        # start by itself after 10 idle minutes
```

`watch` needs `xprintidle` on X11. On Wayland, let `swayidle` or `hypridle` run `afterglow.sh play`. The script fills one display, and the live numbers from the computer itself (processor, memory and so on) are only in the Windows app.

No browser installed that it knows? Open `web/index.html` in the one you have.

## The window

![The gallery](docs/screenshots/gallery.jpg)

Browse, search, star favourites, hide the ones you never want, change options with a live preview, and choose what plays: everything, favourites, the ones you rated well, chosen categories, your own list, or just one. The mood filter finds the calm, lively, dark or bright ones.

### Sort them full screen

![Sorting full screen, with the bar at the bottom](docs/screenshots/sort.jpg)

Press **Sort full screen** and go through them at full size. It remembers where you got to, and everything can be undone.

| | |
| --- | --- |
| `→` `←` | next, back |
| `↓` | never show this one |
| `↑` | favourite |
| `1` to `5` | rate it |
| `R`, then `K` | try a new mix of options, then keep it |
| `O` | all options |
| `P` | play through, 12 seconds each |
| `Z` | undo |
| `Esc` | done |

### Keys while it plays

| While it plays | |
| --- | --- |
| `→` or `N` | next saver |
| `←` or `P` | previous saver |
| `Space` | pause |
| `D` | show or hide the dashboard |
| `I` | show the saver's name |
| `F` | add to favourites |
| `X` | never show this one again |
| `S` | save a picture, to `Pictures\Afterglow` |
| `H` | show these keys |
| any other key, click or mouse movement | back to work |

With several displays, the keys work on all of them at once. You can turn them off, so that every key ends it.

### Flashing light

Every saver was measured for sudden changes in brightness, for fast flicker, for movement and for how much light it gives off. *What plays → Leave out the ones that flash or flicker* uses those measurements, which are stricter than the WCAG 2.3.1 guideline. They cover the standard look and two shuffled ones for each saver, so they are careful but not a medical guarantee. Your own savers are not measured.

### Your own savers

Put a `.js` file in `Documents\Afterglow\Savers` and it joins the gallery and the shuffle. *Set up and help → Your own screensavers* opens the folder with a commented example in it. A saver is code that runs inside Afterglow, so only add files you trust.

## As a dashboard

![The overlay cards over a saver](docs/screenshots/dashboard.jpg)

- **Overlay**: pick the cards, their place, size and opacity, and an optional news ticker.
- **Whole-screen dashboards**: *Mission Control*, *Planet at a Glance*, *Server Room*, *Server Weather Report*, *Front Page* and more.
- **Gentle mode** drops the frame rate when the computer is busy, so real work and games come first.
- **Pixel shift, brightness and a night dimming schedule** for screens that are always on.
- **Keep awake** stops the PC from sleeping while Afterglow runs.
- **Hide names** replaces game and project names with neutral words, for a screen others can see.

## Privacy

There is no account, no key to enter, no analytics and no update check.

- **On by default, and read only on your computer:** system load, and Steam's own local files (installed games, downloads). Sound is read from your speakers' output for the music savers, turned into bar heights, and never recorded.
- **Off until you turn them on:**

| Source | Where it goes |
| --- | --- |
| Live world data | the public services in [docs/DATA.md](docs/DATA.md). They get plain requests with nothing about you in them, though like any website they see your internet address |
| Weather | your chosen coordinates, to Open-Meteo |
| News | the feeds you list |
| Ollama | the address you enter, normally your own machine |
| Claude Code | reads counts from local session files. Message text is not kept or shown. It also asks status.claude.com whether the service is up |

Settings and the list of what played recently live in `%APPDATA%\Afterglow` and are never sent anywhere. *Clear the list* empties it.

## Build it yourself

Nothing to install: the C# compiler that comes with Windows is enough.

```powershell
./build.ps1 -Fetch    # first time: downloads Microsoft's WebView2 library from nuget.org
./build.ps1 -Zip      # later builds; -Zip also makes the release file
./install.ps1
```

To work on savers you only need a browser: open `web/index.html`, edit, reload. [CONTRIBUTING.md](CONTRIBUTING.md) shows how to write one in about twenty lines.

| Folder | |
| --- | --- |
| `web/savers` | the savers |
| `web/engine` | player, options, overlay, WebGL helpers |
| `web/app` | gallery and settings |
| `host` | the Windows program: displays, live data, sound, settings |
| `tools` | screenshots, checks and end-to-end tests |

## Originality

All scenes, characters and names here were made for this project. The only pictures from elsewhere are the bundled samples for the live savers: public domain images from NASA and NOAA, and CC0 paintings from the Cleveland Museum of Art. Many nod to an era, a genre or a mood, but none copy another product's art, characters or look, and contributions should follow the same rule. Windows, Steam, Claude, Ollama and other names belong to their owners. They appear only to say what Afterglow works with, and none of those companies are involved.

[MIT licence](LICENSE). Release files include Microsoft's WebView2 library, which has [its own licence](https://www.nuget.org/packages/Microsoft.Web.WebView2).
