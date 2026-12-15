const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, form, login } = require('./helpers.js');
const { makeToken } = require('../src/index.js');

let srv;
test.before(async () => { srv = await startServer(); });
test.after(async () => { await srv.close(); });

test('edge: home page without login redirects to /login', async () => {
  const res = await fetch(`${srv.base}/`, { redirect: 'manual' });
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('location'), '/login');
});

test('edge: API route without login returns 401 JSON', async () => {
  const res = await fetch(`${srv.base}/api/me`);
  assert.equal(res.status, 401);
  assert.deepEqual(await res.json(), { error: 'Login required' });
});

test('edge: wrong password shows a clear error and no cookie', async () => {
  const { res } = await login(srv.base, 'judge', 'nope');
  assert.equal(res.status, 401);
  assert.equal(res.headers.get('set-cookie'), null);
  assert.match(await res.text(), /Wrong username or password/);
});

test('edge: empty form is rejected with a message', async () => {
  const res = await fetch(`${srv.base}/login`, form({ username: '', password: '' }));
  assert.equal(res.status, 400);
  assert.match(await res.text(), /Enter your username and password/);
});

test('edge: tampered session cookie is refused', async () => {
  const { cookie } = await login(srv.base);
  const forged = cookie.replace(/.$/, (c) => (c === 'A' ? 'B' : 'A'));
  const res = await fetch(`${srv.base}/api/me`, { headers: { cookie: forged } });
  assert.equal(res.status, 401);
});

test('edge: expired session cookie is refused', async () => {
  const old = makeToken('judge', process.env.APP_LOGIN_SECRET, Date.now() - 9 * 3600 * 1000);
  const res = await fetch(`${srv.base}/api/me`, { headers: { cookie: `session=${old}` } });
  assert.equal(res.status, 401);
});

test('edge: login is refused when credentials are not configured', async () => {
  const saved = process.env.DEMO_PASSWORD;
  delete process.env.DEMO_PASSWORD;
  try {
    const res = await fetch(`${srv.base}/login`, form({ username: 'judge', password: 'x' }));
    assert.equal(res.status, 503);
    assert.match(await res.text(), /Login is not set up yet/);
  } finally {
    process.env.DEMO_PASSWORD = saved;
  }
});
