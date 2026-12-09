/* =========================================================
   Saivinod Kotipalli — cinematic portfolio
   Viewfinder preloader · photo hero · scroll choreography
   ========================================================= */

const $ = (s, c = document) => c.querySelector(s);
const $$ = (s, c = document) => [...c.querySelectorAll(s)];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;

const TOUCH = matchMedia('(hover: none), (pointer: coarse)').matches;
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobile = () => innerWidth < 900;
const gsap = window.gsap;
const ST = window.ScrollTrigger;
if (gsap && ST) gsap.registerPlugin(ST);

/* =========================================================
   0. SMOOTH SCROLL (Lenis)
   Lenis drives the real scroll position, so ScrollTrigger and the
   progress bar keep reading window.scrollY as usual.
   ========================================================= */
let lenis = null;
const scrollLock = (on) => { if (lenis) on ? lenis.stop() : lenis.start(); };

function initSmoothScroll() {
  const Lenis = window.Lenis;
  if (!Lenis || REDUCED) return;

  lenis = new Lenis({
    duration: 1.15,
    easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
    wheelMultiplier: 1,
    touchMultiplier: 1.6,
    smoothWheel: true,
    syncTouch: false, // native momentum on phones beats emulating it
  });

  if (gsap && ST) {
    lenis.on('scroll', ST.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  } else {
    const raf = (t) => { lenis.raf(t); requestAnimationFrame(raf); };
    requestAnimationFrame(raf);
  }

  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || a.hasAttribute('data-door') || a.target === '_blank') return;
    const href = a.getAttribute('href');
    if (!href || href === '#') return;
    const el = href === '#top' ? null : document.querySelector(href);
    if (href !== '#top' && !el) return;
    e.preventDefault();
    document.body.classList.remove('menu-open');
    lenis.scrollTo(el || 0, { offset: el ? -10 : 0, duration: 1.3 });
    history.replaceState(null, '', href);
  });

  lenis.stop(); // held until the intro finishes
  window.lenis = lenis; // handle for debugging and automated checks
}

/* =========================================================
   1. STAR TRAILS — thin arcs turning slowly around a pole
   ========================================================= */
function starTrails(canvas, { cx = 0.78, cy = 0.12, count = 80, speed = 0.00007 } = {}) {
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  let w = 0, h = 0, arcs = [], rot = 0, raf = 0, last = 0, onScreen = true, alive = true;

  const build = () => {
    const R = Math.hypot(w, h);
    arcs = Array.from({ length: count }, () => ({
      r: (0.04 + Math.random() * 0.95) * R,
      a: Math.random() * Math.PI * 2,
      sweep: (0.05 + Math.random() * 0.5),
      o: 0.05 + Math.random() * 0.45,
      lw: Math.random() < 0.18 ? 1.5 : 0.8,
    }));
  };
  const resize = () => {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    w = r.width; h = r.height;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    build();
  };

  const frame = (t) => {
    if (!alive) return;
    raf = requestAnimationFrame(frame);
    if (!onScreen || document.hidden) return;
    if (t - last < 16) return; // cap at ~60fps
    const dt = last ? t - last : 16;
    last = t;
    rot += speed * dt;
    ctx.clearRect(0, 0, w, h);
    const ox = w * cx, oy = h * cy;
    ctx.lineCap = 'round';
    for (const s of arcs) {
      ctx.beginPath();
      ctx.strokeStyle = `rgba(244,241,234,${s.o})`;
      ctx.lineWidth = s.lw;
      ctx.arc(ox, oy, s.r, s.a + rot, s.a + rot + s.sweep);
      ctx.stroke();
    }
  };

  resize();
  addEventListener('resize', resize, { passive: true });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; }).observe(canvas);
  }
  raf = requestAnimationFrame(frame);
  return { resize, stop: () => { alive = false; cancelAnimationFrame(raf); } };
}

/* =========================================================
   2. PART 1 — CAMERA VIEWFINDER PRELOADER
   ========================================================= */
function runPreloader() {
  const pl = $('#preloader');
  const skip = $('.skip-intro');
  const done = () => {
    try { sessionStorage.setItem('preloaderSeen', '1'); } catch (e) { /* storage blocked */ }
    pl && pl.remove();
    skip && skip.remove();
  };

  if (!pl || document.documentElement.classList.contains('no-intro') || !gsap || REDUCED) {
    done();
    return Promise.resolve();
  }

  const trails = starTrails($('.pl-trails'), { cx: 0.74, cy: 0.1, count: 80 });
  const photo = $('.pl-photo', pl), reticle = $('.pl-reticle', pl), time = $('.pl-time', pl);
  const corners = $$('.pl-corner', pl), hud = $('.pl-hud', pl), flash = $('.pl-flash', pl);

  // running timecode with frame-ish digits
  let t0 = performance.now(), tick = 0;
  const clock = setInterval(() => {
    const ms = performance.now() - t0;
    const s = Math.floor(ms / 1000), f = Math.floor((ms % 1000) / 1000 * 24);
    time.textContent = `00:${String(s).padStart(2, '0')}:${String(f).padStart(2, '0')}`;
    tick++;
  }, 40);

  return new Promise((resolve) => {
    const finish = () => { clearInterval(clock); trails && trails.stop(); done(); resolve(); };
    skip && skip.addEventListener('click', () => { tl.kill(); finish(); }, { once: true });

    const tl = gsap.timeline({ onComplete: finish });
    tl
      // shutter flash
      .set(flash, { opacity: 1 })
      .to(flash, { opacity: 0, duration: 0.3, ease: 'power2.out' }, 0.08)
      // viewfinder brackets
      .fromTo(corners, { opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1, duration: 0.5, stagger: 0.05, ease: 'power3.out' }, 0.1)
      .fromTo(hud, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.5 }, 0.3)
      // autofocus: hunt, jitter, then lock
      .fromTo(reticle, { opacity: 0, scale: 1.6 }, { opacity: 1, scale: 1, duration: 0.45, ease: 'power3.out' }, 0.55)
      .to(reticle, { x: 5, y: -4, duration: 0.09, repeat: 5, yoyo: true, ease: 'none' }, 0.95)
      .add(() => reticle.classList.add('lock'), 1.5)
      .fromTo(reticle, { opacity: 1 }, { opacity: 0.25, duration: 0.1, repeat: 1, yoyo: true }, 1.5)
      // the photo develops
      .to(photo, { filter: 'brightness(1) contrast(1)', duration: 1.8, ease: 'power2.out' }, 1.6)
      .to('.pl-trails', { opacity: 1, duration: 1.4, ease: 'power1.out' }, 1.7)
      .to(reticle, { opacity: 0, duration: 0.4 }, 2.6)
      // the frame opens out into the page
      .to(hud, { opacity: 0, duration: 0.4 }, 2.9)
      .to(corners, { opacity: 0, duration: 0.4 }, 2.9)
      .to('.pl-finder', { scale: 2.6, opacity: 0, duration: 0.9, ease: 'power2.inOut' }, 3.0)
      .to(pl, { opacity: 0, duration: 0.5 }, 3.3);
  });
}

