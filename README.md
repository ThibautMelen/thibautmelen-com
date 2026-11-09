# thibautmelen-com

Thibaut Mélen’s one-page portfolio follows an interactive ASCII coast. A prismatic wave draws the copy, controls, and illustrations in color as it passes. A sun or moon switches the theme, and a Gilroy outline is traced across breaking surf in the footer.

## Preview

The site uses HTML, CSS, and native JavaScript modules. It needs no build step or runtime packages. Run this command from the repository root, then open [the local preview](http://127.0.0.1:8062/).

```sh
python3 -m http.server 8062 --bind 127.0.0.1
```

If port 8062 is already in use, verify the server is serving this checkout or choose another port.

## Source map

| Area | Files |
| --- | --- |
| Copy, semantic headings, profile links, wordmark paths, and search metadata | [index.html](index.html) |
| Layout, colors, wordmark tracing, opening sweep, and glass surfaces | [style.css](style.css) |
| Opening outlines and one-time traces below the fold | [arrival-ink.js](arrival-ink.js) |
| Pointer and touch refraction on ASCII illustrations and stills | [ascii-hover.js](ascii-hover.js), [ascii-refraction.js](ascii-refraction.js) |
| Glass cursor, local letter outlines, and ASCII particles | [spectrum-cursor.js](spectrum-cursor.js), [cursor-effects.css](cursor-effects.css), [glass cursor](assets/cursor-glass.svg), [glass hand](assets/cursor-hand.svg), [etch palette](assets/cursor-spectrum.svg) |
| Portrait glass interaction and radial displacement field | [portrait-glass.js](portrait-glass.js), [portrait-refraction.png](assets/portrait-refraction.png) |
| Windmill, pointer and touch refraction, and the still poster | [coastal-scene.js](coastal-scene.js), [ascii-refraction.js](ascii-refraction.js), [coastal-still.svg](assets/coastal-still.svg) |
| Stars, clouds, supernova, and sailboat motion | [margin-sky.svg](assets/margin-sky.svg), [supernova-ascii.svg](assets/supernova-ascii.svg), [coastal-motion.js](coastal-motion.js) |
| Supernova burst and studio-link vortex | [stellar-motion.js](stellar-motion.js), [stellar-art.js](stellar-art.js) |
| Theme preference, ASCII control, and transition | [theme.js](theme.js), [theme-glyph.js](theme-glyph.js), [theme-burst.js](theme-burst.js) |
| Dock and link feedback, footer wordmark, and footer surf | [glass-motion.js](glass-motion.js), [press-feedback.js](press-feedback.js), [footer-wordmark.js](footer-wordmark.js), [storm-ocean.js](storm-ocean.js), [storm-ocean.svg](assets/storm-ocean.svg) |

## Verification

Run the repository smoke check, JavaScript syntax checks, and whitespace checks from the repository root. The smoke check uses only Python’s standard library. Node is used for syntax checking, and the site itself needs neither tool in the browser.

```sh
python3 scripts/check-site.py
for file in ./*.js; do node --check "$file" || exit; done
git diff --check HEAD
```

For changes to layout or motion, review the preview at 320 px, 390 px, and desktop width. Check both themes, keyboard navigation, and the system’s reduced-motion setting. The theme follows the system until a selection is saved. Verify that the title settles without shifting the page, that the mill responds to pointer and touch, and that the footer only animates while visible. On desktop, check that the glass hand returns over a control after a theme change, even if the pointer stays still. With reduced motion, the title is already drawn and the ASCII scenes and glass cursor are still. With JavaScript disabled, the copy, links, and scene posters remain available.

## Assets

The glass portrait uses the original crop at rest and the expanded landscape
to supply pixels at the edges of the moving lens. App faces come from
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

GitHub Pages publishes the root of `main` on [thibautmelen.com](https://thibautmelen.com/). The `CNAME` file records the custom domain, and Scaleway manages DNS. HTTPS is enforced and `www` redirects to the apex domain.

A preview branch push stores the reviewed revision on GitHub. A production release updates `main` separately. For a release, verify the Pages build points to the intended commit, then check the homepage and the HTTPS redirect from `www`. When a release tag is requested, tag the deployed commit after verification.

## Search and sharing

The canonical homepage is `https://thibautmelen.com/`. Keep that URL consistent in the HTML head, structured data, and `sitemap.xml`. Keep the `ProfilePage` data and personal profile links in sync with the visible page. The `robots.txt` file announces the sitemap and allows crawlers to fetch the page and its assets.

After publishing SEO changes, verify the live URL, sitemap, favicon, and share image. Use the verified [Google Search Console](https://search.google.com/search-console/) property for sitemap submission and URL Inspection when requested.

## Working with Codex

[AGENTS.md](AGENTS.md) holds repository-wide instructions. Open this checkout as the workspace and invoke `$thibautmelen-portfolio` for the preview, stabilization, or release workflow. [Project skill](.agents/skills/thibautmelen-portfolio/SKILL.md)
