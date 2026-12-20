# RootSense

The site for RootSense, Xylem Lab's soil moisture ground-truth network in East Africa.
Live at https://xylem-lab.github.io/rootsense/

Plain HTML, CSS and JS. No build step: open `index.html` through any static server.

- `js/stack.js`: the scroll descent, from a 3 km satellite cell down to the probe.
- `js/field3d.js`: the 200 m field in WebGL (three.js r184, vendored in `js/vendor/three`).
- `tools/`: scripts that bake the imagery, soil texture, station data and tree positions.

Imagery: Esri World Imagery.
