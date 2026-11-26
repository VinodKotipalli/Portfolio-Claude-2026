# Saivinod Kotipalli — 3D Portfolio

Interactive 3D portfolio for an AWS DevOps Engineer, built with **Three.js**, **GSAP ScrollTrigger** and plain HTML/CSS/JS. No build step.

## Highlights
- WebGL particle system (~11k particles) that morphs into a different shape per section — sphere, cloud, server-rack lattice, helix, torus knot, rings, galaxy, wave
- Orbiting AWS / DevOps service nodes with hover tooltips and animated data packets, bloom post-processing
- Pinned horizontal project showcase (desktop) with animated architecture, pipeline and dashboard visuals
- Draggable 3D skill sphere, timeline, counters, filterable certification cards, custom cursor, magnetic buttons
- Responsive, `prefers-reduced-motion` aware, graceful fallback if WebGL or CDNs are unavailable

## Run locally
```bash
python -m http.server 8765
# open http://localhost:8765
```
(Modules need to be served over HTTP — opening `index.html` directly from disk won't load them.)

## Deploy
Upload `index.html`, `styles.css` and `main.js` to any static host (S3 + CloudFront, GitHub Pages, Netlify, Vercel…). Libraries and fonts load from public CDNs.

## Structure
| File | Purpose |
|---|---|
| `index.html` | Content and section markup |
| `styles.css` | Theme, layout, responsive rules |
| `main.js` | Three.js scene, particle morphing, scroll choreography, interactions |
