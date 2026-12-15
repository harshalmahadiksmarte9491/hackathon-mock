const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, login } = require('./helpers.js');

let srv;
test.before(async () => { srv = await startServer(); });
test.after(async () => { await srv.close(); });

test('health answers 200 without login and reports a commit', async () => {
  const res = await fetch(`${srv.base}/health`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.status, 'ok');
  assert.equal(typeof body.commit, 'string');
});

test('login page renders the sign-in form', async () => {
  const res = await fetch(`${srv.base}/login`);
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /<form method="post" action="\/login"/);
  assert.match(html, /name="password" type="password"/);
});

test('correct credentials set a session cookie and redirect home', async () => {
  const { res, cookie } = await login(srv.base);
  assert.equal(res.status, 303);
  assert.equal(res.headers.get('location'), '/');
  assert.match(res.headers.get('set-cookie'), /HttpOnly/i);
  assert.match(cookie, /^session=/);
});

test('signed-in user sees the home page with their name', async () => {
  const { cookie } = await login(srv.base);
  const res = await fetch(`${srv.base}/`, { headers: { cookie } });
  assert.equal(res.status, 200);
  assert.match(await res.text(), /Welcome, judge/);
});

test('signed-in user can read /api/me', async () => {
  const { cookie } = await login(srv.base);
  const res = await fetch(`${srv.base}/api/me`, { headers: { cookie } });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { user: 'judge' });
});

test('logout clears the session cookie', async () => {
  const res = await fetch(`${srv.base}/logout`, { method: 'POST', redirect: 'manual' });
  assert.equal(res.status, 303);
  assert.equal(res.headers.get('location'), '/login');
  assert.match(res.headers.get('set-cookie'), /session=;/);
});