/* =========================================================
   3. PART 2 — HERO: name fit, hand-drawn ink, parallax
   ========================================================= */

// Scale the name so its longest line spans the viewport.
function fitHeroName() {
  const probe = $('.hero-name--back .hn-inner');
  if (!probe) return;
  const fills = $$('.hn-fill', probe);
  if (!fills.length) return;
  // On desktop the name shares the viewport with the callout labels, so it takes
  // the middle two thirds and the labels get the margins either side.
  const target = innerWidth * (mobile() ? 0.92 : 0.66);
  document.documentElement.style.setProperty('--name-size', '100px');
  const widest = Math.max(...fills.map((f) => f.getBoundingClientRect().width));
  if (!widest) return;
  document.documentElement.style.setProperty('--name-size', `${(target / widest * 100).toFixed(1)}px`);
  // publish the rendered width so the labels can size themselves to what is left
  document.documentElement.style.setProperty('--name-w', `${Math.round(target)}px`);
  fitHeroPhoto();
}

// The figure fills the space under the name, so the name is never covered.
// The ratio is read from the image itself, so any cutout (standing or
// seated) drops in without touching the CSS.
function fitHeroPhoto() {
  const name = $('.hero-name--back .hn-inner'), img = $('.hero-photo'), pin = $('.hero-pin');
  if (!name || !img || !pin) return;
  const ratio = img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 509 / 1508;
  const vh = pin.clientHeight || innerHeight;
  const top = name.getBoundingClientRect().bottom - pin.getBoundingClientRect().top;
  const gap = vh * (mobile() ? 0.015 : 0.02);
  let h = Math.max(vh * 0.38, vh - top - gap);
  // a seated or wide photo must not overflow the viewport width either
  h = Math.min(h, (innerWidth * (mobile() ? 0.94 : 0.62)) / ratio);
  const root = document.documentElement.style;
  root.setProperty('--name-bottom', `${Math.round(top)}px`); // callouts anchor below this
  root.setProperty('--photo-h', `${Math.round(h)}px`);
  root.setProperty('--photo-w', `${Math.round(h * ratio)}px`);
}

const SVGNS = 'http://www.w3.org/2000/svg';
const mk = (tag, attrs) => {
  const el = document.createElementNS(SVGNS, tag);
  for (const k in attrs) el.setAttribute(k, attrs[k]);
  return el;
};

// Curved arrows from each handwritten label to a point on the figure,
// plus the two sketch loops. All geometry measured live so it stays
// right at any viewport size.
function buildInk() {
  const svg = $('.hero-ink'), card = $('.hero-card'), photo = $('.hero-photo');
  if (!svg || !card || !photo) return [];
  const cr = card.getBoundingClientRect(), pr = photo.getBoundingClientRect();
  if (!pr.width || !pr.height) return [];

  svg.setAttribute('viewBox', `0 0 ${cr.width} ${cr.height}`);
  svg.innerHTML = '';
  const drawn = [];

  $$('.note').forEach((note) => {
    if (getComputedStyle(note).display === 'none') return;
    const [ax, ay] = (note.dataset.anchor || '50,20').split(',').map(Number);
    const side = note.dataset.side === 'left' ? 1 : -1;
    const nr = note.getBoundingClientRect();

    // start at the label's inner edge, end just shy of the body point
    const sx = (side === 1 ? nr.right : nr.left) - cr.left + side * 10;
    const sy = nr.top - cr.top + nr.height * 0.62;
    const tx = pr.left - cr.left + pr.width * ax / 100;
    const ty = pr.top - cr.top + pr.height * ay / 100;

    const dx = tx - sx, dy = ty - sy, dist = Math.hypot(dx, dy) || 1;
    const gap = 13;
    const ex = tx - dx / dist * gap, ey = ty - dy / dist * gap;
    const bow = Math.min(95, dist * 0.34) * side;

    // a slightly wobbly cubic so it reads as hand-drawn
    const c1x = sx + dx * 0.28 - bow * 0.15, c1y = sy + dy * 0.08 + bow * 0.55;
    const c2x = sx + dx * 0.74 + bow * 0.3, c2y = sy + dy * 0.72 - bow * 0.1;
    const p = mk('path', { d: `M${sx},${sy} C${c1x},${c1y} ${c2x},${c2y} ${ex},${ey}` });
    svg.appendChild(p);

    // arrowhead aligned to the curve's exit tangent
    const ang = Math.atan2(ey - c2y, ex - c2x);
    const hl = 9, spread = Math.PI * 0.82;
    const head = mk('path', {
      d: `M${ex + Math.cos(ang + spread) * hl},${ey + Math.sin(ang + spread) * hl} L${ex},${ey} L${ex + Math.cos(ang - spread) * hl},${ey + Math.sin(ang - spread) * hl}`,
    });
    svg.appendChild(head);
    drawn.push({ note, paths: [p, head] });
  });

  // sketch loops around the head and chest
  const loops = [
    mk('ellipse', {
      class: 'loop',
      cx: pr.left - cr.left + pr.width * 0.5, cy: pr.top - cr.top + pr.height * 0.068,
      rx: pr.width * 0.34, ry: pr.height * 0.058,
      transform: `rotate(-7 ${pr.left - cr.left + pr.width * 0.5} ${pr.top - cr.top + pr.height * 0.068})`,
    }),
    mk('ellipse', {
      class: 'loop',
      cx: pr.left - cr.left + pr.width * 0.5, cy: pr.top - cr.top + pr.height * 0.3,
      rx: pr.width * 0.5, ry: pr.height * 0.085,
      transform: `rotate(4 ${pr.left - cr.left + pr.width * 0.5} ${pr.top - cr.top + pr.height * 0.3})`,
    }),
  ];
  loops.forEach((l) => svg.appendChild(l));
  return { drawn, loops };
}

