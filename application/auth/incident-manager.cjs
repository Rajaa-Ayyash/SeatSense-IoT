'use strict';

const DEVICES = Array.from({ length: 4 }, (_, i) => 'ESP32-0' + (i + 1));
const SEATS = Array.from({ length: 8 }, (_, i) => 'S' + (i + 1));
const SENSOR_DELAY_MS = 30_000;
const HEALTH_GAP_MS = 20_000;
const seatDevice = seat => DEVICES[Math.floor((Number(seat.slice(1)) - 1) / 2)];
const seatZone = seat => Number(seat.slice(1)) <= 4 ? 'A' : 'B';
const known = status => status === 'AVAILABLE' || status === 'OCCUPIED';

function initHealthSchema(db) {
    db.exec(`
        CREATE TABLE IF NOT EXISTS health_observation (
            id INTEGER PRIMARY KEY CHECK(id=1),
            snapshot_at INTEGER NOT NULL,
            snapshot_json TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS health_incidents (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            kind TEXT NOT NULL CHECK(kind IN ('SENSOR','DEVICE','BROKER','MONITORING')),
            target TEXT NOT NULL,
            device_id TEXT,
            zone TEXT,
            started_at INTEGER NOT NULL,
            opened_at INTEGER NOT NULL,
            resolved_at INTEGER
        );
        CREATE UNIQUE INDEX IF NOT EXISTS health_one_active
            ON health_incidents(kind,target) WHERE resolved_at IS NULL;
        CREATE TABLE IF NOT EXISTS health_device_time (
            device_id TEXT PRIMARY KEY,
            online_ms INTEGER NOT NULL DEFAULT 0,
            offline_ms INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE IF NOT EXISTS health_mail_events (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            incident_id INTEGER NOT NULL REFERENCES health_incidents(id),
            event TEXT NOT NULL CHECK(event IN ('OPENED','RESOLVED')),
            event_at INTEGER NOT NULL,
            state TEXT NOT NULL DEFAULT 'PENDING'
                CHECK(state IN ('PENDING','SENDING','SENT','FAILED','UNCONFIRMED')),
            UNIQUE(incident_id,event)
        );
    `);
}

function validateSnapshot(input) {
    if (!input || input.version !== 1 ||
        !Number.isSafeInteger(input.snapshotAt) || input.snapshotAt < 0 ||
        ![true, false, null].includes(input.brokerConnected)) return null;

    function collection(items, ids, key, statuses) {
        if (!Array.isArray(items) || items.length !== ids.length) return null;
        const map = new Map();
        for (const item of items) {
            if (!item || !ids.includes(item[key]) || map.has(item[key]) ||
                !statuses.includes(item.status)) return null;
            map.set(item[key], item.status);
        }
        return ids.map(id => ({ [key]: id, status: map.get(id) }));
    }

    const seats = collection(input.seats, SEATS, 'seatId', ['AVAILABLE','OCCUPIED','UNKNOWN']);
    const devices = collection(input.devices, DEVICES, 'deviceId', ['ONLINE','OFFLINE','UNKNOWN']);
    if (!seats || !devices) return null;
    // Contradictory/partial input must not be used to diagnose a sensor.
    if (input.brokerConnected === true && seats.some(s => known(s.status) &&
        devices.find(d => d.deviceId === seatDevice(s.seatId)).status !== 'ONLINE')) return null;
    if (input.brokerConnected === false && (seats.some(s => known(s.status)) ||
        devices.some(d => d.status === 'ONLINE'))) return null;
    return { version: 1, snapshotAt: input.snapshotAt, brokerConnected: input.brokerConnected, seats, devices };
}

