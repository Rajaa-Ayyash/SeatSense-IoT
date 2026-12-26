'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { promisify } = require('node:util');
const { DatabaseSync } = require('node:sqlite');
const scrypt = promisify(crypto.scrypt);
const { createAdminPortal } = require('../auth/admin.cjs');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seatsense-admin-test-'));
  const databasePath = path.join(dir, 'test.db');
  const port = 19000 + (process.pid % 1000);
  const db = new DatabaseSync(databasePath);
  db.exec(`CREATE TABLE seat_history (id INTEGER PRIMARY KEY AUTOINCREMENT, snapshot_id TEXT NOT NULL, seat_id TEXT NOT NULL, zone TEXT NOT NULL, status TEXT NOT NULL, recorded_at INTEGER NOT NULL, UNIQUE(snapshot_id,seat_id));
    CREATE TABLE auth_users (email TEXT PRIMARY KEY);
    CREATE TABLE auth_alert_preferences (email TEXT PRIMARY KEY, preferences TEXT NOT NULL, last_sent_at INTEGER);
    CREATE TABLE admin_users (email TEXT PRIMARY KEY, salt TEXT NOT NULL, password_hash TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);`);
  const salt = crypto.randomBytes(16).toString('hex');
  const password = 'Admin-Test-Password-123';
  const digest = (await scrypt(password, Buffer.from(salt, 'hex'), 64, { N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024 })).toString('hex');
  db.prepare('INSERT INTO admin_users VALUES(?,?,?,?,?)').run('dana.morgan@gmail.com', salt, digest, Date.now(), Date.now());
  const insert = db.prepare('INSERT INTO seat_history(snapshot_id,seat_id,zone,status,recorded_at) VALUES(?,?,?,?,?)');
  for (let i = 1; i <= 8; i++) insert.run('snap-1', `S${i}`, i <= 4 ? 'A' : 'B', i <= 4 ? 'OCCUPIED' : 'AVAILABLE', 1000000);
  db.close();

  const server = createAdminPortal({ databasePath, port });
  await new Promise(resolve => server.listen(port, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${port}`;
  try {
    let response = await fetch(base + '/api/analytics');
    assert.equal(response.status, 401, 'analytics endpoint must require authentication');
    assert.equal((await fetch(base + '/api/health')).status,401,'health endpoint requires authentication');

    assert.equal((await fetch(base + '/api/archive')).status,401,'archive endpoint requires authentication');

    response = await fetch(base + '/login', { method: 'POST', redirect: 'manual', headers: {
      'content-type': 'application/x-www-form-urlencoded', origin: base
    }, body: new URLSearchParams({ email: 'dana.morgan@gmail.com', password: 'wrong-password-123' }) });
    assert.equal(response.status, 401, 'incorrect password must be rejected');

    response = await fetch(base + '/login', { method: 'POST', redirect: 'manual', headers: {
      'content-type': 'application/x-www-form-urlencoded', origin: base
    }, body: new URLSearchParams({ email: 'dana.morgan@gmail.com', password }) });
    assert.equal(response.status, 303, 'valid credentials must sign in');
    const cookie = response.headers.get('set-cookie').split(';')[0];

    response = await fetch(base + '/', { headers: { cookie } });
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, /Management dashboard/);
    assert.match(html, /System Health Center/);
    assert.match(html, /Offline Data Buffering/);
    const archive=await fetch(base+'/api/archive',{headers:{cookie}});
    assert.equal(archive.status,200);
    assert.equal((await archive.json()).stored,0);
    response = await fetch(base + '/api/health',{headers:{cookie}});
    assert.equal(response.status,200);
    assert.equal((await response.json()).mode,'WAITING');

    response = await fetch(base + '/api/analytics', { headers: { cookie } });
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.summary.total_snapshots, 1);
    assert.equal(data.summary.average_occupancy, 50);
    assert.equal(data.trend.length, 1);
    console.log('PASS: admin authentication and protected dashboard');

    response = await fetch(base + '/logout', { method: 'POST', redirect: 'manual', headers: { origin: base, cookie } });
    assert.equal(response.status, 303);
    response = await fetch(base + '/api/analytics', { headers: { cookie } });
    assert.equal(response.status, 401, 'logout must invalidate the session');
    assert.equal((await fetch(base + '/api/health',{headers:{cookie}})).status,401);
    console.log('PASS: protected system health endpoint and dashboard');
    assert.equal((await fetch(base+'/api/archive',{headers:{cookie}})).status,401);
    console.log('PASS: protected archive endpoint and dashboard');
    console.log('PASS: logout invalidates access');
  } finally {
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(dir, { recursive: true, force: true });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
