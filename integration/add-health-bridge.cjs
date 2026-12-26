'use strict';
const assert = require('node:assert/strict');

function addHealthBridge(flows, manager) {
    assert.equal(manager.outputs,1,'Expected the original state manager output');
    assert.equal(manager.wires.length,1);
    const id='bafe98c014d23005';
    assert.ok(!flows.some(n=>n.id===id),'Health bridge ID collision');
    const anchor='const periodicSnapshot =';
    assert.equal(manager.func.split(anchor).length,2,'Central State Manager changed; inspect before adding health bridge');
    // This is inserted ONLY in the generated integrated flow. The standalone
    // middleware and original first output retain the existing behaviour.
    const healthCode=`
const healthLastSent = context.get("healthLastSent") ?? -Infinity;
if (now - healthLastSent >= 5000 || changes.length || deviceChanges.length || forceSnapshot) {
    const healthAt = Math.max(now, (context.get("healthLastStamp") ?? -1) + 1);
    context.set("healthLastSent", now);
    context.set("healthLastStamp", healthAt);
    node.send([null, {
        headers: {"content-type": "application/json"},
        payload: {
            version: 1,
            snapshotAt: healthAt,
            brokerConnected: brokerConnected === true ? true : brokerConnected === false ? false : null,
            seats: snapshot.map(s => ({seatId:s.seatId,status:s.status})),
            devices: Object.values(devices).map(d => ({deviceId:d.deviceId,status:d.status}))
        }
    }]);
}
`;
    manager.func=manager.func.replace(anchor,healthCode+'\n'+anchor);
    manager.outputs=2;
    manager.wires.push([id]);
    flows.push({
        id,type:'http request',z:manager.z,name:'Send Independent Health Snapshot',
        method:'POST',ret:'obj',paytoqs:'ignore',
        url:'http://127.0.0.1:1882/internal/health-snapshot',
        tls:'',persist:false,proxy:'',insecureHTTPParser:false,authType:'',
        senderr:false,x:manager.x+450,y:manager.y+300,wires:[[]]
    });
    // Reuse the existing state-manager tick when it is frequent enough.
    // If not, add a regular tick to the generated flow; the manager's existing
    // timeouts and snapshot gating remain the only decision logic.
    const tick = flows.some(n => n.type === 'inject' && n.topic === 'system/tick' &&
        Number(n.repeat) > 0 && Number(n.repeat) <= 5 &&
        n.wires?.some(w => w.includes(manager.id)));
    if (!tick) {
        const tickId='bafe98c014d23006';
        assert.ok(!flows.some(n=>n.id===tickId),'Health tick ID collision');
        flows.push({
            id:tickId,type:'inject',z:manager.z,name:'Health observation tick (5s)',
            props:[{p:'payload'},{p:'topic',vt:'str'}],
            repeat:'5',crontab:'',once:false,onceDelay:0.1,
            topic:'system/tick',payload:'',payloadType:'date',
            x:Math.max(80,manager.x-200),y:manager.y+300,wires:[[manager.id]]
        });
    }
}
module.exports={addHealthBridge};
