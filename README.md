# thibautmelen-com

Thibaut Mélen’s one-page portfolio. The HTML and CSS render the introduction and five app tiles. The scripts animate the ASCII windmill behind the headline and let visitors browse the tiles by dragging, swiping, or using the step buttons.

## Preview

From this checkout, run `python3 -m http.server 8062 --bind 127.0.0.1` and open `http://127.0.0.1:8062/`. The site is static and requires no build step or runtime dependencies.

- Edit the English copy, social profiles, and app destinations in `index.html`.
- Edit the palette, layout, and typography in `style.css`.
- Edit the coastal model and motion in `coastal-scene.js`. The matching scene poster is `assets/coastal-still.svg`.
- Edit drag, release, selection, and the motion toggle in `app-orbits.js`.
- Edit the tile composition, glass, cursor reticle, and selector finish in `orbit-effects.css`.

## Assets

The portrait is a resized copy of the supplied original. App faces come from
[SuperNovae](https://supernovae.studio/) (Chill, Gepeto, and Magic QR),
[QR Code AI](https://qrcode-ai.com/), and [Nika](https://nika.sh/).
The accent is SuperNovae’s primary brand blue, `#0400FF`.

`assets/gilroy-light.woff2` was converted without subsetting from the OTF in
[Radomir Tinkov’s official Gilroy free download](https://www.tinkov.info/gilroy.html).
Clause c of the included March 23, 2018 license permits web font conversion and use via `@font-face`.

The local preview uses installed Gilroy SemiBold for weight 600. For production, obtain the
[Gilroy Semi Bold webfont kit](https://www.myfonts.com/products/semi-bold-gilroy-169343/licenses)
and follow the terms and setup instructions accompanying that order. Replace the weight-600
`local()` source in `style.css` with the supplied webfont and confirm it loads in a browser
without desktop Gilroy installed.

## Production

GitHub Pages publishes the root of `main`. The production domain is
[thibautmelen.com](https://thibautmelen.com/), with DNS managed at Scaleway.
This worktree is a local preview pending the licensed SemiBold webfont.