let inkDrawn = false;
function drawInk() {
  const built = buildInk();
  inkDrawn = true;
  if (!built || !built.drawn) return;
  const { drawn, loops } = built;

  if (!gsap || REDUCED) {
    $$('.note').forEach((n) => (n.style.opacity = 1));
    return;
  }

  // arrows draw themselves on, each label fading up as its arrow lands
  drawn.forEach((d, i) => {
    const at = i * 0.25;
    d.paths.forEach((p) => {
      const len = p.getTotalLength ? p.getTotalLength() : 200;
      gsap.set(p, { strokeDasharray: len, strokeDashoffset: len });
      gsap.to(p, { strokeDashoffset: 0, duration: 0.55, ease: 'power2.inOut', delay: at });
    });
    gsap.fromTo(d.note, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.5, ease: 'power2.out', delay: at + 0.35 });
  });

  // the loops are a quick sketch — drawn, held, then rubbed out
  loops.forEach((l, i) => {
    const len = l.getTotalLength ? l.getTotalLength() : 400;
    gsap.set(l, { strokeDasharray: len, strokeDashoffset: len, opacity: 0.8 });
    gsap.to(l, { strokeDashoffset: 0, duration: 0.7, ease: 'power2.inOut', delay: 0.15 + i * 0.18 });
    gsap.to(l, { opacity: 0, duration: 0.5, delay: 1.9 + i * 0.1 });
  });
}

// pointer parallax: the name drifts against the figure.
// Written by hand rather than with quickTo because --ph-x/--ph-y feed a calc()
// and so must always carry a unit; GSAP would write them unitless.
function initHeroParallax() {
  if (TOUCH || REDUCED) return;
  const card = $('.hero-card'), inners = $$('.hn-inner');
  if (!card) return;
  let tx = 0, ty = 0, cx = 0, cy = 0;
  addEventListener('pointermove', (e) => {
    tx = (e.clientX / innerWidth - 0.5) * 2;
    ty = (e.clientY / innerHeight - 0.5) * 2;
  }, { passive: true });
  (function loop() {
    requestAnimationFrame(loop);
    cx = lerp(cx, tx, 0.07); cy = lerp(cy, ty, 0.07);
    card.style.setProperty('--ph-x', `${(-cx * 4).toFixed(2)}px`);
    card.style.setProperty('--ph-y', `${(-cy * 4).toFixed(2)}px`);
    const n = `translate(${(-cx * 8).toFixed(2)}px, ${(-cy * 8).toFixed(2)}px)`;
    inners.forEach((el) => { el.style.transform = n; });
  })();
}

function heroIntro() {
  const done = () => { drawInk(); };
  if (!gsap || REDUCED) {
    $$('[data-hero]').forEach((e) => (e.style.opacity = 1));
    done();
    return;
  }
  gsap.timeline()
    .fromTo('.hn-fill', { yPercent: 115 }, { yPercent: 0, duration: 1.35, stagger: 0.09, ease: 'expo.out' })
    .fromTo('.hero-photo-wrap', { opacity: 0, y: 46 }, { opacity: 1, y: 0, duration: 1.3, ease: 'expo.out' }, '-=1.15')
    .fromTo('[data-hero]', { opacity: 0, y: 26 }, { opacity: 1, y: 0, duration: 0.9, stagger: 0.07, ease: 'power3.out' }, '-=1.0')
    .fromTo('.nav', { opacity: 0, y: -18 }, { opacity: 1, y: 0, duration: 0.9 }, '-=1.0')
    .fromTo('.hero-stage .scroll-cue', { opacity: 0 }, { opacity: 1, duration: 0.7 }, '-=0.7')
    .add(done, '-=0.5');
}

/* =========================================================
   4. SCROLL CHOREOGRAPHY
   ========================================================= */
