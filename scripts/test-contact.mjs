// Offline checks for /api/contact — runs in dry-run mode, sends nothing.
//   npm run test:email
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';

process.env.SMTP_DRY_RUN = '1';
process.env.SMTP_USER = 'owner@example.com';
delete process.env.SMTP_PASS;
const { default: handler, validate, buildMessages } = await import('../api/contact.js');

function call(method, body, ip = '10.0.0.' + Math.floor(Math.random() * 250)) {
  return new Promise((resolve) => {
    const req = Readable.from(body === undefined ? [] : [Buffer.from(typeof body === 'string' ? body : JSON.stringify(body))]);
    Object.assign(req, { method, headers: { 'x-forwarded-for': ip }, socket: {} });
    const res = { statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { resolve({ status: this.statusCode, body: b ? JSON.parse(b) : null }); } };
    handler(req, res);
  });
}
const good = { first: 'Asha', last: 'Rao', email: 'asha@example.com', message: 'Hi Saivinod, we have an AWS DevOps role open.', consent: true };
let passed = 0;
const t = async (name, fn) => { await fn(); passed++; console.log('  ✓', name); };

await t('rejects GET', async () => assert.equal((await call('GET')).status, 405));
await t('accepts a valid submission and sends 2 emails', async () => {
  const r = await call('POST', good);
  assert.equal(r.status, 200); assert.equal(r.body.ok, true); assert.equal(r.body.autoReplied, true);
  assert.equal(r.body.preview.notify.replyTo[0].address, 'asha@example.com');
});
await t('validates fields', async () => {
  const r = await call('POST', { first: '', email: 'nope', message: 'short', consent: false });
  assert.equal(r.status, 422); assert.deepEqual(Object.keys(r.body.errors).sort(), ['consent', 'email', 'first', 'message']);
});
await t('honeypot silently drops bots', async () => assert.equal((await call('POST', { ...good, website: 'spam.biz' })).status, 200));
await t('rejects malformed JSON', async () => assert.equal((await call('POST', '{oops')).status, 400));
await t('rate-limits after 5 per IP', async () => {
  let last; for (let i = 0; i < 6; i++) last = await call('POST', good, '203.0.113.9');
  assert.equal(last.status, 429);
});
await t('blocks header injection in the name', async () => {
  const { data } = validate({ ...good, first: 'Eve\r\nBcc: victim@example.com' });
  assert.ok(!/[\r\n]/.test(data.first));
});
await t('escapes HTML in emails', async () => {
  const { data } = validate({ ...good, message: '<script>alert(1)</script> hello there' });
  const { notify, autoReply } = buildMessages(data, { from: 'o@e.com', to: 'o@e.com', siteName: 'S' });
  assert.ok(!notify.html.includes('<script>') && !autoReply.html.includes('<script>'));
});
await t('reports not-configured when credentials are missing', async () => {
  delete process.env.SMTP_DRY_RUN; delete process.env.SMTP_USER;
  assert.equal((await call('POST', good)).status, 503);
});
console.log(`\n${passed} checks passed`);
