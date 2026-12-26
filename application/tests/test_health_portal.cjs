'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {DatabaseSync}=require('node:sqlite');
const {createPortal}=require('../auth/portal.cjs');
const {DEVICES,SEATS,readHealth}=require('../auth/incident-manager.cjs');

test('Local health POST validates source and data; creates sensor incident in shared SQLite',async()=>{
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'seatsense-health-test-'));
    const databasePath=path.join(dir,'test.db'),port=21000+process.pid%1000;
    let t=Date.now();
    const server=createPortal({databasePath,port,now:()=>t,sendCode:async()=>{},sendAlert:async()=>{},
        sendDeviceAlert:async()=>{},sendIncidentAlert:async()=>{},
        snapshot:async()=>({seats:SEATS.map(seatId=>({seatId,status:'AVAILABLE'})),total:8,available:8,occupied:0,unknown:0})});
    let db;
    try{
        await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});
        const url='http://127.0.0.1:'+port+'/internal/health-snapshot';
        const payload=()=>({version:1,snapshotAt:t,brokerConnected:true,
            seats:SEATS.map(seatId=>({seatId,status:seatId==='S1'?'UNKNOWN':'AVAILABLE'})),
            devices:DEVICES.map(deviceId=>({deviceId,status:'ONLINE'}))});
        const send=(data,headers={})=>fetch(url,{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(data)});
        assert.equal((await send(payload(),{origin:'http://example.invalid'})).status,403);
        assert.equal((await send(payload(),{'content-type':'text/plain'})).status,415);
        assert.equal((await send({})).status,400);
        for(let i=0;i<7;i++){
            const response=await send(payload());assert.equal(response.status,200);assert.equal((await response.json()).accepted,true);
            if(i<6)t+=5000;
        }
        db=new DatabaseSync(databasePath,{readOnly:true});
        const read=readHealth(db,{now:()=>t});
        assert.equal(read.active.length,1);
        assert.equal(read.active[0].kind,'SENSOR');assert.equal(read.active[0].target,'S1');
    }finally{
        db?.close();
        await new Promise(resolve=>server.close(resolve));
        fs.rmSync(dir,{recursive:true,force:true});
    }
});
