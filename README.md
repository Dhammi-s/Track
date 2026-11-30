# Check-in Booth 📸📍

A **consent-first** photo-booth / check-in app.

The admin logs in, generates a shareable link, and sends it to friends. Whoever
opens the link sees a clear screen explaining exactly what's being asked — a
selfie and their location — and **chooses** what to share. They can share both,
one, or decline entirely. Nothing is captured or sent until they press
**Send check-in**, and the browser asks its own camera/location permission on top.

The admin dashboard shows each response: the selfie, a map link for the
location, the name they typed, and the time — or "Declined".

## Run it

```powershell
cd D:\track
npm install
npm start
```

Then open **http://localhost:3000/admin/login**.

**Admin credentials**
- Username: `jasmeet.singh`
- Password: `jassa3540N@1`

## How to use

1. Log in at `/admin/login`.
2. Click **Generate new link** (optionally give it a label).
3. Copy the link and send it to a friend.
4. Your friend opens it, chooses what to share, and presses **Send check-in**.
5. Their response appears on your dashboard.

## Sharing the link outside your computer

Browsers only allow camera + location on **HTTPS** or on **localhost**. So the
link works perfectly on the same machine, but to send it to a friend on another
device you need an HTTPS address. Easiest options:

- **ngrok**: `ngrok http 3000` → gives you an `https://…` URL that tunnels to your app.
- **Cloudflare Tunnel**: `cloudflared tunnel --url http://localhost:3000`.

Either gives a public HTTPS URL; generate the link while running behind it, or
just replace the host part of the generated link with the HTTPS host.

## Notes

- Data is stored locally in `data/db.json`, selfies in `data/uploads/`.
- Uploaded selfies are only served to a logged-in admin.
- Admin sessions are in-memory, so logging in again is needed after a restart.
- This app only ever shows people what it's collecting and lets them say no.
  That's the whole design — don't modify it to capture without consent.
