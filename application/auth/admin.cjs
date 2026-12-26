'use strict';
const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { initArchiveSchema, readTelemetryArchive } = require('./telemetry-archive.cjs');
const { initHealthSchema, readHealth } = require('./incident-manager.cjs');
const { promisify } = require('node:util');
const scrypt = promisify(crypto.scrypt);

const DEFAULT_ADMIN = 'dana.morgan@gmail.com';
const SESSION_TTL = 8 * 60 * 60 * 1000;
const rand = () => crypto.randomBytes(32).toString('hex');
const safe = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cookies = req => Object.fromEntries((req.headers.cookie || '').split(';').map(x => x.trim().split('=' )).filter(x => x.length === 2));

function createAdminPortal({ databasePath = path.resolve(__dirname, '../../data/seatsense.db'), port = 1883, host = '127.0.0.1', now = Date.now } = {}) {
  const db = new DatabaseSync(databasePath);
  db.exec(`PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS admin_users (
      email TEXT PRIMARY KEY,
      salt TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );`);
  initHealthSchema(db);
  initArchiveSchema(db);
  const lookup = db.prepare('SELECT * FROM admin_users WHERE email=?');
  const sessions = new Map();
  const limits = new Map();
  const origins = new Set([`http://localhost:${port}`, `http://127.0.0.1:${port}`]);
  const dummySalt = crypto.randomBytes(16).toString('hex');
  const dummyHash = crypto.randomBytes(64);
  const hash = (password, salt) => scrypt(password, Buffer.from(salt, 'hex'), 64, { N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024 });
  const session = req => sessions.get(cookies(req).ss_admin);
  const cookie = (name, value, seconds) => `${name}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${seconds}${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`;
  const clean = () => { for (const [k, v] of sessions) if (v.expires <= now()) sessions.delete(k); for (const [k, v] of limits) if (v.expires <= now()) limits.delete(k); };
  const rate = (key, max, ttl) => { let v = limits.get(key); if (!v || v.expires <= now()) { v = { count: 0, expires: now() + ttl }; limits.set(key, v); } if (v.count >= max) return false; v.count++; return true; };
  const reply = (res, status, type, body, extra = {}) => {
    res.writeHead(status, {
      'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'DENY',
      'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
      ...extra
    });
    res.end(body);
  };
  const html = (res, status, body) => reply(res, status, 'text/html; charset=utf-8', body);
  const json = (res, status, body) => reply(res, status, 'application/json; charset=utf-8', JSON.stringify(body));
  const redirect = (res, location, headers = {}) => reply(res, 303, 'text/plain', '', { Location: location, ...headers });
  const readBody = async req => {
    if (!/^application\/x-www-form-urlencoded(?:;|$)/i.test(req.headers['content-type'] || '')) throw Error('Invalid form');
    let raw = ''; for await (const chunk of req) { raw += chunk; if (Buffer.byteLength(raw) > 4096) throw Error('Body too large'); }
    return new URLSearchParams(raw);
  };
  const loginPage = (message = '') => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SeatSense · Admin sign in</title><link rel="stylesheet" href="/app.css"></head><body class="login-page"><main class="login-card"><div class="login-brand"><span>S</span><div>SeatSense<small>ADMINISTRATION</small></div></div><h1>Welcome back.</h1><p class="muted">Sign in to access campus space analytics.</p>${message ? `<p class="notice" role="alert">${safe(message)}</p>` : ''}<form method="post" action="/login"><label for="email">Administrator email</label><input id="email" name="email" type="email" autocomplete="username" required value="${safe(DEFAULT_ADMIN)}"><label for="password">Password</label><input id="password" name="password" type="password" autocomplete="current-password" required maxlength="128"><button type="submit">Sign in</button></form><p class="login-foot">Restricted access · Authorized administrators only</p></main></body></html>`;
  const dashboardPage = email => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SeatSense · Admin Dashboard</title><link rel="stylesheet" href="/app.css"><link rel="stylesheet" href="/health.css"></head><body><header class="topbar"><div class="brand"><span>S</span><div>SeatSense<small>MANAGEMENT</small></div></div><div class="top-actions"><span>Signed in as <strong>${safe(email)}</strong></span><form method="post" action="/logout"><button class="signout" type="submit">Sign out</button></form></div></header><main class="shell"><section class="hero"><div><div class="eyebrow">CAMPUS SPACE ANALYTICS</div><h1>Management dashboard</h1><p>Track occupancy, compare study zones and understand seat usage.</p></div><div class="updated" id="updated">Loading data…</div></section><section class="panel health-panel" id="system-health"><div class="health-top"><div><h2>System Health Center</h2><p class="health-muted">Device connectivity, sensor diagnostics and incident history.</p></div><div><span class="health-pill neutral" id="health-mode" role="status">Loading health…</span><p class="health-muted" id="health-last">Waiting for observations</p></div></div><div class="health-metrics" id="health-metrics"></div><div class="health-device-grid" id="health-devices"></div><p class="health-note">Uptime is measured only over observed intervals with matching, confirmed statuses. Monitoring gaps are excluded. An unknown reading indicates a possible sensor or telemetry problem, not proven hardware failure.</p><h3 class="health-heading">Open incidents</h3><div class="health-active-grid" id="health-active"><p class="muted">Loading…</p></div><h3 class="health-heading">Recent resolved incidents</h3><div class="health-table"><table><thead><tr><th>Incident</th><th>Target</th><th>First observed</th><th>Resolved</th><th>Elapsed</th><th>Recovery email</th></tr></thead><tbody id="health-history"><tr><td colspan="6">Loading…</td></tr></tbody></table></div><p class="health-note">Times use Palestine time. Sensor incident emails are grouped when pending together. Device connectivity alerts continue through the existing notification service.</p></section><section class="panel health-panel" id="telemetry-archive"><div class="health-top"><div><h2>Offline Data Buffering</h2><p class="health-muted">Stored device observations and recovered telemetry.</p></div><span id="archive-status" class="health-pill neutral" role="status">Loading archive…</span></div><div class="health-metrics" id="archive-metrics"></div><div class="health-device-grid" id="archive-devices"></div><h3 class="health-heading">Recently recovered or delayed observations</h3><div class="health-table"><table><thead><tr><th>Device</th><th>Seat</th><th>Reading</th><th>Estimated capture</th><th>Stored at</th><th>Queued age</th></tr></thead><tbody id="archive-history"></tbody></table></div><p class="health-note">Capture times are estimates from the device monotonic clock and server receipt time (Palestine time). The archive is separate from live occupancy and snapshot-based analytics. Reported drops exclude unreported loss, including volatile data lost on restart.</p></section><section class="section-head"><h2>Latest recorded occupancy</h2><span id="latest-time">—</span></section><section class="metrics" id="live-metrics"><article class="metric"><span>Total seats</span><strong>8</strong><small>Across 2 zones</small></article><article class="metric free"><span>Available</span><strong>—</strong><small>Confirmed free</small></article><article class="metric busy"><span>Occupied</span><strong>—</strong><small>Confirmed in use</small></article><article class="metric"><span>Occupancy</span><strong>—</strong><small>Latest recorded snapshot</small></article></section><div id="warning"></div><div class="two-col"><section class="panel"><div class="panel-head"><div><h2>Occupancy trend</h2><p>Latest 30 recorded snapshots</p></div><div class="legend"><span><i class="complete"></i>Complete</span><span><i class="partial"></i>Minimum</span></div></div><div class="chart-wrap"><div class="axis"><span>100%</span><span>75%</span><span>50%</span><span>25%</span><span>0%</span></div><div class="chart" id="trend"></div></div><div class="selected" id="selected">Select a bar to inspect a snapshot.</div></section><section class="panel"><div class="panel-head"><div><h2>Zone comparison</h2><p>Latest recorded snapshot</p></div></div><div id="zones"><p class="muted">Waiting for data…</p></div><p class="note">Each zone contains four seats.</p></section></div><section class="section-head"><h2>Historical performance</h2><span id="snapshot-count">—</span></section><section class="metrics history" id="history-metrics"><article class="metric"><span>Average occupancy</span><strong>—</strong><small>Complete snapshots only</small></article><article class="metric busy"><span>Peak occupancy</span><strong>—</strong><small>Highest recorded rate</small></article><article class="metric free"><span>Lowest occupancy</span><strong>—</strong><small>Lowest recorded rate</small></article><article class="metric"><span>Peak sampled hour</span><strong>—</strong><small>Server local time</small></article></section><p class="data-note" id="data-note">—</p><section class="panel duration-panel"><div class="panel-head"><div><h2>Seat usage duration</h2><p>Estimated occupied and available time per seat</p></div></div><div class="table-scroll"><table><thead><tr><th>Seat</th><th>Zone</th><th>Recorded time</th><th>Occupied</th><th>Available</th></tr></thead><tbody id="duration"><tr><td colspan="5">Loading…</td></tr></tbody></table></div><p class="note">Estimated from consecutive known readings. Gaps over 120 seconds and time after the last reading are excluded. Unknown intervals are not counted.</p></section><section class="section-head"><h2>Student accounts &amp; email alerts</h2></section><section class="metrics accounts" id="accounts"><article class="metric"><span>Registered accounts</span><strong>—</strong><small>Verified university accounts</small></article><article class="metric free"><span>Enabled email alerts</span><strong>—</strong><small>Opted in; schedule still applies</small></article><article class="metric"><span>Accounts notified</span><strong>—</strong><small>At least one successful email send</small></article></section><footer>SeatSense · Local management dashboard · Historical analytics include test readings.</footer></main><script src="/app.js" defer></script><script src="/health.js" defer></script><script src="/archive.js" defer></script></body></html>`;

  const analytics = () => {
    const summary = db.prepare(`WITH counts AS (
      SELECT snapshot_id, MAX(recorded_at) event_time, COUNT(*) total_seats,
        SUM(status='OCCUPIED') occupied, SUM(status='AVAILABLE') available
      FROM seat_history GROUP BY snapshot_id
    ), snapshots AS (
      SELECT *, CASE WHEN total_seats=8 AND occupied+available=8 THEN 100.0*occupied/8 END occupancy FROM counts
    ), hourly AS (
      SELECT strftime('%H',event_time/1000,'unixepoch','localtime') hour, AVG(occupancy) avg_occupancy
      FROM snapshots WHERE occupancy IS NOT NULL GROUP BY hour
    )
    SELECT (SELECT COUNT(*) FROM seat_history) total_records, COUNT(*) total_snapshots,
      ROUND(AVG(occupancy),2) average_occupancy, ROUND(MAX(occupancy),2) highest_occupancy,
      ROUND(MIN(occupancy),2) lowest_occupancy,
      (SELECT hour FROM hourly ORDER BY avg_occupancy DESC,hour LIMIT 1) peak_hour,
      (SELECT ROUND(avg_occupancy,2) FROM hourly ORDER BY avg_occupancy DESC,hour LIMIT 1) peak_hour_occupancy,
      COUNT(occupancy) complete_snapshots FROM snapshots`).get();
    const trend = db.prepare(`SELECT * FROM (
      SELECT snapshot_id, MAX(recorded_at) event_time, SUM(status='OCCUPIED') occupied,
        SUM(status='AVAILABLE') available, 8-SUM(status IN ('OCCUPIED','AVAILABLE')) unknown,
        CASE WHEN SUM(status IN ('OCCUPIED','AVAILABLE'))>0 THEN ROUND(100.0*SUM(status='OCCUPIED')/8,2) END occupancy,
        SUM(zone='A' AND status='OCCUPIED') zone_a_occupied,
        SUM(zone='B' AND status='OCCUPIED') zone_b_occupied,
        4-SUM(zone='A' AND status IN ('OCCUPIED','AVAILABLE')) zone_a_unknown,
        4-SUM(zone='B' AND status IN ('OCCUPIED','AVAILABLE')) zone_b_unknown, MAX(id) latest_id
      FROM seat_history GROUP BY snapshot_id ORDER BY event_time DESC,latest_id DESC LIMIT 30
    ) ORDER BY event_time ASC,latest_id ASC`).all();
    const duration = db.prepare(`WITH history AS (
      SELECT seat_id,zone,status,recorded_at,LEAD(recorded_at) OVER(PARTITION BY seat_id ORDER BY recorded_at,id) next_time FROM seat_history
    ) SELECT seat_id,zone,
      ROUND(SUM(CASE WHEN status='OCCUPIED' AND next_time-recorded_at BETWEEN 0 AND 120000 THEN next_time-recorded_at ELSE 0 END)/1000.0,2) occupied_seconds,
      ROUND(SUM(CASE WHEN status='AVAILABLE' AND next_time-recorded_at BETWEEN 0 AND 120000 THEN next_time-recorded_at ELSE 0 END)/1000.0,2) available_seconds
      FROM history GROUP BY seat_id,zone ORDER BY seat_id`).all();
    let accounts = null;
    try { accounts = db.prepare(`SELECT COUNT(u.email) registered,
      COALESCE(SUM(CASE WHEN json_valid(p.preferences) THEN CASE WHEN json_extract(p.preferences,'$.enabled')=1 THEN 1 ELSE 0 END ELSE 0 END),0) enabled,
      COALESCE(SUM(CASE WHEN p.last_sent_at IS NOT NULL THEN 1 ELSE 0 END),0) notified
      FROM auth_users u LEFT JOIN auth_alert_preferences p ON p.email=u.email`).get(); } catch {}
    return { summary, trend, duration, accounts, updatedAt: now() };
  };

  const server = http.createServer(async (req, res) => {
    clean();
    try {
      const origin = `http://${req.headers.host}`;
      if (!origins.has(origin)) return json(res, 403, { error: 'Invalid host' });
      const url = new URL(req.url, origin), p = url.pathname, auth = session(req);
      if (req.method === 'GET' && p === '/app.css') return reply(res, 200, 'text/css; charset=utf-8', fs.readFileSync(path.join(__dirname, 'admin.css')));
      if (req.method === 'GET' && p === '/health.css') return reply(res, 200, 'text/css; charset=utf-8', fs.readFileSync(path.join(__dirname, 'admin-health.css')));
      if (req.method === 'GET' && p === '/health.js') return reply(res, 200, 'text/javascript; charset=utf-8', fs.readFileSync(path.join(__dirname, 'admin-health.js')));
      if (req.method === 'GET' && p === '/archive.js') return reply(res, 200, 'text/javascript; charset=utf-8', fs.readFileSync(path.join(__dirname, 'admin-archive.js')));
      if (req.method === 'GET' && p === '/app.js') return reply(res, 200, 'text/javascript; charset=utf-8', fs.readFileSync(path.join(__dirname, 'admin-ui.js')));
      if (req.method === 'GET' && p === '/') return auth ? html(res, 200, dashboardPage(auth.email)) : html(res, 200, loginPage());
      if (req.method === 'POST' && p === '/login') {
        if (!origins.has(req.headers.origin)) return json(res, 403, { error: 'Invalid origin' });
        const data = await readBody(req), email = String(data.get('email') || '').trim().toLowerCase(), password = data.get('password') || '';
        if (password.length < 12 || password.length > 128 || Buffer.byteLength(password) > 512) return html(res, 401, loginPage('Email or password is incorrect.'));
        if (!rate('ip:' + req.socket.remoteAddress, 12, 15 * 60_000) || !rate('email:' + email, 6, 15 * 60_000)) return html(res, 429, loginPage('Too many attempts. Please wait 15 minutes.'));
        const user = lookup.get(email);
        const digest = await hash(password, user?.salt || dummySalt);
        const expected = user ? Buffer.from(user.password_hash, 'hex') : dummyHash;
        if (!user || !crypto.timingSafeEqual(digest, expected)) return html(res, 401, loginPage('Email or password is incorrect.'));
        const sid = rand(); sessions.set(sid, { email, expires: now() + SESSION_TTL });
        return redirect(res, '/', { 'Set-Cookie': cookie('ss_admin', sid, SESSION_TTL / 1000) });
      }
      if (req.method === 'POST' && p === '/logout') {
        if (!origins.has(req.headers.origin)) return json(res, 403, { error: 'Invalid origin' });
        sessions.delete(cookies(req).ss_admin);
        return redirect(res, '/', { 'Set-Cookie': cookie('ss_admin', '', 0) });
      }
      if (req.method === 'GET' && p === '/api/health') {
        if (!auth) return json(res,401,{error:'Sign in required'});
        try { return json(res,200,readHealth(db,{now})); }
        catch { return json(res,503,{error:'Health data unavailable'}); }
      }
      if (req.method === 'GET' && p === '/api/archive') {
        if (!auth) return json(res,401,{error:'Sign in required'});
        try { return json(res,200,readTelemetryArchive(db)); }
        catch { return json(res,503,{error:'Archive unavailable'}); }
      }
      if (req.method === 'GET' && p === '/api/analytics') {
        if (!auth) return json(res, 401, { error: 'Sign in required' });
        try { return json(res, 200, analytics()); } catch { return json(res, 503, { error: 'Analytics data unavailable. Check the SeatSense database.' }); }
      }
      if (!auth) return redirect(res, '/');
      return json(res, 404, { error: 'Not found' });
    } catch {
      if (!res.headersSent) return json(res, 400, { error: 'Request could not be completed' });
      res.end();
    }
  });
  server.on('close', () => db.close());
  return server;
}

if (require.main === module) {
  const databasePath = process.env.SEATSENSE_DB_PATH || path.resolve(__dirname, '../../data/seatsense.db');
  const port = Number(process.env.SEATSENSE_ADMIN_PORT || 1883);
  const server = createAdminPortal({ databasePath, port });
  server.listen(port, '127.0.0.1', () => console.log(`SeatSense Admin Login: http://localhost:${port}`));
}
module.exports = { createAdminPortal };
