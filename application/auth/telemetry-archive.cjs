'use strict';

// Individual observations are NOT eight-seat snapshots. Keep them independent
// of seat_history, the live state manager, historical estimates and alerts.
const UINT32_MAX = 0xffffffff;
const DELAY_MS = 15000;
const DEVICE_IDS = Array.from({length:4},(_,i)=>'ESP32-0'+(i+1));
const SCHEMA = `
CREATE TABLE IF NOT EXISTS telemetry_archive (
  device_id TEXT NOT NULL,
  boot_id TEXT NOT NULL,
  seq INTEGER NOT NULL,
  seat_id TEXT NOT NULL,
  zone TEXT NOT NULL,
  state TEXT NOT NULL,
  capture_uptime_ms INTEGER NOT NULL,
  first_age_ms INTEGER NOT NULL,
  estimated_captured_at INTEGER NOT NULL,
  received_at INTEGER NOT NULL,
  offline_at_capture INTEGER NOT NULL,
  delayed INTEGER NOT NULL,
  reported_dropped INTEGER NOT NULL,
  PRIMARY KEY (device_id, boot_id, seq)
);
CREATE INDEX IF NOT EXISTS idx_telemetry_archive_received ON telemetry_archive(received_at);
CREATE INDEX IF NOT EXISTS idx_telemetry_archive_delayed ON telemetry_archive(delayed, received_at);
`;

function initArchiveSchema(db) { db.exec(SCHEMA); }

function validateReading(envelope, now) {
    if (!envelope || typeof envelope !== 'object' || Array.isArray(envelope)) return null;
    const r = envelope.reading;
    if (!r || typeof r !== 'object' || Array.isArray(r) ||
        r.v !== 1 || typeof r.deviceId !== 'string' || !DEVICE_IDS.includes(r.deviceId) ||
        envelope.topicDeviceId !== r.deviceId ||
        typeof r.seatId !== 'string' || !/^S[1-8]$/.test(r.seatId) ||
        typeof r.bootId !== 'string' || !/^[a-f0-9]{16}$/.test(r.bootId) ||
        !Number.isSafeInteger(r.seq) || r.seq < 1 || r.seq > UINT32_MAX ||
        !['AVAILABLE','OCCUPIED','INVALID_READING'].includes(r.state) ||
        !Number.isSafeInteger(r.capturedUptimeMs) || r.capturedUptimeMs < 0 ||
        !Number.isSafeInteger(r.sentUptimeMs) || r.sentUptimeMs < r.capturedUptimeMs ||
        typeof r.offlineAtCapture !== 'boolean' ||
        !Number.isSafeInteger(r.droppedTotal) || r.droppedTotal < 0 || r.droppedTotal > UINT32_MAX ||
        !Number.isSafeInteger(now) || now < 0) return null;
    const n = Number(r.seatId.slice(1));
    const d = DEVICE_IDS.indexOf(r.deviceId);
    if (n !== d*2+1 && n !== d*2+2) return null;
    const age = r.sentUptimeMs-r.capturedUptimeMs;
    // No synchronized device wall clock: age is monotonic, the estimated
    // UTC capture time can be late by transport/bridge latency.
    if (age > now) return null;
    return {...r,zone:n<=4?'A':'B',age,estimatedAt:now-age,
        delayed:r.offlineAtCapture || age>=DELAY_MS?1:0};
}

function createTelemetryArchive({db,now=Date.now}) {
    initArchiveSchema(db);
    const find = db.prepare('SELECT * FROM telemetry_archive WHERE device_id=? AND boot_id=? AND seq=?');
    const insert = db.prepare(`INSERT INTO telemetry_archive
      (device_id,boot_id,seq,seat_id,zone,state,capture_uptime_ms,first_age_ms,
       estimated_captured_at,received_at,offline_at_capture,delayed,reported_dropped)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`);
    const report = db.prepare(`UPDATE telemetry_archive SET reported_dropped=MAX(reported_dropped,?)
        WHERE device_id=? AND boot_id=? AND seq=?`);
    return {
        store(envelope) {
            const receivedAt=now(), r=validateReading(envelope,receivedAt);
            if (!r) return {accepted:false,reason:'INVALID'};
            const old=find.get(r.deviceId,r.bootId,r.seq);
            if (old) {
                // Retry age/queue loss can change, original captured facts cannot.
                if (old.seat_id!==r.seatId || old.state!==r.state ||
                    old.capture_uptime_ms!==r.capturedUptimeMs ||
                    old.offline_at_capture!==Number(r.offlineAtCapture)) {
                    return {accepted:false,reason:'CONFLICT'};
                }
                report.run(r.droppedTotal,r.deviceId,r.bootId,r.seq);
            } else {
                insert.run(r.deviceId,r.bootId,r.seq,r.seatId,r.zone,r.state,r.capturedUptimeMs,
                    r.age,r.estimatedAt,receivedAt,Number(r.offlineAtCapture),r.delayed,r.droppedTotal);
            }
            // SQLite synchronous autocommit has succeeded before this ACK exists.
            return {accepted:true,duplicate:!!old,deviceId:r.deviceId,ack:r.bootId+':'+r.seq};
        }
    };
}

function readTelemetryArchive(db) {
    const counts=db.prepare(`SELECT device_id,COUNT(*) AS stored, SUM(delayed) AS delayed,
        MAX(received_at) AS lastReceivedAt FROM telemetry_archive GROUP BY device_id`).all();
    const drops=db.prepare(`SELECT device_id,SUM(n) AS reportedDrops FROM (
        SELECT device_id,boot_id,MAX(reported_dropped) AS n FROM telemetry_archive
        GROUP BY device_id,boot_id) GROUP BY device_id`).all();
    const devices=DEVICE_IDS.map(deviceId=>({
        deviceId,stored:0,delayed:0,lastReceivedAt:null,reportedDrops:0,
        ...counts.find(r=>r.device_id===deviceId),...drops.find(r=>r.device_id===deviceId)
    })).map(({device_id,...d})=>d);
    const recent=db.prepare(`SELECT device_id AS deviceId,seat_id AS seatId,state,
        estimated_captured_at AS estimatedAt,received_at AS receivedAt,
        first_age_ms AS ageMs,offline_at_capture AS offlineAtCapture
        FROM telemetry_archive WHERE delayed=1 ORDER BY received_at DESC,seq DESC LIMIT 24`).all();
    return {
        stored:devices.reduce((n,d)=>n+d.stored,0),
        delayed:devices.reduce((n,d)=>n+d.delayed,0),
        reportedDrops:devices.reduce((n,d)=>n+d.reportedDrops,0),
        devices,recent
    };
}

module.exports={initArchiveSchema,createTelemetryArchive,readTelemetryArchive,validateReading};
