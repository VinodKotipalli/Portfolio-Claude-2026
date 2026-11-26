/**
 * POST /api/contact — Vercel serverless function.
 *
 * Sends two emails over SMTP for every contact-form submission:
 *   1. a notification to the site owner (Reply-To = the visitor)
 *   2. an automatic thank-you reply to the visitor
 *
 * Credentials come ONLY from environment variables (Vercel → Settings →
 * Environment Variables). Never put them in this file or in the repo.
 *
 *   SMTP_USER   Gmail address that sends the mail           (required)
 *   SMTP_PASS   Gmail App Password (16 chars)               (required)
 *   SMTP_HOST   default smtp.gmail.com
 *   SMTP_PORT   default 465 (SSL)
 *   CONTACT_TO  where notifications go — default SMTP_USER
 *   SITE_NAME   default "Saivinod Kotipalli"
 *   SMTP_DRY_RUN=1  build the emails but don't send (local testing)
 */
import nodemailer from 'nodemailer';

const LIMITS = { name: 80, email: 254, message: 5000 };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// best-effort per-instance rate limit: 5 submissions / 10 min / IP
const hits = new Map();
function rateLimited(ip) {
  const now = Date.now(), windowMs = 10 * 60 * 1000;
  const list = (hits.get(ip) || []).filter((t) => now - t < windowMs);
  list.push(now);
  hits.set(ip, list);
  return list.length > 5;
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const oneLine = (s) => String(s).replace(/[\r\n\t]+/g, ' ').trim();

function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body; // Vercel pre-parses JSON
  if (typeof req.body === 'string') return JSON.parse(req.body || '{}');
  const chunks = [];
  let size = 0;
  for await (const c of req) { size += c.length; if (size > 20000) throw new Error('too large'); chunks.push(c); }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

export function validate(input) {
  const first = oneLine(input.first || '').slice(0, LIMITS.name);
  const last = oneLine(input.last || '').slice(0, LIMITS.name);
  const email = oneLine(input.email || '').slice(0, LIMITS.email);
  const message = String(input.message || '').trim().slice(0, LIMITS.message);
  const errors = {};
  if (!first) errors.first = 'First name is required.';
  if (!EMAIL_RE.test(email)) errors.email = 'A valid email address is required.';
  if (message.length < 10) errors.message = 'Please write a message (at least 10 characters).';
  if (input.consent !== true && input.consent !== 'on' && input.consent !== 'true') errors.consent = 'Please confirm the consent checkbox.';
  return { data: { first, last, email, message, name: `${first} ${last}`.trim() }, errors };
}

export function buildMessages(d, { from, to, siteName }) {
  const when = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });
  const msgHtml = esc(d.message).replace(/\n/g, '<br>');
  const shell = (inner) => `<!doctype html><html><body style="margin:0;background:#0b0f1d;font-family:Segoe UI,Roboto,Arial,sans-serif;color:#e9edf9">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0b0f1d;padding:28px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#111833;border:1px solid #232b4d;border-radius:16px;overflow:hidden">
<tr><td style="height:4px;background:linear-gradient(90deg,#22d3ee,#818cf8,#c084fc)"></td></tr>
<tr><td style="padding:28px 30px">${inner}</td></tr>
<tr><td style="padding:16px 30px;border-top:1px solid #232b4d;font-size:12px;color:#7a83a1">${esc(siteName)} · AWS DevOps Engineer · <a href="https://saivinodportfolio.site" style="color:#22d3ee">saivinodportfolio.site</a></td></tr>
</table></td></tr></table></body></html>`;

  const notify = {
    from: `"${siteName} — Portfolio" <${from}>`,
    to,
    replyTo: `"${d.name.replace(/"/g, '')}" <${d.email}>`,
    subject: `New portfolio inquiry from ${d.name}`,
    text: `New message from your portfolio (${when} IST)\n\nName: ${d.name}\nEmail: ${d.email}\n\n${d.message}\n\n— Reply to this email to answer ${d.first} directly.`,
    html: shell(`<p style="margin:0 0 6px;font-size:12px;letter-spacing:2px;color:#22d3ee;text-transform:uppercase">New portfolio inquiry</p>
<h1 style="margin:0 0 18px;font-size:22px;color:#ffffff">${esc(d.name)}</h1>
<p style="margin:0 0 4px;font-size:14px;color:#9aa3bf">Email: <a href="mailto:${esc(d.email)}" style="color:#22d3ee">${esc(d.email)}</a></p>
<p style="margin:0 0 18px;font-size:14px;color:#9aa3bf">Received: ${esc(when)} IST</p>
<div style="background:#0b0f1d;border:1px solid #232b4d;border-radius:12px;padding:16px 18px;font-size:15px;line-height:1.6;color:#e9edf9">${msgHtml}</div>
<p style="margin:18px 0 0;font-size:13px;color:#7a83a1">Hit reply to answer ${esc(d.first)} directly.</p>`),
  };

  const autoReply = {
    from: `"${siteName}" <${from}>`,
    to: d.email,
    replyTo: to,
    subject: `Thanks for reaching out, ${d.first} — I've got your message`,
    text: `Hi ${d.first},\n\nThank you for getting in touch through my portfolio. I've received your message and will get back to you as soon as I can.\n\nFor reference, here's what you sent:\n\n${d.message}\n\nBest regards,\n${siteName}\nAWS DevOps Engineer\nhttps://saivinodportfolio.site`,
    html: shell(`<h1 style="margin:0 0 14px;font-size:22px;color:#ffffff">Hi ${esc(d.first)}, thanks for reaching out 👋</h1>
<p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:#c7cde4">I've received your message and will get back to you as soon as I can.</p>
<p style="margin:0 0 8px;font-size:12px;letter-spacing:2px;color:#22d3ee;text-transform:uppercase">Your message</p>
<div style="background:#0b0f1d;border:1px solid #232b4d;border-radius:12px;padding:16px 18px;font-size:14px;line-height:1.6;color:#9aa3bf">${msgHtml}</div>
<p style="margin:20px 0 0;font-size:15px;line-height:1.6;color:#c7cde4">Best regards,<br><strong style="color:#ffffff">${esc(siteName)}</strong><br><span style="color:#9aa3bf">AWS DevOps Engineer</span></p>`),
  };
  return { notify, autoReply };
}