function splitWords(root) {
  $$('[data-split]', root).forEach((el) => {
    const walk = (node) => {
      [...node.childNodes].forEach((ch) => {
        if (ch.nodeType === 3) {
          const frag = document.createDocumentFragment();
          ch.textContent.split(/(\s+)/).forEach((w) => {
            if (!w) return;
            if (/^\s+$/.test(w)) { frag.appendChild(document.createTextNode(' ')); return; }
            const o = document.createElement('span'); o.className = 'word';
            const i = document.createElement('span'); i.textContent = w; o.appendChild(i); frag.appendChild(o);
          });
          ch.replaceWith(frag);
        } else if (ch.nodeType === 1) walk(ch);
      });
    };
    walk(el);
  });
}

function countUp(el) {
  const end = parseFloat(el.dataset.count), dec = parseInt(el.dataset.dec || '0', 10);
  if (!gsap || REDUCED) { el.textContent = end.toFixed(dec); return; }
  const o = { v: 0 };
  gsap.to(o, { v: end, duration: 1.8, ease: 'power3.out', onUpdate: () => (el.textContent = o.v.toFixed(dec)) });
}

// Part 5: every word of the statement lights up in sequence
function buildStatement() {
  const p = $('[data-statement]');
  if (!p) return;
  const walk = (node) => {
    [...node.childNodes].forEach((ch) => {
      if (ch.nodeType === 3) {
        const frag = document.createDocumentFragment();
        ch.textContent.split(/(\s+)/).forEach((w) => {
          if (!w) return;
          if (/^\s+$/.test(w)) { frag.appendChild(document.createTextNode(' ')); return; }
          const s = document.createElement('span'); s.className = 'w'; s.textContent = w;
          frag.appendChild(s);
        });
        ch.replaceWith(frag);
      } else if (ch.nodeType === 1 && !ch.classList.contains('inline-face')) walk(ch);
    });
  };
  walk(p);
  const face = $('.inline-face', p);
  if (face) face.classList.add('w');
}

function setupScroll() {
  if (!gsap || !ST) {
    $$('[data-reveal]').forEach((e) => (e.style.opacity = 1));
    $$('[data-count]').forEach(countUp);
    $$('.w').forEach((w) => (w.style.opacity = 1));
    $$('.story-left, .story-right').forEach((e) => (e.style.opacity = 1));
    return;
  }

  /* ---- Part 3: hero shrinks into a rounded photo card, page turns to paper ---- */
  const stage = $('.hero-stage');
  if (stage && !REDUCED) {
    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: stage, start: 'top top', end: 'bottom bottom',
        scrub: 0.6, invalidateOnRefresh: true,
      },
    });
    // hero furniture blurs away first
    tl.to(['.hero-name', '.hero-notes', '.hero-ink', '.hero-intro', '.hero-socials', '.hero-stage .scroll-cue'],
      { opacity: 0, filter: 'blur(12px)', duration: 0.26, ease: 'power2.in' }, 0)
      // the frame crops to a portrait card
      .to('.hero-card', { '--ct': '14%', '--cb': '14%', '--cx': '32%', '--cr': '28px', duration: 0.42, ease: 'power2.inOut' }, 0.14)
      // and the figure scales down to sit inside it
      // scale is worked out from the photo's real height so the figure fills ~72% of the card
      .to('.hero-photo', {
        y: () => -innerHeight * 0.15,
        scale: () => Math.min(1, (innerHeight * 0.72 * 0.72) / ($('.hero-photo').offsetHeight || innerHeight)),
        transformOrigin: 'bottom center', duration: 0.42, ease: 'power2.inOut',
      }, 0.14)
      // the story text slides in to flank the card
      .fromTo('.story-left', { opacity: 0, x: -70 }, { opacity: 1, x: 0, duration: 0.2, ease: 'power3.out' }, 0.56)
      .fromTo('.story-right', { opacity: 0, x: 70 }, { opacity: 1, x: 0, duration: 0.2, ease: 'power3.out' }, 0.62);

  } else if (stage) {
    $$('.story-left, .story-right').forEach((e) => (e.style.opacity = 1));
    $('.nav').classList.add('on-paper');
  }

  /* ---- Part 5: statement words light up on scrub ---- */
  const words = $$('[data-statement] .w');
  if (words.length && !REDUCED) {
    gsap.to(words, {
      opacity: 1, ease: 'none', stagger: 1,
      scrollTrigger: { trigger: '[data-statement]', start: 'top 78%', end: 'bottom 55%', scrub: true },
    });
  } else {
    words.forEach((w) => (w.style.opacity = 1));
  }

  /* ---- Part 6+7: circle wipes between the full-bleed project sections ---- */
  const wipeStage = $('.wipe-stage'), panels = $$('.proj-full');
  if (wipeStage && panels.length && !REDUCED && !mobile()) {
    panels.forEach((p) => {
      const [wx, wy] = (p.dataset.wipe || '80 85').split(/\s+/);
      p.style.setProperty('--wx', wx + '%');
      p.style.setProperty('--wy', wy + '%');
      p.style.setProperty('--wipe', '0%');
    });
    ST.create({
      trigger: wipeStage, start: 'top top', end: 'bottom bottom', scrub: 0.4, invalidateOnRefresh: true,
      onUpdate: (self) => {
        panels.forEach((p, i) => {
          const t = clamp(self.progress * panels.length - i, 0, 1);
          p.style.setProperty('--wipe', (t * 150).toFixed(1) + '%');
        });
      },
    });
  }

  /* ---- generic reveals ---- */
  ST.batch('[data-reveal]', {
    start: 'top 88%',
    onEnter: (els) => gsap.fromTo(els,
      { opacity: 0, y: mobile() ? 24 : 44 },
      { opacity: 1, y: 0, duration: mobile() ? 0.7 : 1, ease: 'power3.out', stagger: 0.08, overwrite: true, clearProps: 'transform' }),
  });
  gsap.set('[data-reveal]', { opacity: 0 });

  /* ---- word-split headings ---- */
  $$('[data-split]').forEach((h) => {
    gsap.fromTo($$('.word > span', h), { yPercent: 110, rotate: 3 }, {
      yPercent: 0, rotate: 0, duration: 1.1, ease: 'expo.out', stagger: 0.04,
      scrollTrigger: { trigger: h, start: 'top 85%' },
    });
  });

  /* ---- lead paragraphs reveal word by word ---- */
  if (!REDUCED) {
    $$('[data-lines]').forEach((p) => {
      const words2 = [];
      const walk = (node) => [...node.childNodes].forEach((ch) => {
        if (ch.nodeType === 3) {
          const frag = document.createDocumentFragment();
          ch.textContent.split(/(\s+)/).forEach((w) => {
            if (!w) return;
            if (/^\s+$/.test(w)) { frag.appendChild(document.createTextNode(' ')); return; }
            const o = document.createElement('span'); o.className = 'word';
            const i = document.createElement('span'); i.textContent = w; o.appendChild(i);
            frag.appendChild(o); words2.push(i);
          });
          ch.replaceWith(frag);
        } else if (ch.nodeType === 1) walk(ch);
      });
      walk(p);
      gsap.fromTo(words2, { yPercent: 105, opacity: 0.15 }, {
        yPercent: 0, opacity: 1, ease: 'none', stagger: 0.12,
        scrollTrigger: { trigger: p, start: 'top 90%', end: 'bottom 62%', scrub: 0.6 },
      });
    });
  }

  /* ---- subtle parallax on the project visuals ---- */
  if (!REDUCED && !mobile()) {
    $$('[data-parallax]').forEach((el) => {
      const k = parseFloat(el.dataset.parallax) || 0.1;
      gsap.fromTo(el, { '--py': () => (-k * innerHeight * 0.5) + 'px' }, {
        '--py': () => (k * innerHeight * 0.5) + 'px', ease: 'none',
        scrollTrigger: { trigger: el.parentElement, start: 'top bottom', end: 'bottom top', scrub: true, invalidateOnRefresh: true },
      });
    });
  }

  /* ---- counters & timeline fill in the lower sections ---- */
  $$('[data-count]').forEach((el) => ST.create({ trigger: el, start: 'top 90%', once: true, onEnter: () => countUp(el) }));
  if ($('.tl-line span')) {
    gsap.to('.tl-line span', { scaleY: 1, ease: 'none', scrollTrigger: { trigger: '.timeline', start: 'top 70%', end: 'bottom 60%', scrub: true } });
  }
  if ($('.job-list')) {
    gsap.fromTo('.job-list li', { opacity: 0, x: -20 }, {
      opacity: 1, x: 0, stagger: 0.06, duration: 0.7, ease: 'power2.out', clearProps: 'transform',
      scrollTrigger: { trigger: '.job-list', start: 'top 80%' },
    });
  }

  addEventListener('load', () => ST.refresh());
  document.fonts && document.fonts.ready.then(() => ST.refresh());
}

