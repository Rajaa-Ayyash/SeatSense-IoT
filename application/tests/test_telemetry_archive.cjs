'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createTelemetryArchive,readTelemetryArchive}=require('../auth/telemetry-archive.cjs');
const at=1800000000000;
const envelope=(patch={},outer={})=>({
    topicDeviceId:'ESP32-01',
    reading:{v:1,deviceId:'ESP32-01',seatId:'S1',bootId:'aabbccddeeff0011',
        seq:1,state:'AVAILABLE',capturedUptimeMs:1000,sentUptimeMs:21000,
        offlineAtCapture:true,droppedTotal:0,...patch},...outer
});
function fixture(fn){
    const db=new DatabaseSync(':memory:');
    try{fn(db,createTelemetryArchive({db,now:()=>at}));}finally{db.close();}
}

test('Stores an observation before returning ACK; capture age is explicit',()=>fixture((db,archive)=>{
    const result=archive.store(envelope());
    assert.deepEqual(result,{accepted:true,duplicate:false,deviceId:'ESP32-01',ack:'aabbccddeeff0011:1'});
    const row=db.prepare('SELECT * FROM telemetry_archive').get();
    assert.equal(row.capture_uptime_ms,1000);
    assert.equal(row.received_at,at);
    assert.equal(row.estimated_captured_at,at-20000);
    assert.equal(row.delayed,1);
}));

test('Lost ACK retry is idempotent and preserves first estimated time',()=>fixture((db,archive)=>{
    archive.store(envelope());
    const later=createTelemetryArchive({db,now:()=>at+6000});
    const result=later.store(envelope({sentUptimeMs:27000,droppedTotal:2}));
    assert.equal(result.duplicate,true);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM telemetry_archive').get().n,1);
    const row=db.prepare('SELECT * FROM telemetry_archive').get();
    assert.equal(row.received_at,at);
    assert.equal(row.estimated_captured_at,at-20000);
    assert.equal(row.reported_dropped,2);
}));

test('Conflicting reuse of event ID is not acknowledged or overwritten',()=>fixture((db,archive)=>{
    archive.store(envelope());
    for(const patch of [{state:'OCCUPIED'},{seatId:'S2'},{capturedUptimeMs:2000},{offlineAtCapture:false}]){
        assert.deepEqual(archive.store(envelope(patch)),{accepted:false,reason:'CONFLICT'});
    }
    assert.equal(db.prepare('SELECT state FROM telemetry_archive').get().state,'AVAILABLE');
}));

test('Rejects invalid ownership, topic identity, timestamp, state and sequence',()=>fixture((db,archive)=>{
    const invalid=[
        envelope({seatId:'S3'}),envelope({deviceId:'ESP32-02'}),envelope({}, {topicDeviceId:'ESP32-02'}),
        envelope({capturedUptimeMs:22000}),envelope({sentUptimeMs:-1}),envelope({sentUptimeMs:at+5000}),
        envelope({state:'UNKNOWN'}),envelope({bootId:'invalid'}),envelope({seq:0}),
        envelope({seq:2**32}),envelope({offlineAtCapture:1}),envelope({droppedTotal:-1}),null
    ];
    for(const payload of invalid)assert.equal(archive.store(payload).accepted,false);
    assert.equal(readTelemetryArchive(db).stored,0);
}));

test('Boot identity separates restarted device sequences and different devices',()=>fixture((db,archive)=>{
    archive.store(envelope());
    archive.store(envelope({bootId:'0011223344556677',state:'OCCUPIED'}));
    archive.store(envelope({deviceId:'ESP32-02',seatId:'S3'}, {topicDeviceId:'ESP32-02'}));
    assert.equal(readTelemetryArchive(db).stored,3);
    assert.deepEqual(readTelemetryArchive(db).devices.map(d=>d.stored),[2,1,0,0]);
}));

test('Normal archival samples, offline/late recovery, invalid sensor states and loss counts stay distinct',()=>fixture((db,archive)=>{
    archive.store(envelope({offlineAtCapture:false,sentUptimeMs:1100,droppedTotal:0}));
    archive.store(envelope({seq:2,offlineAtCapture:false,sentUptimeMs:16000,droppedTotal:3}));
    archive.store(envelope({seq:3,offlineAtCapture:true,sentUptimeMs:1100,state:'INVALID_READING',droppedTotal:3}));
    archive.store(envelope({bootId:'0011223344556677',droppedTotal:2}));
    const summary=readTelemetryArchive(db);
    assert.equal(summary.stored,4);assert.equal(summary.delayed,3);
    assert.equal(summary.reportedDrops,5);assert.equal(summary.recent.length,3);
    assert.ok(summary.recent.some(r=>r.state==='INVALID_READING'));
}));

test('Fails rather than acknowledges an unsuccessful SQLite write',()=>fixture((db,archive)=>{
    db.exec("CREATE TRIGGER reject_archive BEFORE INSERT ON telemetry_archive BEGIN SELECT RAISE(ABORT,'disk failure'); END;");
    assert.throws(()=>archive.store(envelope()),/disk failure/);
    assert.equal(readTelemetryArchive(db).stored,0);
}));

test('Persisted archive survives restart and never inserts incomplete historical snapshots',()=>{
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'seatsense-archive-')),filename=path.join(dir,'archive.db');
    let db;
    try{
        db=new DatabaseSync(filename);
        db.exec('CREATE TABLE seat_history(id INTEGER PRIMARY KEY,status TEXT); INSERT INTO seat_history VALUES(1,\'AVAILABLE\');');
        createTelemetryArchive({db,now:()=>at}).store(envelope());
        db.close();db=null;
        db=new DatabaseSync(filename);
        assert.equal(createTelemetryArchive({db,now:()=>at+3000}).store(envelope()).duplicate,true);
        assert.deepEqual({...db.prepare('SELECT * FROM seat_history').get()},{id:1,status:'AVAILABLE'});
        assert.equal(readTelemetryArchive(db).stored,1);
    }finally{db?.close();fs.rmSync(dir,{recursive:true,force:true});}
});
