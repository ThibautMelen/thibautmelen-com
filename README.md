# thibautmelen-com

Thibaut Mélen’s one-page portfolio follows an interactive ASCII coast. A prismatic wave draws the copy, controls, and illustrations in color as it passes. A sun or moon switches the theme, and a Gilroy outline is traced across breaking surf in the footer.

## Preview

The site uses HTML, CSS, and native JavaScript modules. It needs no build step or runtime packages. Run this command from the repository root, then open the local preview. [Preview](http://127.0.0.1:8062/)

```sh
python3 -m http.server 8062 --bind 127.0.0.1
```

If port 8062 is already in use, verify the server is serving this checkout or choose another port.

## Source map

| Area | Files |
| --- | --- |
| Copy, semantic headings, profile links, wordmark paths, and search metadata | [index.html](index.html) |
| Layout, colors, wordmark tracing, opening sweep, and glass surfaces | [style.css](style.css) |
| Opening outlines and color fill in the initial viewport | [arrival-ink.js](arrival-ink.js) |
| Pointer and touch refraction on ASCII illustrations and stills | [ascii-hover.js](ascii-hover.js), [ascii-refraction.js](ascii-refraction.js), [radial feather](assets/ascii-prism-feather.svg) |
| Glass cursor, scroll spring, letter reflections, and ASCII particles | [spectrum-cursor.js](spectrum-cursor.js), [cursor-effects.css](cursor-effects.css), [static glass](assets/cursor-glass.png), [glass hand](assets/cursor-hand.svg), [etch palette](assets/cursor-spectrum.svg), [mirror field](assets/cursor-mirror.svg) |
| Portrait glass, photo reveal, and refraction | [portrait-glass.js](portrait-glass.js), [LinkedIn portrait](assets/thibaut-linkedin.webp), [portrait extension](assets/thibaut-avatar-surround.webp), [displacement field](assets/portrait-refraction.png) |
| Windmill, pointer and touch refraction, and the still poster | [coastal-scene.js](coastal-scene.js), [ascii-refraction.js](ascii-refraction.js), [coastal-still.svg](assets/coastal-still.svg) |
| Stars, clouds, and sailboat motion | [coastal-motion.js](coastal-motion.js), [sky](assets/margin-sky.svg), [sailboat](assets/margin-sailboat.svg) |
| Expertise section clouds | [coastal-motion.js](coastal-motion.js), [clouds](assets/expertise-clouds.svg) |
| Supernova burst and studio-link vortex | [stellar-motion.js](stellar-motion.js), [stellar-art.js](stellar-art.js) |
| Theme preference, ASCII control, and transition | [theme.js](theme.js), [theme-glyph.js](theme-glyph.js), [theme-burst.js](theme-burst.js) |
| Dock and link feedback, footer wordmark, and footer surf | [glass-motion.js](glass-motion.js), [press-feedback.js](press-feedback.js), [footer-wordmark.js](footer-wordmark.js), [storm-ocean.js](storm-ocean.js), [storm-ocean.svg](assets/storm-ocean.svg) |

## Loading and motion

- The opening starts with static text and SVG artwork. Its prism and texture are requested when the reveal is enabled. Input or navigation can interrupt it.
- The animated cursor and its palette load for fine, hover-capable pointers with motion enabled. The glass spring updates separately from text hit-testing, and scrolling reuses the current text line geometry until its layout changes.
- The portrait starts with its original crop. The LinkedIn photo loads on first hover or touch. With motion enabled, an ASCII scan reveals it inside the glass, while the extended illustration and displacement map supply refraction.
- The SuperNovae renderer loads on interaction. The footer renderer loads as the visitor approaches it and reuses projection buffers while drawing. The windmill and footer canvases stop drawing when offscreen or in a hidden tab.

## Verification

Run the repository smoke check, JavaScript syntax checks, and whitespace checks from the repository root. The smoke check covers deferred assets, outbound link behavior, and search metadata. It uses Python’s standard library. Node checks module syntax.

```sh
python3 scripts/check-site.py
for file in ./*.js; do node --check "$file" || exit; done
git diff --check HEAD
```

Review the preview at 320 px, 390 px, and desktop width in Chrome and WebKit. Check both themes, keyboard navigation, and reduced motion. The theme follows the system until a selection is saved.

- Let the intro settle, then scroll and check that content enters the viewport fully drawn. Reload and interrupt the intro with the keyboard. Check that the title holds its position and the mill reacts to pointer and touch.
- Hover over the boat to set it sailing. Move the pointer away and watch it continue off the right edge. A tap or keyboard activation also sets sail. In reduced motion, activation shows still waves.
- Scroll with the pointer stationary. The glass stretches and rebounds while the hit point stays fixed. Check the glass hand when a link scrolls under the pointer and when a theme change ends.
- Scroll while hovering SuperNovae Studio, then leave and re-enter the link during recovery. Check that the vortex stays aligned with the link and that the artwork settles on exit. Hold through the finale to check that all 22 props arrive and clear.
- Approach the footer, then leave it and return. Check that the surf stops offscreen and resumes when visible. The `#footer` fragment opens the scene directly.
- With JavaScript disabled, check the copy, native outbound links, and still posters.

For performance changes, compare cold page loads at the same viewport and motion setting. Record resource count and transferred bytes before and after. Check deferred assets again after activating the corresponding effect.

## Assets

The glass portrait uses the original crop at rest and the expanded landscape
to supply pixels at the edges of the moving lens. App faces come from
[SuperNovae](https://supernovae.studio/) (Chill and Gepeto),
[QR Code AI](https://qrcode-ai.com/), [Nika](https://nika.sh/), and the
[Pikomit project on Dribbble](https://dribbble.com/shots/18635102--Social-Consumer-App-Store-Messenger-Community-Feed).
The accent is SuperNovae’s primary brand blue, `#0400FF`.
The profile buttons use generated 3D WebP badges based on the original social marks.
The GitHub badge uses the Invertocat from [GitHub’s Brand Toolkit](https://brand.github.com/foundations/logo) as its reference.

The whole Gilroy family (20 styles, WOFF2 and WOFF) sits in `assets/fonts/gilroy/` with its
`@font-face` sheet, from the studio brand pack, under the studio grant `SNGL-1.1`
(`assets/fonts/FONT-LICENSE.txt`): conversion, self-hosting and use on this site are covered, and
the pack also carries OTF, TTF and EOT for other targets. The page uses Light for body text and
ExtraBold for headings and controls; every other weight is available.

## Production

GitHub Pages publishes the root of `main` on [thibautmelen.com](https://thibautmelen.com/). The `CNAME` file records the custom domain, and Scaleway manages DNS. HTTPS is enforced and `www` redirects to the apex domain.

A preview branch push stores the reviewed revision on GitHub. A production release updates `main` separately. For a release, verify the Pages build points to the intended commit, then check the homepage and the HTTPS redirect from `www`. When a release tag is requested, tag the deployed commit after verification.

## Search and sharing

The canonical homepage is `https://thibautmelen.com/`. Keep that URL consistent in the HTML head, structured data, and `sitemap.xml`. Keep the page description, `ProfilePage` data, and profile links in sync with the visible introduction. Update the sitemap’s `lastmod` when the homepage copy, links, or structured data change substantially. The `robots.txt` file announces the sitemap and allows crawlers to fetch the page and its assets.

Open Graph and X share the [1200 × 630 coastal artwork](assets/og-portfolio-tide.jpg). When the artwork changes, use a new filename and update both image URLs, descriptions, and dimensions together.

After publishing SEO changes, verify the live URL, sitemap, favicon, and share image. Use the verified [Google Search Console](https://search.google.com/search-console/) property for sitemap submission and URL Inspection when requested.

## Working with Codex

[AGENTS.md](AGENTS.md) holds repository-wide instructions. Open this checkout as the workspace and invoke `$thibautmelen-portfolio` for the preview, stabilization, or release workflow. [Project skill](.agents/skills/thibautmelen-portfolio/SKILL.md)
