'use strict';
const assert = require('node:assert/strict');

// Separate MQTT topics. No wire connects this path to occupancy, health,
// subscriptions or the existing centralized state manager.
function addBufferBridge(flows) {
    const input=flows.find(n=>n.type==='mqtt in' && n.name==='MQTT Seat Input');
    assert.ok(input && input.topic.endsWith('/seats/+/status'));
    const base=input.topic.slice(0,-'/seats/+/status'.length);
    const ids=Array.from({length:5},(_,i)=>'bafe98c014d2310'+(i+1));
    assert.ok(ids.every(id=>!flows.some(n=>n.id===id)));
    const [inId,validateId,httpId,ackId,outId]=ids;
    const z=input.z;
    const prepare= `
const base=${JSON.stringify(base)};
if (msg.retain === true || typeof msg.topic !== 'string' ||
    !msg.topic.startsWith(base+'/devices/')) return null;
const parts=msg.topic.slice((base+'/devices/').length).split('/');
if (parts.length!==2 || !/^ESP32-0[1-4]$/.test(parts[0]) || parts[1]!=='buffered') return null;
if (typeof msg.payload!=='string' || msg.payload.length>1024) return null;
let reading;
try { reading=JSON.parse(msg.payload); } catch { return null; }
if (!reading || reading.deviceId!==parts[0] || typeof reading.bootId!=='string' ||
    !/^[a-f0-9]{16}$/.test(reading.bootId) || !Number.isInteger(reading.seq) ||
    reading.seq<1 || reading.seq>0xffffffff) return null;
msg.bufferDeviceId=parts[0];
msg.bufferExpectedAck=reading.bootId+':'+reading.seq;
msg.headers={'content-type':'application/json'};
msg.requestTimeout=2500;
msg.payload={topicDeviceId:parts[0],reading};
return msg;
`;
    const ack=`
const result=msg.payload;
if (msg.statusCode!==200 || !result || result.accepted!==true ||
    !/^ESP32-0[1-4]$/.test(msg.bufferDeviceId||'') ||
    result.deviceId!==msg.bufferDeviceId || result.ack!==msg.bufferExpectedAck ||
    !/^[a-f0-9]{16}:[1-9][0-9]{0,9}$/.test(result.ack||'')) return null;
return {topic:${JSON.stringify(base)}+'/devices/'+result.deviceId+'/buffer-ack',
    payload:result.ack,qos:1,retain:false};
`;
    const fn=(id,name,func,x,wire)=>({id,type:'function',z,name,func,outputs:1,timeout:0,noerr:0,
        initialize:'',finalize:'',libs:[],x,y:790,wires:[[wire]]});
    flows.push(
        {id:inId,type:'mqtt in',z,name:'Buffered Telemetry Input',topic:base+'/devices/+/buffered',
            qos:'0',datatype:'utf8',broker:input.broker,nl:false,rap:true,rh:0,inputs:0,x:130,y:790,wires:[[validateId]]},
        fn(validateId,'Prepare Archive Observation',prepare,410,httpId),
        {id:httpId,type:'http request',z,name:'Persist Buffered Observation',method:'POST',ret:'obj',
            paytoqs:'ignore',url:'http://127.0.0.1:1882/internal/buffered-reading',tls:'',persist:false,
            proxy:'',insecureHTTPParser:false,authType:'',senderr:false,x:710,y:790,wires:[[ackId]]},
        fn(ackId,'ACK Only Stored Observations',ack,990,outId),
        {id:outId,type:'mqtt out',z,name:'Buffered Storage ACK',topic:'',qos:'1',retain:'false',
            broker:input.broker,x:1220,y:790,wires:[]}
    );
}

module.exports={addBufferBridge};
