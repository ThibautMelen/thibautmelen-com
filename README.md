# thibautmelen-com

Thibaut Mélen’s one-page portfolio. Plain HTML, CSS and JavaScript with a custom vector illustration and self-hosted Manrope.

## Preview

From the repository root, run `python3 -m http.server 8000` and open `http://localhost:8000`.

The repository root is the static site. No build step or runtime dependencies are required.

## Deploy

GitHub Pages publishes the root of `main` on push. The site is hosted at
[thibautmelen.com](https://thibautmelen.com/), with DNS managed at Scaleway.
The `CNAME` file assigns the custom domain to this repository.
