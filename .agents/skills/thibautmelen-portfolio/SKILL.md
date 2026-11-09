---
name: thibautmelen-portfolio
description: Work on the thibautmelen.com portfolio preview, stabilize its ASCII scenes and controls, or verify an authorized GitHub Pages release. Use for this portfolio's layout, motion, accessibility, SEO, and preview branch delivery.
---

# Thibaut Mélen portfolio

Start at the Git root. Confirm the checkout and branch against the `ThibautMelen/thibautmelen-com` remote. Open the [README](../../../README.md) for file ownership and commands.

## Design iteration

- Look at the current local page and the user's latest reference before editing. Use the reading rail, Gilroy type, and coastal ASCII palette as defaults. Preserve the relationship between the sweep, the windmill, the name, and the pitch unless the brief changes it.
- Use the source map to edit the owning effect. Keep simulated ASCII in the canvas and its no-JavaScript fallback in SVG. When scene geometry changes, inspect both versions at desktop and mobile widths.
- Check one full page load and one interaction in the affected area. For the windmill, compare pointer tracking with touch refraction and make sure a tap can release without stopping the rotation. For theme changes, test keyboard activation, a quick second toggle, persistence after reload, and reduced motion. For footer changes, scroll out of view and verify the frames stop.

## Stabilization and preview delivery

- Reuse the README checks. Test the exact affected visual states in both themes and at a narrow viewport. Reproduce functional failures before fixing them. Keep temporary harnesses, screenshots, and recordings outside the repository.
- Compare the same local page and interaction before and after a performance change. Record the viewport, browser, and measured work, such as cold resource bytes, geometry reads, or canvas draws. Verify the visible effect and its reduced-motion fallback alongside the measurement.
- Report separately what passed in browser, what passed statically, and what remains unverified. A preview on port 8062, a local commit, and a branch on GitHub are three distinct states.
- When asked to push, confirm the remote and preview branch, stage exact paths, inspect the staged diff, and verify the remote branch points to the intended commit after pushing.

## Production delivery

- For an authorized release, verify the current Pages source, then compare the preview commit with the production branch. Check the deployed commit, live HTTPS homepage, and `www` redirect before reporting success.
- For a search or sharing change, compare the live canonical URL, profile data, sitemap, and share image with the deployed revision. Record sitemap submission and indexing requests separately from actual indexing.
