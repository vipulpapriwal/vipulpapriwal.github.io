# Vipul Papriwal

A static portfolio. The page is a grid. On a capable desktop it can open a 3D hall: three rooms (eBhagavadGeeta, bhāratamverse, Psych Sync) and photography as the window.

GitHub Pages serves these files as they are. There is no build step on the server.

## Add a piece

1. Export a WebP, at most 2400 px on the long edge, and a thumbnail whose long edge is 600 px named with `-600` before the extension.
2. Put both files in `img/<section>/` (`ebhagavadgeeta`, `bharatamverse`, `psychsync`, or `photography`).
3. Add an entry to `manifest.json` in that section’s order. Fields: `section`, `order`, `web`, `thumb`, `width`, `height`, `web_size`, `thumb_size`, `title`, `alt`.
4. From the repo root, run `python3 scripts/build.py`. It rewrites the grid in `index.html`.

One photograph is left out on purpose. Don’t add it back unless Vipul says so.

## 3D gallery / grid

The grid is the page. `gallery3d.js` loads only after a choice or a device check, from three.js r187 on jsDelivr (the only outside request). Orbit to look, click a frame to come closer and open it. Wall, Grid and Helix rearrange the room you’re in. Walk is optional and off by default.

The choice is remembered on this browser. Phones and other small or touch screens stay on the grid: the switch is not shown, and three.js is not downloaded. Reduced motion and low-power desktops stay on the grid too.
