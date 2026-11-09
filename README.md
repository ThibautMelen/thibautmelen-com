# thibautmelen-com

Thibaut Mélen’s one-page portfolio. SVG outlines trace the name across the introduction, above a dock with four app links. Hovering over the ASCII windmill colors nearby characters. Touch bends those characters and sends a short ripple of color. ASCII breakers roll across the footer. Reduced motion displays the finished title and still scenes.

## Preview

From this checkout, run `python3 -m http.server 8062 --bind 127.0.0.1` and open `http://127.0.0.1:8062/`. The site is static and requires no build step or runtime dependencies.

- Edit the English copy, social profiles, and app destinations in `index.html`.
- Edit the palette, layout, dock, and typography in `style.css`.
- Edit theme preferences and the switch transition in `theme.js`. The page follows the system theme until a theme is chosen.
- Edit the coastal model and motion in `coastal-scene.js`. The matching scene poster is `assets/coastal-still.svg`.
- Edit the footer waves in `storm-ocean.js`. The fallback illustration is `assets/storm-ocean.svg`.

## Assets

The portrait is a resized copy of the supplied original. App faces come from
[SuperNovae](https://supernovae.studio/) (Chill and Gepeto),
[QR Code AI](https://qrcode-ai.com/), and [Nika](https://nika.sh/).
The accent is SuperNovae’s primary brand blue, `#0400FF`.
The profile buttons use generated 3D WebP badges based on the original social marks.
The GitHub badge uses the Invertocat from [GitHub’s Brand Toolkit](https://brand.github.com/foundations/logo) as its reference.

Gilroy Light and ExtraBold were converted to WOFF2 without subsetting from
[Radomir Tinkov’s official Gilroy free download](https://www.tinkov.info/gilroy.html).
Clause c of the included March 23, 2018 license permits web font conversion and use via `@font-face`.
The site serves both faces directly, with Light for body text and ExtraBold for headings and controls.

## Production

GitHub Pages publishes the root of `main` on [thibautmelen.com](https://thibautmelen.com/). The `CNAME` file records the custom domain, and Scaleway manages its DNS. HTTPS is enforced and `www` redirects to the apex domain.

Preview and verify changes before pushing to `main`. After the Pages deployment succeeds, check the live page and tag the deployed commit for release.

## Search and sharing

The canonical homepage is `https://thibautmelen.com/`. Keep that URL consistent in the HTML head, structured data, and `sitemap.xml`. Keep the `ProfilePage` data and personal profile links in sync with the visible page. The `robots.txt` file announces the sitemap and allows crawlers to fetch the page and its assets.

After publishing SEO changes, verify the live URL, sitemap, favicon, and share image. In the verified [Google Search Console](https://search.google.com/search-console/) property, submit `sitemap.xml` and use URL Inspection to check the live homepage and request indexing.
