# Pixel Quiz

A Progressive Web App that turns a handful of photos into a pixelated guessing
game. Pick five or more images, watch each one dissolve into big blocks, and
guess what is hiding behind them. Everything runs **100% in the browser** — your
images never leave the device.

**▶ Live app: <https://trashbytes.github.io/pixel-quiz/>**

![Pixel Quiz](images/cover.png)

---

## How to play

Pixel Quiz is perfect for birthdays, weddings and other get-togethers — a fun
way to find out how well someone really knows their friends.

**You need:**

- a screen (TV, projector or monitor) — a laptop or tablet works too
- a few photos of friends — **at least 5**
- one person, or a whole team, ready to guess

**The game:**

1. Select **at least 5 images** from your device (`.jpg`, `.jpeg` or `.png`) and
   start the game. The first photo appears heavily pixelated.
2. While the timer runs, the player(s) try to guess who is in the picture.
3. The longer they take, the more the image reveals itself. Every step the timer
   completes lowers the **value** of the current photo by one point, shown large
   at the top of the screen: it trembles while the step is about to run out and
   pops to the smaller number when it does. The **correct** counter in the
   bottom corner is the running score and only ever goes up.
4. As soon as someone shouts a name (or "stop"), tap the image to pause the
   timer. Pausing resets the picture to its most pixelated state, so a pause
   never buys extra information; then reveal the full picture with
   **Reveal image**.
5. Were they right? Tap **CORRECT** or **WRONG** to score the round. A correct
   answer books the photo's frozen value into the score; a wrong one books
   nothing.
6. Once every photo has been played, the game shows a final score.

A great way to hang rewards or forfeits off point thresholds — or just play for
fun.

---

## Features

- 🖼️ Build a quiz from 5+ of your own photos
- 🧩 Progressive pixelation, revealed block by block on a timer
- ⚙️ Pre-game settings overlay: reveal speed, step count, start coarseness, countdown and image order,
  plus three presets (Relaxed / Standard / Brutal)
- 🌍 English and German UI, picked from the browser language (English fallback) and overridable in the
  settings overlay (Auto / English / Deutsch)
- 🏆 Scoring based on how few reveal steps you needed
- ⏸️ Pause screen with right/wrong guessing flow
- 🖥️ Fullscreen mode for playing on a TV or projector
- 📴 Fully offline-capable via a service worker — installable as a PWA
- 🔒 No uploads, no server: all processing happens on-device

---

## How it works

The reveal curve is the tuned part of the game: the canvas shrinks linearly with the remaining worth,
`width / remaining * 5 * coarseness`, so five steps produce 23, 29, 39, 59 and 117 px for a 1024 px
source. The start and end of that curve are fixed; a different step count only adds sampling points in
between. `scripts/pixelation-check.mjs` pins it.

Images are downscaled to a maximum of 1024px with
[image-blob-reduce](https://github.com/nodeca/image-blob-reduce), then rendered
to a canvas that is progressively resized with
[Pica.js](https://github.com/nodeca/pica). Each step shrinks the canvas to a
fraction of its size and stretches it back up with nearest-neighbour scaling,
which produces the blocky pixel look. The value of a photo is tracked per reveal
step and drops as the timer runs; the score is booked once per photo, when the
verdict is confirmed.

---

## Tech

- [Mithril.js](https://mithril.js.org/) — tiny UI framework
- [Pica.js](https://github.com/nodeca/pica) — high-quality resize
- [image-blob-reduce](https://github.com/nodeca/image-blob-reduce) — client-side downscaling
- SCSS + Material Design Icons
- Service worker for offline support

### Project structure

```
index.html          Entry point
manifest.json       PWA manifest
service.min.js      Service worker (offline cache)
main.min.css/js     Built bundles used by the app
css/                SCSS sources & icon webfont
js/                 JS sources (app.js, background.js, ...)
images/             App assets (icons, cover image)
```

### Build

`index.html` only loads `main.min.js` and `main.min.css`. Both are built from the sources:

```bash
scripts/build.sh            # rebuilds both bundles and bumps the ?v= cache version
scripts/build.sh 660        # explicit cache-busting version
```

`main.min.js` concatenates `js/mithril.js`, `js/pica.js`, `js/image-blob-reduce.js`,
`js/background.js`, `js/fit.js`, `js/i18n.js` and `js/app.js` and minifies the result with esbuild
(`js/i18n.js` must stay ahead of `js/app.js`);
`main.min.css` is compiled from `css/main.scss`. All application code lives in `js/app.js`.

### Running locally

Because the app uses a service worker, it needs to be served over **HTTPS or
`localhost`** — opening `index.html` directly won't work.

```bash
# any static file server, e.g.
python -m http.server 8080
# then open http://localhost:8080
```

---

## History

Pixel Quiz was originally built in **2021** and hosted at **pixel-quiz.app**.
In **2026** it was revived and republished: the code was reworked to run on a
GitHub Pages project page (relative paths, `.nojekyll`) and put back online
here. The revival was done with [OpenCode](https://opencode.ai).

---

## Credits

- Built by [trashbytes](https://trashbytes.cc)
