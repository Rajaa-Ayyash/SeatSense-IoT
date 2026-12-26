'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const {DEVICES,SEATS,createIncidentManager,readHealth}=require('../auth/incident-manager.cjs');
const {incidentEmail}=require('../auth/incident-email-templates.cjs');

function fixture(t,sendBatch){
    const db=new DatabaseSync(':memory:');
    let clock=1_800_000_000_000;
    const now=()=>clock;
    let manager=createIncidentManager({db,now,sendBatch,onError:()=>{}});
    t.after(()=>{manager.stop();db.close();});
    const data=(unknown=[],offline=[],broker=true,unknownDevices=[])=>({
        version:1,snapshotAt:clock,brokerConnected:broker,
        seats:SEATS.map(seatId=>({seatId,status:broker!==true||offline.includes(DEVICES[Math.floor((+seatId.slice(1)-1)/2)])||
            unknownDevices.includes(DEVICES[Math.floor((+seatId.slice(1)-1)/2)])||unknown.includes(seatId)?'UNKNOWN':'AVAILABLE'})),
        devices:DEVICES.map(deviceId=>({deviceId,status:broker===false||offline.includes(deviceId)?'OFFLINE':broker===null||unknownDevices.includes(deviceId)?'UNKNOWN':'ONLINE'}))
    });
    function push(ms=0,unknown=[],offline=[],broker=true,unknownDevices=[]){
        clock+=ms;
        return manager.ingest(data(unknown,offline,broker,unknownDevices));
    }
    function sustain(unknown=['S1']){push(1000,unknown);for(let i=0;i<6;i++)push(5000,unknown);}
    return {db,now,data,push,sustain,health:()=>readHealth(db,{now}),advance:ms=>{clock+=ms;},
        manager:()=>manager,restart:()=>{manager.stop();manager=createIncidentManager({db,now,sendBatch,onError:()=>{}});}};
}
const count=(f,kind)=>f.health().active.filter(x=>x.kind===kind).length;