/* =========================================================
   5. UI — cursor, magnetic, tilt, nav, theme, doors, content
   ========================================================= */
function initCursor() {
  if (TOUCH) return;
  const cur = $('.cursor'), dot = $('.cursor-dot'), ring = $('.cursor-ring'), label = $('.cursor-label');
  if (!cur) return;
  let x = innerWidth / 2, y = innerHeight / 2, rx = x, ry = y;
  addEventListener('pointermove', (e) => { x = e.clientX; y = e.clientY; cur.classList.add('ready'); }, { passive: true });
  (function loop() {
    rx = lerp(rx, x, 0.18); ry = lerp(ry, y, 0.18);
    dot.style.transform = `translate(${x}px, ${y}px)`;
    ring.style.transform = `translate(${rx}px, ${ry}px)`;
    requestAnimationFrame(loop);
  })();
  document.addEventListener('pointerover', (e) => {
    const lab = e.target.closest('[data-cursor]');
    const hov = e.target.closest('a, button, input, textarea, label, [data-tilt]');
    cur.classList.toggle('label', !!lab);
    label.textContent = lab ? lab.dataset.cursor : '';
    cur.classList.toggle('hover', !!hov && !lab);
  });
  document.addEventListener('mouseleave', () => cur.classList.add('hidden'));
  document.addEventListener('mouseenter', () => cur.classList.remove('hidden'));
}

function initMagnetic() {
  if (TOUCH || REDUCED) return;
  $$('[data-magnetic]').forEach((el) => {
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      el.style.transform = `translate(${dx * 0.25}px, ${dy * 0.3}px)`;
    });
    el.addEventListener('pointerleave', () => { el.style.transform = ''; });
  });
}

