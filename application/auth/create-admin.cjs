'use strict';
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const { promisify } = require('node:util');
const scrypt = promisify(crypto.scrypt);

(async () => {
  const email = String(process.env.SEATSENSE_ADMIN_EMAIL || 'dana.morgan@gmail.com').trim().toLowerCase();
  const password = process.env.SEATSENSE_ADMIN_PASSWORD || '';
  const databasePath = process.env.SEATSENSE_DB_PATH || path.resolve(__dirname, '../../data/seatsense.db');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw Error('Enter a valid administrator email.');
  if (password.length < 12 || password.length > 128 || Buffer.byteLength(password) > 512) throw Error('Set SEATSENSE_ADMIN_PASSWORD to a password of 12–128 characters (maximum 512 UTF-8 bytes).');
  const db = new DatabaseSync(databasePath);
  try {
    db.exec(`CREATE TABLE IF NOT EXISTS admin_users (email TEXT PRIMARY KEY, salt TEXT NOT NULL, password_hash TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)`);
    const salt = crypto.randomBytes(16).toString('hex');
    const digest = (await scrypt(password, Buffer.from(salt, 'hex'), 64, { N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024 })).toString('hex');
    const timestamp = Date.now();
    db.prepare(`INSERT INTO admin_users(email,salt,password_hash,created_at,updated_at) VALUES(?,?,?,?,?)
      ON CONFLICT(email) DO UPDATE SET salt=excluded.salt,password_hash=excluded.password_hash,updated_at=excluded.updated_at`)
      .run(email, salt, digest, timestamp, timestamp);
    console.log(`SUCCESS: Admin account created/updated for ${email}`);
    console.log('The password is stored as a salted scrypt hash in the SeatSense database.');
  } finally { db.close(); }
})().catch(error => { console.error('Admin setup failed:', error.message); process.exitCode = 1; });
