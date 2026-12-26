'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {DatabaseSync}=require('node:sqlite');
const {createPortal}=require('../auth/portal.cjs');
const at=1800000000000;
test('Local archive route validates input, persists before ACK, retries safely, leaves live data untouched',async()=>{
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'seatsense-buffer-test-'));
    const databasePath=path.join(dir,'test.db'),port=22000+process.pid%1000;
    let alertCalls=0,incidentCalls=0;
    const server=createPortal({databasePath,port,now:()=>at,sendCode:async()=>{},
        sendAlert:async()=>{alertCalls++;},sendDeviceAlert:async()=>{alertCalls++;},
        sendIncidentAlert:async()=>{incidentCalls++;},
        snapshot:async()=>{throw Error('No live data');}});
    let db;
    try{
        await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});
        const url='http://127.0.0.1:'+port+'/internal/buffered-reading';
        const payload={topicDeviceId:'ESP32-01',reading:{v:1,deviceId:'ESP32-01',seatId:'S1',
            bootId:'aabbccddeeff0011',seq:1,state:'INVALID_READING',capturedUptimeMs:1000,
            sentUptimeMs:30000,offlineAtCapture:true,droppedTotal:0}};
        const send=(body,headers={})=>fetch(url,{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(body)});
        assert.equal((await send(payload,{origin:'http://127.0.0.1:'+port})).status,403);
        assert.equal((await send(payload,{'sec-fetch-site':'same-origin'})).status,403);
        assert.equal((await send(payload,{'content-type':'text/plain'})).status,415);
        assert.equal((await send({})).status,400);
        assert.equal((await send({bad:'x'.repeat(3000)})).status,413);
        const response=await send(payload);assert.equal(response.status,200);assert.equal((await response.json()).accepted,true);
        db=new DatabaseSync(databasePath);
        assert.equal(db.prepare('SELECT COUNT(*) n FROM telemetry_archive').get().n,1);
        assert.equal((await (await send(payload)).json()).duplicate,true);
        assert.equal((await send({...payload,reading:{...payload.reading,state:'AVAILABLE'}})).status,409);
        db.exec("CREATE TRIGGER block_archive BEFORE INSERT ON telemetry_archive BEGIN SELECT RAISE(ABORT,'storage error'); END;");
        assert.equal((await send({...payload,reading:{...payload.reading,seq:2}})).status,503);
        assert.equal(db.prepare('SELECT COUNT(*) n FROM telemetry_archive').get().n,1);
        assert.equal(db.prepare('SELECT COUNT(*) n FROM health_incidents').get().n,0);
        assert.equal(db.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE name='seat_history'").get().n,0);
        assert.equal(alertCalls,0);assert.equal(incidentCalls,0);
    }finally{
        db?.close();await new Promise(resolve=>server.close(resolve));fs.rmSync(dir,{recursive:true,force:true});
    }
});