function initTilt() {
  $$('.glass').forEach((el) => {
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${e.clientX - r.left}px`);
      el.style.setProperty('--my', `${e.clientY - r.top}px`);
    }, { passive: true });
  });
  if (TOUCH || REDUCED) return;
  $$('[data-tilt]').forEach((el) => {
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
      el.style.transition = 'transform .12s linear';
      el.style.transform = `perspective(900px) rotateX(${-py * 8}deg) rotateY(${px * 10}deg) translateZ(0)`;
      el.style.setProperty('--hx', `${(px + 0.5) * 100}%`);
      el.style.setProperty('--hy', `${(py + 0.5) * 100}%`);
    });
    el.addEventListener('pointerleave', () => { el.style.transition = ''; el.style.transform = ''; });
  });
}

function initNav() {
  const nav = $('.nav'), bar = $('.progress span');
  const hasHero = !!$('.hero-stage');
  const onScroll = () => {
    nav.classList.toggle('scrolled', scrollY > 40);
    // cream over the dark hero, ink once the paper page shows through
    nav.classList.toggle('on-paper', !hasHero || scrollY > innerHeight * 0.55);
    const max = document.documentElement.scrollHeight - innerHeight;
    if (bar) bar.style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`;
  };
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  const btn = $('.menu-btn'), menu = $('.mobile-menu');
  const close = () => { document.body.classList.remove('menu-open'); btn.setAttribute('aria-expanded', 'false'); menu.setAttribute('aria-hidden', 'true'); };
  btn.addEventListener('click', () => {
    const open = document.body.classList.toggle('menu-open');
    btn.setAttribute('aria-expanded', String(open)); menu.setAttribute('aria-hidden', String(!open));
  });
  $$('a', menu).forEach((a) => a.addEventListener('click', close));
}

/* ---------- Theme switch with circular reveal ---------- */
function initTheme() {
  const root = document.documentElement, btn = $('.theme-btn'), meta = $('meta[name="theme-color"]');
  if (!btn) return;
  const apply = (t) => {
    root.dataset.theme = t;
    try { localStorage.setItem('theme', t); } catch (e) { /* storage blocked — theme still applies */ }
    if (meta) meta.setAttribute('content', t === 'light' ? '#f0f0ee' : '#04050a');
    btn.setAttribute('aria-label', t === 'light' ? 'Switch to dark theme' : 'Switch to light theme');
    btn.setAttribute('aria-pressed', String(t === 'light'));
  };
  btn.setAttribute('aria-pressed', String(root.dataset.theme === 'light'));
  btn.addEventListener('click', (e) => {
    const next = root.dataset.theme === 'light' ? 'dark' : 'light';
    const r = btn.getBoundingClientRect();
    const x = e.clientX || r.left + r.width / 2, y = e.clientY || r.top + r.height / 2;
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    btn.classList.remove('spin'); void btn.offsetWidth; btn.classList.add('spin');
    if (!document.startViewTransition || REDUCED) {
      root.classList.add('theme-anim'); apply(next);
      setTimeout(() => root.classList.remove('theme-anim'), 700);
      return;
    }
    root.classList.add('vt-run');
    const vt = document.startViewTransition(() => apply(next));
    vt.ready.then(() => {
      root.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 950, easing: 'cubic-bezier(.65,0,.35,1)', pseudoElement: '::view-transition-new(root)' },
      );
    }).catch(() => {});
    vt.finished.finally(() => root.classList.remove('vt-run'));
  });
}

/* ---------- Skills: draggable tag sphere ---------- */
function initTagSphere() {
  const box = $('#tagsphere'); if (!box) return;
  const tags = ['AWS', 'Terraform', 'Kubernetes', 'Amazon EKS', 'Docker', 'Helm', 'Prometheus', 'Grafana', 'Jenkins', 'GitHub Actions', 'Python', 'Java', 'Bash', 'EC2', 'S3', 'Lambda', 'RDS', 'ECR', 'Auto Scaling', 'SNS', 'CloudWatch', 'VPC', 'Route 53', 'ALB / NLB', 'NAT Gateway', 'CloudFront', 'Direct Connect', 'IAM', 'KMS', 'Secrets Manager', 'WAF', 'Shield', 'GuardDuty', 'Security Hub', 'CloudTrail', 'AWS Config', 'CloudFormation', 'Ansible', 'Dynatrace', 'Alertmanager', 'PromQL', 'Node Exporter', 'Git', 'GitLab', 'CodePipeline', 'MySQL', 'PostgreSQL', 'Linux', 'GitOps', 'SRE', 'Argo CD', 'NGINX Ingress', 'ELK'];
  const key = new Set(['AWS', 'Terraform', 'Kubernetes', 'Prometheus', 'Grafana', 'Jenkins', 'Docker', 'Amazon EKS']);
  const n = tags.length;
  const items = tags.map((t, i) => {
    const s = document.createElement('span'); s.textContent = t; if (key.has(t)) s.classList.add('hl');
    box.appendChild(s);
    const k = i + 0.5, phi = Math.acos(1 - 2 * k / n), th = Math.PI * (1 + Math.sqrt(5)) * k;
    return { el: s, x: Math.cos(th) * Math.sin(phi), y: Math.sin(th) * Math.sin(phi), z: Math.cos(phi) };
  });
  let zoomR = 0.4, ax = 0.0018, ay = 0.0032, drag = false, lx = 0, ly = 0, visible = false, hover = false;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(box);
  box.addEventListener('pointerenter', () => (hover = true));
  box.addEventListener('pointerleave', () => { hover = false; drag = false; });
  box.addEventListener('pointerdown', (e) => { drag = true; lx = e.clientX; ly = e.clientY; });
  addEventListener('pointerup', () => (drag = false));
  box.addEventListener('pointermove', (e) => {
    if (drag) { ay = (e.clientX - lx) * 0.0009; ax = -(e.clientY - ly) * 0.0009; lx = e.clientX; ly = e.clientY; }
    else if (!TOUCH) { const r = box.getBoundingClientRect(); ay = ((e.clientX - r.left) / r.width - 0.5) * 0.012; ax = -((e.clientY - r.top) / r.height - 0.5) * 0.012; }
  });
  (function loop() {
    requestAnimationFrame(loop);
    if (!visible) return;
    zoomR = lerp(zoomR, hover || drag ? 0.47 : 0.4, 0.08);
    const R = box.clientWidth * zoomR;
    if (!hover && !drag) { ax = lerp(ax, 0.0016, 0.02); ay = lerp(ay, 0.0028, 0.02); }
    const cx = Math.cos(ax), sx = Math.sin(ax), cy = Math.cos(ay), sy = Math.sin(ay);
    for (const it of items) {
      const { x, y, z } = it;
      const y1 = y * cx - z * sx, z1 = y * sx + z * cx;
      const x2 = x * cy + z1 * sy, z2 = -x * sy + z1 * cy;
      it.x = x2; it.y = y1; it.z = z2;
      const sc = 0.62 + (z2 + 1) * 0.3, op = 0.18 + (z2 + 1) * 0.41;
      it.el.style.transform = `translate(-50%,-50%) translate3d(${x2 * R}px, ${y1 * R}px, 0) scale(${sc})`;
      it.el.style.opacity = op.toFixed(2);
      it.el.style.zIndex = String(Math.round((z2 + 1) * 100));
    }
  })();
}

