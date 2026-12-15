const { createApp } = require('../src/index.js');

process.env.DEMO_USER = 'judge';
process.env.DEMO_PASSWORD = 'test-password-123';
process.env.APP_LOGIN_SECRET = 'test-secret-not-real';

async function startServer() {
  const server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  return { base, close: () => new Promise((r) => server.close(r)) };
}

function form(data) {
  return {
    method: 'POST',
    redirect: 'manual',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(data).toString(),
  };
}

async function login(base, username = 'judge', password = 'test-password-123') {
  const res = await fetch(`${base}/login`, form({ username, password }));
  const cookie = (res.headers.get('set-cookie') || '').split(';')[0];
  return { res, cookie };
}

module.exports = { startServer, form, login };