let transporter = null;
function getTransport() {
  if (process.env.SMTP_DRY_RUN === '1') return nodemailer.createTransport({ jsonTransport: true });
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT || 465);
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp.gmail.com',
      port,
      secure: port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  }
  return transporter;
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') { res.statusCode = 204; return res.end(); }
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return send(res, 405, { ok: false, error: 'Method not allowed' }); }

  const dry = process.env.SMTP_DRY_RUN === '1';
  const from = process.env.SMTP_USER || (dry ? 'portfolio@example.com' : '');
  if (!from || (!dry && !process.env.SMTP_PASS)) {
    console.error('contact: SMTP_USER / SMTP_PASS are not configured');
    return send(res, 503, { ok: false, error: 'Email is not configured yet.' });
  }

  let input;
  try { input = await readBody(req); } catch { return send(res, 400, { ok: false, error: 'Invalid request.' }); }

  // honeypot: real people never fill the hidden "website" field
  if (input.website) return send(res, 200, { ok: true });

  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
  if (rateLimited(ip)) return send(res, 429, { ok: false, error: 'Too many messages — please try again later.' });

  const { data, errors } = validate(input);
  if (Object.keys(errors).length) return send(res, 422, { ok: false, errors });

  const to = process.env.CONTACT_TO || from;
  const siteName = process.env.SITE_NAME || 'Saivinod Kotipalli';
  const { notify, autoReply } = buildMessages(data, { from, to, siteName });

  try {
    const t = getTransport();
    const info = await t.sendMail(notify);           // must succeed
    let autoReplied = true;
    try { await t.sendMail(autoReply); } catch (e) { autoReplied = false; console.error('contact: auto-reply failed', e.message); }
    return send(res, 200, { ok: true, autoReplied, ...(dry ? { preview: { notify: JSON.parse(info.message), autoReply: true } } : {}) });
  } catch (e) {
    console.error('contact: send failed', e.message);
    return send(res, 502, { ok: false, error: 'Could not send right now. Please email me directly.' });
  }
}
