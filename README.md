# Check-in Booth 📸📍

A **consent-first** photo-booth / check-in app, backed by **MySQL** and ready to
run on Vercel (or any Node host).

The admin logs in, generates a shareable link, and sends it to friends. Whoever
opens the link sees a clear screen explaining exactly what's being asked — a
selfie and their location — and **chooses** what to share. They can share both,
one, or decline entirely. Nothing is captured or sent until they press
**Send check-in**, and the browser asks its own camera/location permission on top.

The admin dashboard shows each response: the selfie, a map link for the
location, the name they typed, and the time — or "Declined".

## Configuration (environment variables)

Set these in **Vercel → Project → Settings → Environment Variables** (and in a
local `.env` file for development — copy `.env.example` to `.env`):

| Variable | Required | Notes |
|---|---|---|
| `DATABASE_URL` | **Yes** | Your MySQL connection string: `mysql://USER:PASSWORD@HOST:3306/DBNAME` |
| `DB_SSL` | No | `true`/`false`. TLS is ON by default for any non-localhost host; set `false` for a plain local DB |
| `ADMIN_USER` | No | Admin username (default `jasmeet.singh`) |
| `ADMIN_PASS` | No | Admin password (set this in production rather than using the default) |
| `SESSION_SECRET` | No | Long random string used to sign the login cookie |

The app creates its own tables (`links`, `submissions`) on first run — you just
need an empty database and a user that can `CREATE TABLE`.

## Run locally

```powershell
cd D:\track
npm install
copy .env.example .env   # then edit .env and put your DATABASE_URL
npm start
```

Open **http://localhost:3000/admin/login**.

## Deploy on Vercel

1. Import the GitHub repo in Vercel (already done).
2. Go to **Settings → Environment Variables** and add `DATABASE_URL` (and
   optionally `ADMIN_PASS`, `SESSION_SECRET`).
3. **Redeploy** (Deployments → ⋯ → Redeploy). Env vars only take effect on a new build.
4. Open `https://<your-app>.vercel.app/admin/login`.

> Vercel serves over HTTPS, so camera + location work for anyone you send the
> link to — no tunnel needed.

## How to use

1. Log in at `/admin/login`.
2. Click **Generate new link** (optionally label it).
3. Copy the link and send it to a friend.
4. They open it, choose what to share, and press **Send check-in**.
5. Their response appears on your dashboard.

## Notes

- Selfies are stored as data URLs in the `submissions` table (no file storage needed).
- Admin auth uses a stateless signed cookie, so it works across Vercel's serverless invocations.
- This app only ever shows people what it's collecting and lets them say no.
  That's the whole design — don't modify it to capture without consent.