function createIncidentManager({ db, now = Date.now, sendBatch, onError = console.error,
    sensorDelayMs = SENSOR_DELAY_MS, gapMs = HEALTH_GAP_MS } = {}) {
    initHealthSchema(db);
    // A process may have exited after SMTP accepted mail but before recording the result.
    // Do not automatically resend such an ambiguous event.
    db.exec("UPDATE health_mail_events SET state='UNCONFIRMED' WHERE state='SENDING'");
    const readLast = db.prepare('SELECT * FROM health_observation WHERE id=1');
    const saveLast = db.prepare(`INSERT INTO health_observation VALUES(1,?,?)
        ON CONFLICT(id) DO UPDATE SET snapshot_at=excluded.snapshot_at,snapshot_json=excluded.snapshot_json`);
    const findActive = db.prepare('SELECT * FROM health_incidents WHERE kind=? AND target=? AND resolved_at IS NULL');
    const addIncident = db.prepare('INSERT INTO health_incidents(kind,target,device_id,zone,started_at,opened_at) VALUES(?,?,?,?,?,?)');
    const finishIncident = db.prepare('UPDATE health_incidents SET resolved_at=? WHERE id=? AND resolved_at IS NULL');
    const addMail = db.prepare('INSERT OR IGNORE INTO health_mail_events(incident_id,event,event_at) VALUES(?,?,?)');
    const addTime = db.prepare(`INSERT INTO health_device_time(device_id,online_ms,offline_ms) VALUES(?,?,?)
        ON CONFLICT(device_id) DO UPDATE SET online_ms=online_ms+excluded.online_ms,offline_ms=offline_ms+excluded.offline_ms`);
    let pending = new Map();
    let timer = null;
    let stopped = false;
    let sending = false;

    function transaction(fn) {
        db.exec('BEGIN IMMEDIATE');
        try { const value = fn(); db.exec('COMMIT'); return value; }
        catch (error) { db.exec('ROLLBACK'); throw error; }
    }

    function open(kind, target, startedAt, openedAt, deviceId = null, zone = null) {
        if (findActive.get(kind,target)) return;
        const result = addIncident.run(kind,target,deviceId,zone,startedAt,openedAt);
        if (kind === 'SENSOR') addMail.run(result.lastInsertRowid,'OPENED',openedAt);
    }

    function resolve(kind,target,at) {
        const incident = findActive.get(kind,target);
        if (!incident) return;
        finishIncident.run(Math.max(at,incident.opened_at),incident.id);
        if (kind === 'SENSOR') addMail.run(incident.id,'RESOLVED',at);
    }

    function ingest(input) {
        const s = validateSnapshot(input);
        const receivedAt = now();
        if (!s) return { accepted:false, reason:'INVALID' };
        if (stopped || s.snapshotAt > receivedAt + 2000 ||
            receivedAt - s.snapshotAt > gapMs) return { accepted:false, reason:'STALE' };
        const nextPending = new Map(pending);
        const result = transaction(() => {
            const last = readLast.get();
            const at = s.snapshotAt;
            if (last && at <= last.snapshot_at) return { accepted:false, reason:'OUT_OF_ORDER' };
            const previous = last ? JSON.parse(last.snapshot_json) : null;
            const elapsed = last ? at - last.snapshot_at : 0;
            if (!last || elapsed > gapMs) {
                nextPending.clear();
                if (last) open('MONITORING','HEALTH_FEED',last.snapshot_at + gapMs,at);
            }
            resolve('MONITORING','HEALTH_FEED',at);

            if (previous && elapsed <= gapMs &&
                previous.brokerConnected === true && s.brokerConnected === true) {
                for (const d of s.devices) {
                    const before = previous.devices.find(x => x.deviceId === d.deviceId);
                    // Count only intervals bracketed by matching confirmed statuses.
                    if (before.status === d.status && d.status !== 'UNKNOWN')
                        addTime.run(d.deviceId,d.status === 'ONLINE' ? elapsed : 0,d.status === 'OFFLINE' ? elapsed : 0);
                }
            }

            if (s.brokerConnected === false) open('BROKER','MQTT',at,at);
            if (s.brokerConnected === true) resolve('BROKER','MQTT',at);

            for (const d of s.devices) {
                if (s.brokerConnected === true) {
                    if (d.status === 'OFFLINE') open('DEVICE',d.deviceId,at,at,d.deviceId,
                        Number(d.deviceId.slice(-1)) <= 2 ? 'A' : 'B');
                    if (d.status === 'ONLINE') resolve('DEVICE',d.deviceId,at);
                }
                // Offline, unconfirmed, or broker-down observations do not prove a sensor recovered.
                for (const seat of s.seats.filter(x => seatDevice(x.seatId) === d.deviceId)) {
                    if (s.brokerConnected !== true || d.status !== 'ONLINE') {
                        nextPending.delete(seat.seatId);
                        continue;
                    }
                    if (known(seat.status)) {
                        nextPending.delete(seat.seatId);
                        resolve('SENSOR',seat.seatId,at);
                    } else {
                        if (!nextPending.has(seat.seatId)) nextPending.set(seat.seatId,at);
                        const since = nextPending.get(seat.seatId);
                        if (at - since >= sensorDelayMs)
                            open('SENSOR',seat.seatId,since,at,d.deviceId,seatZone(seat.seatId));
                    }
                }
            }
            saveLast.run(at,JSON.stringify(s));
            return { accepted:true };
        });
        if (result.accepted) pending = nextPending;
        return result;
    }

    function checkSilence() {
        if (stopped) return;
        const last = readLast.get();
        const at = now();
        if (last && at - last.snapshot_at > gapMs) {
            transaction(() => open('MONITORING','HEALTH_FEED',last.snapshot_at + gapMs,at));
            pending.clear();
        }
    }

    async function flushMail() {
        if (sending || stopped || typeof sendBatch !== 'function') return;
        sending = true;
        try {
            const events = transaction(() => {
                const rows = db.prepare(`SELECT m.id AS mailId,m.event,m.event_at AS eventAt,
                    i.id AS incidentId,i.target AS seatId,i.device_id AS deviceId,
                    i.zone,i.started_at AS startedAt,i.opened_at AS openedAt,i.resolved_at AS resolvedAt
                    FROM health_mail_events m JOIN health_incidents i ON i.id=m.incident_id
                    WHERE m.state='PENDING' ORDER BY m.id LIMIT 32`).all();
                const mark = db.prepare("UPDATE health_mail_events SET state='SENDING' WHERE id=?");
                for (const row of rows) mark.run(row.mailId);
                return rows;
            });
            if (!events.length) return;
            let status = 'SENT';
            try { await sendBatch(events); }
            catch { status = 'FAILED'; onError('SeatSense sensor incident email failed; check SMTP configuration.'); }
            if (!stopped) transaction(() => {
                const mark = db.prepare('UPDATE health_mail_events SET state=? WHERE id=?');
                for (const row of events) mark.run(status,row.mailId);
            });
        } finally { sending = false; }
    }

    function tick() {
        if (stopped) return;
        try { checkSilence(); } catch { onError('SeatSense health monitoring check failed.'); }
        flushMail().catch(() => onError('SeatSense incident mail queue failed.'));
    }
    function start() {
        if (timer || stopped) return;
        timer = setInterval(tick,3000);
        timer.unref?.();
        tick();
    }
    function stop() {
        stopped = true;
        if (timer) clearInterval(timer);
        timer = null;
        pending.clear();
    }
    return { ingest, checkSilence, flushMail, start, stop };
}

