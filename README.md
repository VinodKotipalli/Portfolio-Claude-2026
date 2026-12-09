# Saivinod Kotipalli — Portfolio

Cinematic, scroll-driven portfolio for an AWS DevOps Engineer, built with **GSAP ScrollTrigger**, **Lenis** and plain HTML/CSS/JS, plus a serverless **SMTP contact endpoint** on Vercel.

## Highlights
- Camera-viewfinder preloader that develops the photo, with autofocus lock and star trails (once per session; `?intro=1` replays it)
- Photo hero where the name passes behind the figure (alpha-mask cutout), with hand-drawn callouts that draw themselves on
- Hero shrinks into a rounded photo card as the page turns from dark green to paper, flanked by the story split
- Statement that lights up word by word on scroll, with an inline avatar
- "Selected work." with circle-wipe transitions into full-bleed project sections
- Lenis smooth scrolling, draggable skill sphere, filterable certifications
- Résumé behind a 3D double door, with PDF download
- Light / dark theme with circular reveal; tuned for mobile readability
- Contact form → SMTP: notification to you + automatic thank-you reply to the visitor

## Contact form email (SMTP)

`api/contact.js` is a Vercel serverless function. Credentials are read **only** from environment variables — they are never in the code or the repo.

### Set up on Vercel
1. Vercel → your project → **Settings → Environment Variables**, add (Production + Preview):

   | Name | Value |
   |---|---|
   | `SMTP_USER` | the Gmail address that sends the mail |
   | `SMTP_PASS` | a Gmail **App Password** (Google Account → Security → 2-Step Verification → App passwords) |
   | `CONTACT_TO` | *(optional)* where inquiries go — defaults to `SMTP_USER` |
   | `SMTP_HOST` / `SMTP_PORT` | *(optional)* default `smtp.gmail.com` / `465` |

2. Redeploy. Submissions now send:
   - **to you** — "New portfolio inquiry from …", Reply-To set to the visitor
   - **to the visitor** — a branded thank-you confirmation

Protection built in: field validation, length limits, hidden honeypot field for bots, per-IP rate limit (5 per 10 min), HTML escaping and header-injection guards. If the endpoint is unreachable, the form falls back to opening the visitor's email app.

### Test locally
```bash
npm install
npm run test:email     # offline checks, sends nothing
npm run dev            # site + /api/contact on http://localhost:3000
```
`npm run dev` runs in **dry-run** mode (emails built and logged, nothing sent) unless a local `.env` file provides `SMTP_USER` and `SMTP_PASS`. `.env` is git-ignored — never commit it.

## Run the static site only
```bash
python -m http.server 8765
```
(The contact form then falls back to opening the visitor's email app.)

## Structure
| File | Purpose |
|---|---|
| `index.html` | Content and section markup |
| `styles.css` | Theme, layout, responsive rules |
| `main.js` | Preloader, hero, scroll choreography, interactions, contact form |
| `images/` | Hero cutout (full + phone sizes) and the inline face avatar |
| `api/contact.js` | Serverless SMTP endpoint (Vercel) |
| `scripts/dev-server.mjs` | Local server that runs the site and the API together |
| `scripts/test-contact.mjs` | Offline tests for the email endpoint |
| `Saivinod_Kotipalli_Resume.pdf` | Downloadable résumé |
