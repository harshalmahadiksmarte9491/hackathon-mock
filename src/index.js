// Mock app: a login screen, a protected home page, and an open /health check.
// Works as a normal Node server (npm start) and as a Vercel function (module.exports = app).
const crypto = require('node:crypto');
const express = require('express');

const SESSION_COOKIE = 'session';
const SESSION_HOURS = 8;

function settings() {
  return {
    user: process.env.DEMO_USER || '',
    password: process.env.DEMO_PASSWORD || '',
    secret: process.env.APP_LOGIN_SECRET || '',
    commit: (process.env.VERCEL_GIT_COMMIT_SHA || process.env.RENDER_GIT_COMMIT || process.env.GIT_COMMIT || 'local').slice(0, 7),
    secureCookie: process.env.NODE_ENV === 'production',
  };
}

function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function sign(value, secret) {
  return crypto.createHmac('sha256', secret).update(value).digest('base64url');
}

function makeToken(user, secret, now = Date.now()) {
  const payload = `${Buffer.from(user).toString('base64url')}.${now + SESSION_HOURS * 3600 * 1000}`;
  return `${payload}.${sign(payload, secret)}`;
}

function readToken(token, secret, now = Date.now()) {
  if (!token || !secret) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [userPart, expPart, sig] = parts;
  if (!safeEqual(sig, sign(`${userPart}.${expPart}`, secret))) return null;
  if (!(Number(expPart) > now)) return null;
  return Buffer.from(userPart, 'base64url').toString();
}

function getCookie(req, name) {
  const header = req.headers.cookie || '';
  for (const piece of header.split(';')) {
    const [k, ...rest] = piece.trim().split('=');
    if (k === name) return decodeURIComponent(rest.join('='));
  }
  return null;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const STYLE = `
  *{box-sizing:border-box}
  body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f4f5f7;
       font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#1d2433}
  .card{width:min(380px,92vw);background:#fff;border:1px solid #e3e6eb;border-radius:12px;padding:32px;
        box-shadow:0 8px 24px rgba(20,30,50,.06)}
  h1{font-size:22px;margin:0 0 4px} p.sub{margin:0 0 24px;color:#5b6475;font-size:14px}
  label{display:block;font-size:13px;font-weight:600;margin:0 0 6px}
  input{width:100%;padding:10px 12px;border:1px solid #cfd4dc;border-radius:8px;font-size:15px;margin-bottom:16px}
  input:focus{outline:2px solid #3b5bdb;outline-offset:1px;border-color:#3b5bdb}
  button{width:100%;padding:11px;border:0;border-radius:8px;background:#3b5bdb;color:#fff;font-size:15px;font-weight:600;cursor:pointer}
  button:hover{background:#3149c0}
  .error{background:#fdecec;color:#a61b1b;border-radius:8px;padding:10px 12px;font-size:14px;margin-bottom:16px}
  .muted{color:#5b6475;font-size:13px;margin-top:20px;text-align:center}
`;

function page(title, body) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title>
<style>${STYLE}</style></head><body>${body}</body></html>`;
}

function loginPage(error) {
  return page('Sign in · GTM Studio', `
<main class="card">
  <h1>GTM Studio</h1>
  <p class="sub">Sign in to continue</p>
  ${error ? `<div class="error" role="alert">${escapeHtml(error)}</div>` : ''}
  <form method="post" action="/login" autocomplete="on">
    <label for="username">Username</label>
    <input id="username" name="username" required autocomplete="username">
    <label for="password">Password</label>
    <input id="password" name="password" type="password" required autocomplete="current-password">
    <button type="submit">Sign in</button>
  </form>
</main>`);
}

function homePage(user) {
  return page('Home · GTM Studio', `
<main class="card">
  <h1>Welcome, ${escapeHtml(user)}</h1>
  <p class="sub">You're signed in. Modules go here.</p>
  <form method="post" action="/logout"><button type="submit">Sign out</button></form>
</main>`);
}

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.urlencoded({ extended: false, limit: '10kb' }));
  app.use(express.json({ limit: '10kb' }));
  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'",
    });
    next();
  });

  // Open: no login needed.
  app.get('/health', (req, res) => {
    res.json({ status: 'ok', commit: settings().commit });
  });

  app.get('/login', (req, res) => {
    const { secret } = settings();
    if (readToken(getCookie(req, SESSION_COOKIE), secret)) return res.redirect('/');
    res.type('html').send(loginPage());
  });

  app.post('/login', (req, res) => {
    const { user, password, secret, secureCookie } = settings();
    const username = String((req.body && req.body.username) || '').trim();
    const pass = String((req.body && req.body.password) || '');

    if (!user || !password || !secret) {
      return res.status(503).type('html').send(loginPage('Login is not set up yet. Set DEMO_USER, DEMO_PASSWORD and APP_LOGIN_SECRET.'));
    }
    if (!username || !pass) {
      return res.status(400).type('html').send(loginPage('Enter your username and password.'));
    }
    if (!safeEqual(username, user) || !safeEqual(pass, password)) {
      return res.status(401).type('html').send(loginPage('Wrong username or password.'));
    }
    res.cookie(SESSION_COOKIE, makeToken(username, secret), {
      httpOnly: true,
      sameSite: 'lax',
      secure: secureCookie,
      maxAge: SESSION_HOURS * 3600 * 1000,
      path: '/',
    });
    res.redirect(303, '/');
  });

  app.post('/logout', (req, res) => {
    res.clearCookie(SESSION_COOKIE, { path: '/' });
    res.redirect(303, '/login');
  });

  // Everything below needs a login.
  app.use((req, res, next) => {
    const user = readToken(getCookie(req, SESSION_COOKIE), settings().secret);
    if (user) {
      req.user = user;
      return next();
    }
    if (req.path.startsWith('/api/')) return res.status(401).json({ error: 'Login required' });
    res.redirect('/login');
  });

  app.get('/', (req, res) => res.type('html').send(homePage(req.user)));
  app.get('/api/me', (req, res) => res.json({ user: req.user }));

  app.use((req, res) => res.status(404).json({ error: 'Not found' }));
  return app;
}

const app = createApp();
module.exports = app;
module.exports.createApp = createApp;
module.exports.makeToken = makeToken;
module.exports.readToken = readToken;

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  app.listen(port, () => console.log(`Listening on http://localhost:${port}`));
}
