# GTM Studio (mock)

**App URL:** <set after first deploy>

A dry run of the hackathon setup: a login screen, one protected page, and an open `/health` check. No SMARTe or LLM calls yet.

## What it does
- `GET /health` returns `{"status":"ok","commit":"<sha>"}` with no login
- `GET /login` shows the sign-in form
- Everything else needs a login. Pages redirect to `/login`, `/api/*` routes return 401
- Session is an HttpOnly cookie signed with HMAC-SHA256, valid 8 hours

## Modules
- Login (Plan)
  - Sign in with the configured username and password
  - Sign out

## Run locally
```
npm install
cp .env.example .env      # fill in the three values
node --env-file=.env src/index.js
```
Open http://localhost:3000

## Test
```
npm test
```
13 tests, 7 tagged `edge`. JUnit report goes to `reports/junit.xml`.

## Deploy on Vercel (free Hobby plan)
1. Push this folder to a GitHub repo
2. vercel.com/new, import the repo. No build settings needed: Vercel picks up `src/index.js` as an Express app
3. Add env vars: `DEMO_USER`, `DEMO_PASSWORD`, `APP_LOGIN_SECRET`, `NODE_ENV=production`
4. Deploy, then open `<url>/health`

## Deploy on Render (free web service)
1. New > Web Service, pick the repo
2. Build command `npm install`, start command `npm start`
3. Add the same env vars
4. Free instances sleep after 15 minutes idle, first hit takes about a minute

## Security notes
- Credentials and signing secret come from env vars only, never committed
- Constant-time comparison for password and cookie signature
- Cookie is HttpOnly, SameSite=Lax, Secure in production
- CSP, X-Frame-Options DENY, nosniff, no-referrer headers

## Known limitations
- One hard-coded account from env vars, no user store
- No rate limiting on `/login`
