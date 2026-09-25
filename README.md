# Pixel Quiz

A Progressive Web App that turns a handful of photos into a pixelated guessing
game. Pick five or more images, watch each one dissolve into big blocks, and
guess what is hiding behind them. Everything runs **100% in the browser** — your
images never leave the device.

**▶ Live app: <https://trashbytes.github.io/pixel-quiz/>**

![Pixel Quiz](images/cover.png)

---

## How to play

1. Select **at least 5 images** from your device (`.jpg`, `.jpeg` or `.png`).
2. Start the game — the first image appears heavily pixelated.
3. A timer slowly reveals more pixels. The faster you recognise the picture,
   the more points you keep.
4. Tap **Bild auflösen** to reveal the full image, then answer **RICHTIG** or
   **FALSCH**.
5. Work through all images and see your final score.

The interface is in German.

---

## Features

- 🖼️ Build a quiz from 5+ of your own photos
- 🧩 Progressive pixelation, revealed block by block on a timer
- 🏆 Scoring based on how few reveal steps you needed
- ⏸️ Pause screen with right/wrong guessing flow
- 🖥️ Fullscreen mode for playing on a TV or projector
- 📴 Fully offline-capable via a service worker — installable as a PWA
- 🔒 No uploads, no server: all processing happens on-device

---

## How it works

Images are downscaled to a maximum of 1024px with
[image-blob-reduce](https://github.com/nodeca/image-blob-reduce), then rendered
to a canvas that is progressively resized with
[Pica.js](https://github.com/nodeca/pica). Each step shrinks the canvas to a
fraction of its size and stretches it back up with nearest-neighbour scaling,
which produces the blocky pixel look. Points are tracked per reveal step and
updated as the timer runs.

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