function initRollText() {
  $$('.nav-links a, .contact-links a, .footer a').forEach((el) => {
    const text = el.textContent;
    el.textContent = '';
    const roll = document.createElement('span'); roll.className = 'roll';
    const a = document.createElement('span'); a.textContent = text;
    const b = document.createElement('span'); b.textContent = text; b.setAttribute('aria-hidden', 'true');
    roll.append(a, b); el.appendChild(roll);
  });
}

function initSkillLinks() {
  const sphere = $('#tagsphere'); if (!sphere) return;
  const tags = $$('span', sphere);
  const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const match = (t) => {
    const n = norm(t);
    return tags.filter((g) => { const m = norm(g.textContent); return m === n || (n.length > 2 && m.length > 2 && (m.includes(n) || n.includes(m))); });
  };
  $$('.cat').forEach((cat) => {
    const p = $('p', cat); if (!p) return;
    const items = p.textContent.split('·').map((s) => s.trim()).filter(Boolean);
    p.textContent = ''; p.classList.add('chips');
    const all = new Set();
    items.forEach((t) => {
      const ch = document.createElement('span'); ch.className = 'chip'; ch.textContent = t; p.appendChild(ch);
      const m = match(t); m.forEach((g) => all.add(g));
      ch.addEventListener('pointerenter', () => m.forEach((g) => g.classList.add('hit')));
      ch.addEventListener('pointerleave', () => m.forEach((g) => g.classList.remove('hit')));
    });
    if (TOUCH) return;
    cat.addEventListener('pointerenter', () => { sphere.classList.add('focusing'); all.forEach((g) => g.classList.add('focus')); });
    cat.addEventListener('pointerleave', () => { sphere.classList.remove('focusing'); tags.forEach((g) => g.classList.remove('focus', 'hit')); });
  });
}

function initCodeLines() {
  $$('pre.code').forEach((pre) => {
    pre.innerHTML = pre.innerHTML.split('\n').map((l) => `<span class="ln">${l || ' '}</span>`).join('');
  });
}

