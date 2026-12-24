# Tallow

A night museum with four marble sculptures and no lamps. The visitor carries the only light. A portfolio concept; see [CREDITS.md](CREDITS.md) for the scans and their terms.

```sh
npm install
npm run dev
npm run build   # static site in dist/
```

- `?fps=1` shows frame time, render scale and the graphics card.
- `?flat` shows the still version that browsers without WebGL get.
- `tools/` holds the scripts that turned the original scans into `public/models`. The original scans are not in this repository.

The render resolution never drops. If frames are slow, shadows get fewer samples and a smaller map, then the meshes get lighter.
