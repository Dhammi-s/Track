/*
 * Consent-first Photo-booth / Check-in app
 * --------------------------------------------------------------
 * Admin logs in, generates a shareable link, and sends it to friends.
 * Whoever opens the link sees a CLEAR screen explaining that they are
 * being asked to take a selfie and share their location. Nothing is
 * captured or sent until they actively choose to. They can decline.
 *
 * Browsers only allow camera + geolocation on HTTPS or on localhost,
 * so the capture features work out of the box at http://localhost:3000.
 */

const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------
const PORT = process.env.PORT || 3000;

// Static admin credentials (as requested).
const ADMIN_USER = 'jasmeet.singh';
const ADMIN_PASS = 'jassa3540N@1';

const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');

// ---------------------------------------------------------------------------
// Tiny file-based store
// ---------------------------------------------------------------------------
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

function loadDB() {
  try {
    return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  } catch {
    return { links: {} }; // links[id] = { id, label, createdAt, submissions: [] }
  }
}

function saveDB(db) {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

let db = loadDB();

// In-memory admin sessions: token -> true
const sessions = new Map();

function newId(bytes = 9) {
  return crypto.randomBytes(bytes).toString('base64url');
}

// ---------------------------------------------------------------------------
// App
// ---------------------------------------------------------------------------
const app = express();
app.use(express.json({ limit: '12mb' })); // selfie data URLs can be large
app.use(express.urlencoded({ extended: false }));

// Minimal cookie parsing
function getCookie(req, name) {
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

function isAdmin(req) {
  const token = getCookie(req, 'sid');
  return token && sessions.has(token);
}

function requireAdmin(req, res, next) {
  if (isAdmin(req)) return next();
  return res.redirect('/admin/login');
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function page(title, body) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<style>
  :root { color-scheme: light dark; }
  * { box-sizing: border-box; }
  body {
    margin: 0; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
    background: #0f172a; color: #e2e8f0; min-height: 100vh;
    display: flex; flex-direction: column; align-items: center;
  }
  .wrap { width: 100%; max-width: 720px; padding: 24px 16px 64px; }
  h1 { font-size: 1.5rem; margin: 0 0 4px; }
  h2 { font-size: 1.05rem; margin: 24px 0 8px; color: #cbd5e1; }
  p.sub { color: #94a3b8; margin: 0 0 20px; }
  a { color: #7dd3fc; }
  .card {
    background: #1e293b; border: 1px solid #334155; border-radius: 14px;
    padding: 18px; margin: 14px 0;
  }
  label { display: block; font-size: .85rem; color: #94a3b8; margin: 10px 0 4px; }
  input[type=text], input[type=password] {
    width: 100%; padding: 11px 12px; border-radius: 10px;
    border: 1px solid #475569; background: #0f172a; color: #e2e8f0; font-size: 1rem;
  }
  button, .btn {
    appearance: none; cursor: pointer; border: 0; border-radius: 10px;
    padding: 12px 16px; font-size: 1rem; font-weight: 600; margin: 6px 6px 0 0;
    background: #2563eb; color: #fff; text-decoration: none; display: inline-block;
  }
  button.secondary, .btn.secondary { background: #334155; color: #e2e8f0; }
  button.ghost { background: transparent; border: 1px solid #475569; color: #cbd5e1; }
  button.danger { background: #b91c1c; }
  button:disabled { opacity: .45; cursor: not-allowed; }
  video, canvas, img.shot {
    width: 100%; max-width: 420px; border-radius: 12px; background: #000; display: block;
  }
  .muted { color: #94a3b8; font-size: .85rem; }
  .pill { display: inline-block; padding: 2px 10px; border-radius: 999px; font-size: .75rem; font-weight: 600; }
  .pill.ok { background: #065f46; color: #d1fae5; }
  .pill.no { background: #7f1d1d; color: #fee2e2; }
  .pill.partial { background: #78350f; color: #fef3c7; }
  .linkbox { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
  .linkbox code { background: #0f172a; padding: 8px 10px; border-radius: 8px; border: 1px solid #334155; word-break: break-all; flex: 1; min-width: 220px; }
  .sub-item { display: flex; gap: 14px; align-items: flex-start; border-top: 1px solid #334155; padding: 14px 0; }
  .sub-item img.thumb { width: 92px; height: 92px; object-fit: cover; border-radius: 10px; flex-shrink: 0; }
  .consent { background: #0b2a4a; border: 1px solid #1e40af; border-radius: 12px; padding: 14px; margin: 14px 0; }
  .consent b { color: #bfdbfe; }
  .topbar { width:100%; max-width:720px; display:flex; justify-content:space-between; align-items:center; padding: 16px; }
  .ok-text { color: #6ee7b7; }
  .err { color: #fca5a5; }
</style>
</head>
<body>
${body}
</body>
</html>`;
}

// ---------------------------------------------------------------------------
// Admin: login
// ---------------------------------------------------------------------------
app.get('/admin/login', (req, res) => {
  if (isAdmin(req)) return res.redirect('/admin');
  const err = req.query.e ? '<p class="err">Wrong username or password.</p>' : '';
  res.send(page('Admin login', `
  <div class="wrap">
    <h1>Admin login</h1>
    <p class="sub">Sign in to generate check-in links and view responses.</p>
    <div class="card">
      ${err}
      <form method="post" action="/admin/login">
        <label>Username</label>
        <input type="text" name="username" autocomplete="username" required>
        <label>Password</label>
        <input type="password" name="password" autocomplete="current-password" required>
        <div style="margin-top:14px"><button type="submit">Sign in</button></div>
      </form>
    </div>
  </div>`));
});

app.post('/admin/login', (req, res) => {
  const { username, password } = req.body;
  if (username === ADMIN_USER && password === ADMIN_PASS) {
    const token = newId(24);
    sessions.set(token, true);
    res.setHeader('Set-Cookie',
      `sid=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=86400`);
    return res.redirect('/admin');
  }
  res.redirect('/admin/login?e=1');
});

app.post('/admin/logout', requireAdmin, (req, res) => {
  const token = getCookie(req, 'sid');
  sessions.delete(token);
  res.setHeader('Set-Cookie', 'sid=; HttpOnly; Path=/; Max-Age=0');
  res.redirect('/admin/login');
});

// ---------------------------------------------------------------------------
// Admin: dashboard
// ---------------------------------------------------------------------------
app.get('/admin', requireAdmin, (req, res) => {
  const base = `${req.protocol}://${req.get('host')}`;
  const links = Object.values(db.links).sort((a, b) => b.createdAt - a.createdAt);

  const linksHtml = links.length ? links.map((l) => {
    const url = `${base}/c/${l.id}`;
    const subs = l.submissions.slice().sort((a, b) => b.at - a.at);
    const subsHtml = subs.length ? subs.map((s) => {
      let status, detail;
      if (s.declined) {
        status = '<span class="pill no">Declined</span>';
        detail = '<div class="muted">Person chose not to share anything.</div>';
      } else {
        const hasPhoto = !!s.photo;
        const hasLoc = !!s.location;
        status = hasPhoto && hasLoc
          ? '<span class="pill ok">Selfie + location</span>'
          : '<span class="pill partial">' + (hasPhoto ? 'Selfie only' : hasLoc ? 'Location only' : 'Nothing') + '</span>';
        const loc = hasLoc
          ? `<div>📍 <a href="https://www.google.com/maps?q=${s.location.lat},${s.location.lng}" target="_blank" rel="noopener">${s.location.lat.toFixed(5)}, ${s.location.lng.toFixed(5)}</a> <span class="muted">(±${Math.round(s.location.accuracy)}m)</span></div>`
          : '<div class="muted">No location shared</div>';
        detail = `${loc}`;
      }
      const thumb = s.photo
        ? `<img class="thumb" src="/uploads/${esc(s.photo)}" alt="selfie">`
        : `<div class="thumb" style="display:flex;align-items:center;justify-content:center;background:#0f172a;color:#475569;font-size:.7rem">no photo</div>`;
      const name = s.name ? esc(s.name) : 'Anonymous';
      return `<div class="sub-item">
        ${thumb}
        <div style="flex:1">
          <div><b>${name}</b> &nbsp; ${status}</div>
          <div class="muted">${new Date(s.at).toLocaleString()}</div>
          ${detail}
        </div>
      </div>`;
    }).join('') : '<div class="muted" style="padding:12px 0">No responses yet.</div>';

    return `<div class="card">
      <div class="linkbox">
        <code>${esc(url)}</code>
        <button class="secondary" onclick="navigator.clipboard.writeText('${esc(url)}').then(()=>{this.textContent='Copied!';setTimeout(()=>this.textContent='Copy',1200)})">Copy</button>
      </div>
      <div class="muted" style="margin-top:6px">${esc(l.label || 'Check-in link')} · created ${new Date(l.createdAt).toLocaleString()} · ${subs.length} response${subs.length===1?'':'s'}</div>
      ${subsHtml}
    </div>`;
  }).join('') : '<div class="card"><div class="muted">No links yet. Generate one below.</div></div>';

  res.send(page('Admin dashboard', `
  <div class="topbar">
    <h1 style="margin:0">Check-in dashboard</h1>
    <form method="post" action="/admin/logout"><button class="ghost">Log out</button></form>
  </div>
  <div class="wrap">
    <div class="card">
      <form method="post" action="/admin/generate" class="linkbox">
        <input type="text" name="label" placeholder="Optional label (e.g. 'Team meetup')" style="flex:1">
        <button type="submit">Generate new link</button>
      </form>
      <div class="muted" style="margin-top:8px">Share the generated link with friends. They decide whether to share a selfie and their location.</div>
    </div>
    <h2>Your links</h2>
    ${linksHtml}
  </div>`));
});

app.post('/admin/generate', requireAdmin, (req, res) => {
  const id = newId(9);
  db.links[id] = {
    id,
    label: (req.body.label || '').slice(0, 80),
    createdAt: Date.now(),
    submissions: [],
  };
  saveDB(db);
  res.redirect('/admin');
});

// ---------------------------------------------------------------------------
// Friend-facing: consent-first check-in page
// ---------------------------------------------------------------------------
app.get('/c/:id', (req, res) => {
  const link = db.links[req.params.id];
  if (!link) {
    return res.status(404).send(page('Link not found', `
      <div class="wrap"><h1>Link not found</h1>
      <p class="sub">This check-in link is invalid or has been removed.</p></div>`));
  }

  res.send(page('Check in', `
  <div class="wrap">
    <h1>👋 You've been invited to check in</h1>
    <p class="sub">${esc(link.label ? link.label + ' · ' : '')}This is a friendly check-in.</p>

    <div class="consent">
      <b>Here's exactly what this page can do — only if you choose:</b>
      <ul style="margin:10px 0 0; padding-left:20px; line-height:1.6">
        <li>Take a <b>selfie</b> using your camera (you see it before sending).</li>
        <li>Share your <b>current location</b> once.</li>
      </ul>
      <p class="muted" style="margin:10px 0 0">Nothing is captured or sent until you press <b>Send check-in</b>. You can skip either part, or decline entirely. Your browser will also ask its own permission before the camera or location turns on.</p>
    </div>

    <div class="card">
      <label>Your name (optional)</label>
      <input type="text" id="name" placeholder="e.g. Alex" maxlength="40">
    </div>

    <div class="card">
      <h2 style="margin-top:0">1 · Selfie <span class="muted">(optional)</span></h2>
      <video id="video" autoplay playsinline muted style="display:none"></video>
      <img id="shot" class="shot" style="display:none" alt="your selfie">
      <canvas id="canvas" style="display:none"></canvas>
      <div id="cam-idle">
        <button id="startCam" type="button">Turn on camera</button>
      </div>
      <div id="cam-live" style="display:none">
        <button id="capture" type="button">📸 Capture</button>
        <button id="stopCam" type="button" class="ghost">Cancel</button>
      </div>
      <div id="cam-done" style="display:none">
        <span class="ok-text">✓ Selfie ready.</span>
        <button id="retake" type="button" class="ghost">Retake</button>
      </div>
      <p id="camMsg" class="muted"></p>
    </div>

    <div class="card">
      <h2 style="margin-top:0">2 · Location <span class="muted">(optional)</span></h2>
      <button id="getLoc" type="button" class="secondary">Share my location</button>
      <p id="locMsg" class="muted">Not shared yet.</p>
    </div>

    <div class="card">
      <button id="send" type="button">Send check-in</button>
      <button id="decline" type="button" class="danger">Decline</button>
      <p id="sendMsg" class="muted"></p>
    </div>
  </div>

  <script>
    const ID = ${JSON.stringify(link.id)};
    let stream = null, photoData = null, location = null;

    const video = document.getElementById('video');
    const shot = document.getElementById('shot');
    const canvas = document.getElementById('canvas');
    const camIdle = document.getElementById('cam-idle');
    const camLive = document.getElementById('cam-live');
    const camDone = document.getElementById('cam-done');
    const camMsg = document.getElementById('camMsg');

    document.getElementById('startCam').onclick = async () => {
      camMsg.textContent = '';
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
        video.srcObject = stream;
        video.style.display = 'block';
        shot.style.display = 'none';
        camIdle.style.display = 'none';
        camLive.style.display = 'block';
        camDone.style.display = 'none';
      } catch (e) {
        camMsg.textContent = 'Camera unavailable or permission denied. You can still skip this.';
      }
    };

    function stopStream() {
      if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
      video.style.display = 'none';
    }

    document.getElementById('stopCam').onclick = () => {
      stopStream();
      camLive.style.display = 'none';
      camIdle.style.display = 'block';
    };

    document.getElementById('capture').onclick = () => {
      const w = video.videoWidth || 480, h = video.videoHeight || 640;
      canvas.width = w; canvas.height = h;
      canvas.getContext('2d').drawImage(video, 0, 0, w, h);
      photoData = canvas.toDataURL('image/jpeg', 0.82);
      shot.src = photoData;
      shot.style.display = 'block';
      stopStream();
      camLive.style.display = 'none';
      camDone.style.display = 'block';
    };

    document.getElementById('retake').onclick = () => {
      photoData = null;
      shot.style.display = 'none';
      camDone.style.display = 'none';
      document.getElementById('startCam').click();
    };

    document.getElementById('getLoc').onclick = () => {
      const locMsg = document.getElementById('locMsg');
      if (!navigator.geolocation) { locMsg.textContent = 'Geolocation not supported.'; return; }
      locMsg.textContent = 'Requesting…';
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          location = { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy };
          locMsg.innerHTML = '<span class="ok-text">✓ Location ready (' + location.lat.toFixed(4) + ', ' + location.lng.toFixed(4) + ')</span>';
        },
        (err) => { locMsg.textContent = 'Could not get location: ' + err.message + '. You can still skip this.'; },
        { enableHighAccuracy: true, timeout: 12000 }
      );
    };

    document.getElementById('send').onclick = async () => {
      const sendMsg = document.getElementById('sendMsg');
      const name = document.getElementById('name').value.trim();
      if (!photoData && !location) {
        sendMsg.textContent = 'Nothing selected yet — add a selfie or location, or press Decline.';
        return;
      }
      sendMsg.textContent = 'Sending…';
      stopStream();
      try {
        const r = await fetch('/c/' + ID + '/submit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, photo: photoData, location }),
        });
        if (!r.ok) throw new Error('server');
        document.querySelector('.wrap').innerHTML =
          '<h1>✅ Thanks' + (name ? ', ' + name.replace(/[<>]/g,'') : '') + '!</h1>' +
          '<p class="sub">Your check-in was sent. You chose exactly what to share. You can close this tab.</p>';
      } catch (e) {
        sendMsg.textContent = 'Something went wrong sending. Please try again.';
      }
    };

    document.getElementById('decline').onclick = async () => {
      stopStream();
      try {
        await fetch('/c/' + ID + '/decline', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      } catch (e) {}
      document.querySelector('.wrap').innerHTML =
        '<h1>No problem 👍</h1><p class="sub">You declined. Nothing was shared. You can close this tab.</p>';
    };

    window.addEventListener('pagehide', stopStream);
  </script>`));
});

app.post('/c/:id/submit', (req, res) => {
  const link = db.links[req.params.id];
  if (!link) return res.status(404).json({ error: 'not found' });

  const { name, photo, location } = req.body || {};
  const sub = {
    at: Date.now(),
    name: typeof name === 'string' ? name.slice(0, 40) : '',
    declined: false,
    photo: null,
    location: null,
    ip: req.ip,
  };

  // Save selfie as a file if provided
  if (typeof photo === 'string' && photo.startsWith('data:image/')) {
    const m = photo.match(/^data:image\/(\w+);base64,(.+)$/);
    if (m) {
      const ext = m[1] === 'jpeg' ? 'jpg' : m[1];
      const fname = `${req.params.id}-${newId(6)}.${ext}`;
      try {
        fs.writeFileSync(path.join(UPLOAD_DIR, fname), Buffer.from(m[2], 'base64'));
        sub.photo = fname;
      } catch {}
    }
  }

  if (location && typeof location.lat === 'number' && typeof location.lng === 'number') {
    sub.location = {
      lat: location.lat,
      lng: location.lng,
      accuracy: Number(location.accuracy) || 0,
    };
  }

  link.submissions.push(sub);
  saveDB(db);
  res.json({ ok: true });
});

app.post('/c/:id/decline', (req, res) => {
  const link = db.links[req.params.id];
  if (!link) return res.status(404).json({ error: 'not found' });
  link.submissions.push({ at: Date.now(), name: '', declined: true, photo: null, location: null });
  saveDB(db);
  res.json({ ok: true });
});

// Serve uploaded selfies (admin-gated)
app.get('/uploads/:file', requireAdmin, (req, res) => {
  const file = path.basename(req.params.file);
  res.sendFile(path.join(UPLOAD_DIR, file), (err) => {
    if (err) res.status(404).end();
  });
});

// Root → send people to the right place
app.get('/', (req, res) => {
  res.redirect(isAdmin(req) ? '/admin' : '/admin/login');
});

app.listen(PORT, () => {
  console.log(`\nCheck-in booth running at http://localhost:${PORT}`);
  console.log(`Admin login:  http://localhost:${PORT}/admin/login`);
  console.log(`  username: ${ADMIN_USER}`);
  console.log(`  password: ${ADMIN_PASS}\n`);
});