/* ---------- Résumé: full-screen double doors swing open ---------- */
function initDoors() {
  const ov = $('#doorOverlay'); if (!ov) return;
  const room = $('.dv-room', ov), dv = $('.dv-doors', ov), [dl, dr] = $$('.dv-doors .door', ov);
  const seam = $('.dv-seam', ov), light = $('.dv-light', ov), rays = $('.dv-rays', ov), handles = $$('.dv-doors .door-handle', ov);
  const closeBtn = $('.dv-close', ov);
  let isOpen = false, lastFocus = null, tl = null;

  const finishClose = () => {
    ov.hidden = true;
    document.documentElement.classList.remove('door-open');
    document.body.classList.remove('door-open');
    scrollLock(false);
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  };

  if (gsap && !REDUCED) {
    tl = gsap.timeline({ paused: true, defaults: { ease: 'power3.inOut' }, onReverseComplete: finishClose })
      .fromTo(ov, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3, ease: 'power1.out' })
      .fromTo(dv, { scale: 0.78 }, { scale: 1, duration: 0.7, ease: 'expo.out' }, 0)
      .fromTo(seam, { scaleY: 0, opacity: 0 }, { scaleY: 1, opacity: 1, duration: 0.45, ease: 'power2.out' }, 0.3)
      .to(handles, { rotate: -38, duration: 0.25, ease: 'power2.in' }, 0.6)
      .addLabel('swing', 0.85)
      .to(dl, { rotateY: 108, duration: 1.5 }, 'swing')
      .to(dr, { rotateY: -108, duration: 1.5 }, 'swing')
      .to(dv, { scale: 1.45, duration: 1.5 }, 'swing')
      .to(seam, { opacity: 0, duration: 0.3 }, 'swing')
      .fromTo(light, { opacity: 0, scale: 0.3 }, { opacity: 1, scale: 1.5, duration: 0.9, ease: 'power2.out' }, 'swing')
      .to(light, { opacity: 0, duration: 1.1, ease: 'power2.inOut' }, 'swing+=0.8')
      .fromTo(rays, { opacity: 0, scale: 0.5, rotate: -12 }, { opacity: 1, scale: 1.4, rotate: 8, duration: 1.4, ease: 'power2.out' }, 'swing')
      .to(rays, { opacity: 0, duration: 0.7 }, 'swing+=1.05')
      .fromTo(room, { opacity: 0, scale: 0.8, y: 40, filter: 'blur(14px)' }, { opacity: 1, scale: 1, y: 0, filter: 'blur(0px)', duration: 1.2, ease: 'expo.out' }, 'swing+=0.45')
      .fromTo('.resume-doc > *', { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.7, stagger: 0.06, ease: 'power3.out' }, 'swing+=0.75')
      .fromTo(closeBtn, { opacity: 0, y: -10 }, { opacity: 1, y: 0, duration: 0.5 }, 'swing+=1');
  }

  const open = () => {
    if (isOpen) return;
    isOpen = true; lastFocus = document.activeElement;
    ov.hidden = false; room.scrollTop = 0;
    document.documentElement.classList.add('door-open');
    document.body.classList.add('door-open');
    scrollLock(true);
    if (tl) { tl.timeScale(1).play(0); } else { ov.style.opacity = 1; }
    setTimeout(() => closeBtn.focus({ preventScroll: true }), tl ? 1600 : 0);
  };
  const close = () => {
    if (!isOpen) return;
    isOpen = false;
    if (tl) tl.timeScale(1.7).reverse(); else finishClose();
  };

  document.addEventListener('click', (e) => {
    const trigger = e.target.closest('[data-door]');
    if (trigger) { e.preventDefault(); document.body.classList.remove('menu-open'); open(); }
  });
  closeBtn.addEventListener('click', close);
  addEventListener('keydown', (e) => {
    if (!isOpen) return;
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    if (e.key === 'Tab') {
      const f = $$('a[href], button:not([disabled])', ov).filter((el) => el.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  if (location.hash === '#resume-open') setTimeout(open, 600);
}

function initCerts() {
  const btns = $$('.filters button'), cards = $$('.cert');
  btns.forEach((b) => b.addEventListener('click', () => {
    btns.forEach((x) => x.classList.toggle('active', x === b));
    const f = b.dataset.filter;
    cards.forEach((c) => c.classList.toggle('out', f !== 'all' && c.dataset.issuer !== f));
  }));
}

function initContact() {
  const email = 'saivinodkotipalli2003@gmail.com';
  const copyBtn = $('.email-copy'), state = $('#copyState');
  if (copyBtn) {
    copyBtn.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(email); state.textContent = 'copied ✓'; }
      catch { location.href = 'mailto:' + email; }
      setTimeout(() => (state.textContent = 'copy ⧉'), 2000);
    });
  }
  const form = $('#contactForm'); if (!form) return;
  const note = $('#formNote'), submit = $('button[type="submit"]', form);
  const setNote = (text, cls) => { note.textContent = text; note.className = `form-note mono ${cls || ''}`; };
  const mailtoFallback = (d) => {
    const name = `${d.first} ${d.last || ''}`.trim();
    const subject = `Opportunity Inquiry – ${name}`;
    const body = `Hello Saivinod,\n\n${d.message}\n\nBest regards,\n${name}\n${d.email}`;
    location.href = `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (form.classList.contains('sending')) return;
    let ok = true;
    $$('[required]', form).forEach((f) => {
      const bad = f.type === 'checkbox' ? !f.checked : !f.value.trim() || (f.type === 'email' && !/^\S+@\S+\.\S+$/.test(f.value));
      f.classList.toggle('invalid', bad); if (bad) ok = false;
    });
    if (!ok) { setNote('Please complete the required fields.', 'err'); return; }
    const d = Object.fromEntries(new FormData(form));
    d.consent = form.consent.checked;

    form.classList.add('sending'); submit.disabled = true;
    setNote('Sending your message…');
    try {
      const r = await fetch('/api/contact', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) });
      const out = await r.json().catch(() => ({}));
      if (r.ok && out.ok) {
        form.reset();
        form.classList.add('sent');
        setNote(`✓ Sent! ${out.autoReplied === false ? "I'll reply soon." : 'A confirmation is on its way to your inbox.'}`, 'okk');
        setTimeout(() => form.classList.remove('sent'), 4000);
      } else if (r.status === 422 && out.errors) {
        Object.keys(out.errors).forEach((k) => form[k] && form[k].classList.add('invalid'));
        setNote(Object.values(out.errors)[0], 'err');
      } else if (r.status === 429) {
        setNote(out.error || 'Too many messages — please try again later.', 'err');
      } else {
        throw new Error(out.error || `HTTP ${r.status}`);
      }
    } catch (err) {
      setNote('Could not send from here — opening your email app instead…', 'err');
      mailtoFallback(d);
    } finally {
      form.classList.remove('sending'); submit.disabled = false;
    }
  });
}

/* =========================================================
   6. BOOT
   ========================================================= */
(async function boot() {
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  if (ST) ST.clearScrollMemory('manual');
  if (!location.hash || location.hash === '#top') scrollTo(0, 0);

  splitWords(document);
  buildStatement();
  initCodeLines();

  if (gsap && !REDUCED) {
    gsap.set('[data-hero], .nav, .hero-stage .scroll-cue', { opacity: 0 });
    gsap.set('.hn-fill', { yPercent: 115 });
    gsap.set('.hero-photo-wrap', { opacity: 0 });
  }

  initSmoothScroll();
  initTheme(); initDoors(); initNav(); initCursor(); initMagnetic(); initTilt();
  initRollText(); initTagSphere(); initSkillLinks(); initCerts(); initContact();

  fitHeroName();
  const heroImg = $('.hero-photo');
  if (heroImg && !heroImg.complete) heroImg.addEventListener('load', () => { fitHeroName(); if (inkDrawn) buildInk(); ST && ST.refresh(); }, { once: true });
  if (document.fonts) document.fonts.ready.then(() => { fitHeroName(); if (inkDrawn) buildInk(); ST && ST.refresh(); });

  const heroTrails = starTrails($('.hero-trails'), { cx: 0.78, cy: 0.1, count: 80 });
  addEventListener('resize', () => { fitHeroName(); heroTrails && heroTrails.resize(); clearTimeout(window.__inkT); window.__inkT = setTimeout(buildInk, 180); }, { passive: true });

  await runPreloader();
  window.__booted = true;
  document.body.classList.remove('loading');
  scrollLock(false);

  setupScroll();
  heroIntro();
  initHeroParallax();
})();
