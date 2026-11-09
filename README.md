# thibautmelen-com

Thibaut Mélen’s one-page portfolio. The HTML and CSS render the introduction immediately. The coastal scene progressively enhances a static illustration.

## Preview

From this checkout, run `python3 -m http.server 8062 --bind 127.0.0.1` and open `http://127.0.0.1:8062/`. The site is static and requires no build step or runtime dependencies.

- Edit the English copy and app destinations in `index.html`.
- Edit the palette, layout, typography, and dock in `style.css`.
- Edit the coastal model and motion in `coastal-scene.js`. The scene poster is `assets/coastal-still.svg`.
- The preview uses locally installed Gilroy Light and SemiBold. It falls back to the system font when those faces are unavailable. Public self-hosting requires web-licensed Gilroy files.

## Assets

The portrait is a resized copy of the supplied original. App faces come from
[SuperNovae](https://supernovae.studio/) (Chill),
[QR Code AI](https://qrcode-ai.com/) and [Nika](https://nika.sh/).
The accent is SuperNovae’s primary brand blue, `#0400FF`.

## Production

GitHub Pages publishes the root of `main`. The production domain is
[thibautmelen.com](https://thibautmelen.com/), with DNS managed at Scaleway.
This worktree is a local preview awaiting review.