function readHealth(db, { now = Date.now, gapMs = HEALTH_GAP_MS } = {}) {
    const at = now();
    const last = db.prepare('SELECT * FROM health_observation WHERE id=1').get();
    const snapshot = last ? JSON.parse(last.snapshot_json) : null;
    const mode = !snapshot ? 'WAITING' :
        at - snapshot.snapshotAt > gapMs || snapshot.snapshotAt > at + 2000 ? 'UNAVAILABLE' :
        snapshot.brokerConnected === false ? 'BROKER_DOWN' :
        snapshot.brokerConnected !== true ? 'BROKER_UNKNOWN' : 'LIVE';
    const time = db.prepare('SELECT * FROM health_device_time').all();
    const devices = DEVICES.map(deviceId => {
        const status = mode === 'LIVE' ? snapshot.devices.find(d => d.deviceId === deviceId).status : 'UNKNOWN';
        const seatStates = SEATS.filter(seat => seatDevice(seat) === deviceId).map(seatId => ({
            seatId, status: status === 'ONLINE' ? snapshot.seats.find(s => s.seatId === seatId).status : 'UNKNOWN'
        }));
        const row = time.find(d => d.device_id === deviceId);
        const onlineMs = row?.online_ms || 0, offlineMs = row?.offline_ms || 0;
        return {deviceId,status,seats:seatStates,onlineMs,offlineMs,
            uptimePct: onlineMs + offlineMs ? 100 * onlineMs / (onlineMs + offlineMs) : null};
    });

    const rows = db.prepare(`SELECT i.*,
        (SELECT state FROM health_mail_events WHERE incident_id=i.id AND event='OPENED') open_mail,
        (SELECT state FROM health_mail_events WHERE incident_id=i.id AND event='RESOLVED') recovery_mail
        FROM health_incidents i WHERE i.resolved_at IS NULL OR i.id IN
        (SELECT id FROM health_incidents WHERE resolved_at IS NOT NULL ORDER BY resolved_at DESC,id DESC LIMIT 50)
        ORDER BY i.resolved_at IS NOT NULL, i.opened_at DESC,i.id DESC`).all();
    const incidents = rows.map(row => {
        const device = devices.find(d => d.deviceId === row.device_id);
        const verified = row.kind === 'MONITORING' ? mode === 'UNAVAILABLE' :
            row.kind === 'BROKER' ? mode === 'BROKER_DOWN' :
            row.kind === 'DEVICE' ? mode === 'LIVE' && device?.status === 'OFFLINE' :
            mode === 'LIVE' && device?.status === 'ONLINE' &&
                device.seats.some(s => s.seatId === row.target && s.status === 'UNKNOWN');
        return { ...row, state: row.resolved_at !== null ? 'RESOLVED' : verified ? 'ACTIVE' : 'UNVERIFIED',
            durationMs: Math.max(0,(row.resolved_at ?? at) - row.started_at) };
    });
    return { mode, lastSnapshotAt: snapshot?.snapshotAt ?? null, updatedAt:at, devices,
        active:incidents.filter(i => i.state !== 'RESOLVED'), recent:incidents.filter(i => i.state === 'RESOLVED') };
}

module.exports = { DEVICES, SEATS, SENSOR_DELAY_MS, HEALTH_GAP_MS, initHealthSchema, validateSnapshot, createIncidentManager, readHealth };