test('Waiting and healthy live operation do not invent incidents',t=>{
    const f=fixture(t);
    assert.equal(f.health().mode,'WAITING');
    f.push();assert.equal(f.health().mode,'LIVE');assert.equal(f.health().active.length,0);
});
test('Transient UNKNOWN resets without an incident',t=>{
    const f=fixture(t);f.push();f.push(1000,['S1']);f.push(15000,['S1']);f.push(1000);
    f.push(1000,['S1']);f.push(15000,['S1']);assert.equal(count(f,'SENSOR'),0);
});
test('30 seconds of UNKNOWN creates one sensor incident and no duplicate',t=>{
    const f=fixture(t);f.push();f.sustain();assert.equal(count(f,'SENSOR'),1);
    f.push(5000,['S1']);f.push(5000,['S1']);assert.equal(count(f,'SENSOR'),1);
    const x=f.health().active[0];assert.equal(x.target,'S1');assert.equal(x.device_id,'ESP32-01');
    assert.equal(x.opened_at-x.started_at,30000);assert.equal(x.open_mail,'PENDING');
});
test('Confirmed fresh reading resolves the same incident and queues recovery',t=>{
    const f=fixture(t);f.push();f.sustain();const id=f.health().active[0].id;
    f.push(1000);assert.equal(count(f,'SENSOR'),0);
    assert.equal(f.health().recent[0].id,id);assert.equal(f.health().recent[0].recovery_mail,'PENDING');
});
test('Device OFFLINE opens a device incident, never a sensor alert for its seats',t=>{
    const f=fixture(t);f.push();for(let i=0;i<8;i++)f.push(5000,[],['ESP32-01']);
    assert.equal(count(f,'DEVICE'),1);assert.equal(count(f,'SENSOR'),0);
    assert.equal(f.db.prepare('SELECT COUNT(*) n FROM health_mail_events').get().n,0);
    f.push(5000);assert.equal(count(f,'DEVICE'),0);
});
test('Broker loss creates one broker incident and suppresses device/sensor diagnosis',t=>{
    const f=fixture(t);f.push();for(let i=0;i<8;i++)f.push(5000,[],[],false);
    assert.equal(f.health().mode,'BROKER_DOWN');assert.equal(count(f,'BROKER'),1);
    assert.equal(count(f,'DEVICE'),0);assert.equal(count(f,'SENSOR'),0);
    f.push(5000);assert.equal(count(f,'BROKER'),0);
});
test('Existing sensor incident is unverified during device loss, not falsely recovered',t=>{
    const f=fixture(t);f.push();f.sustain();f.push(1000,[],['ESP32-01']);
    let x=f.health().active.find(i=>i.kind==='SENSOR');assert.equal(x.state,'UNVERIFIED');
    f.push(5000,['S1']);x=f.health().active.find(i=>i.kind==='SENSOR');assert.equal(x.state,'ACTIVE');
    f.push(1000);assert.equal(count(f,'SENSOR'),0);
});
test('Health feed silence creates one monitoring incident and resets pending timers',t=>{
    const f=fixture(t);f.push();f.push(1000,['S1']);f.push(10000,['S1']);
    f.advance(21000);f.manager().checkSilence();f.manager().checkSilence();
    assert.equal(f.health().mode,'UNAVAILABLE');assert.equal(count(f,'MONITORING'),1);
    f.push(1000,['S1']);assert.equal(count(f,'MONITORING'),0);assert.equal(count(f,'SENSOR'),0);
});
test('Ingest detects missed monitoring gap even without running the timer',t=>{
    const f=fixture(t);f.push();f.push(25000);assert.equal(f.health().mode,'LIVE');
    assert.equal(f.health().recent[0].kind,'MONITORING');
});
test('Unknown startup device and broker state are not device or sensor faults',t=>{
    const f=fixture(t);f.push(0,[],[],null);assert.equal(f.health().mode,'BROKER_UNKNOWN');
    for(let i=0;i<8;i++)f.push(5000,[],[],true,['ESP32-01']);
    assert.equal(f.health().active.length,0);
});
test('Invalid, duplicate, future and out-of-order inputs do not mutate state',t=>{
    const f=fixture(t);f.push();const before=f.health().lastSnapshotAt;
    const bad=f.data();bad.seats[0]=bad.seats[1];assert.equal(f.manager().ingest(bad).reason,'INVALID');
    assert.equal(f.manager().ingest(f.data()).reason,'OUT_OF_ORDER');
    assert.equal(f.manager().ingest({...f.data(),snapshotAt:f.now()+3000}).reason,'STALE');
    assert.equal(f.health().lastSnapshotAt,before);
});
test('Persisted incident remains after restart; no duplicated opening or false recovery',t=>{
    const f=fixture(t);f.push();f.sustain();const id=f.health().active[0].id;f.restart();
    f.push(1000,['S1']);assert.equal(f.health().active[0].id,id);
    assert.equal(f.db.prepare('SELECT COUNT(*) n FROM health_mail_events').get().n,1);
});
test('Only verified matching device intervals contribute to observed uptime',t=>{
    const f=fixture(t);f.push();f.push(5000);f.push(5000,[],['ESP32-01']);f.push(5000,[],['ESP32-01']);
    f.push(30000);const d=f.health().devices[0];assert.equal(d.onlineMs,5000);assert.equal(d.offlineMs,5000);assert.equal(d.uptimePct,50);
});
test('Multiple sensor events can share one email; states are persisted and no resend',async t=>{
    const sent=[];const f=fixture(t,async events=>sent.push(events));f.push();f.sustain(['S1','S2']);
    await f.manager().flushMail();await f.manager().flushMail();assert.equal(sent.length,1);assert.equal(sent[0].length,2);
    assert.ok(f.health().active.every(x=>x.open_mail==='SENT'));
    assert.match(incidentEmail(sent[0]).subject,/2 opened/);
    assert.match(incidentEmail(sent[0]).html,/SUSPECTED SENSOR FAULT/);
    f.push(1000);await f.manager().flushMail();assert.equal(sent.length,2);assert.ok(sent[1].every(x=>x.event==='RESOLVED'));
});
test('Failed SMTP is visible and not silently retried; ambiguous sends survive restart',async t=>{
    let attempts=0;const f=fixture(t,async()=>{attempts++;throw Error('test SMTP failure');});f.push();f.sustain();
    await f.manager().flushMail();await f.manager().flushMail();assert.equal(attempts,1);
    assert.equal(f.health().active[0].open_mail,'FAILED');
    f.db.exec("UPDATE health_mail_events SET state='SENDING'");f.restart();
    assert.equal(f.health().active[0].open_mail,'UNCONFIRMED');
});
