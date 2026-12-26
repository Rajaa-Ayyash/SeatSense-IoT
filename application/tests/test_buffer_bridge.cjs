'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {addBufferBridge}=require('../../integration/add-buffer-bridge.cjs');
const root=path.resolve(__dirname,'../..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8').replace(/^\uFEFF/,''));
const flows=read('integration/complete-flows.json');
const find=name=>flows.find(n=>n.name===name);
const prepare=new Function('msg',find('Prepare Archive Observation').func);
const ack=new Function('msg',find('ACK Only Stored Observations').func);
const device='ESP32-01',boot='aabbccddeeff0011';
const topic='seatsense/nnu/demo-7f39a/v1/devices/'+device+'/buffered';
const message=()=>({topic,payload:JSON.stringify({deviceId:device,bootId:boot,seq:1})});

test('Independent archive path cannot reach live, health or notification nodes',()=>{
    const names=['Buffered Telemetry Input','Prepare Archive Observation','Persist Buffered Observation',
        'ACK Only Stored Observations','Buffered Storage ACK'];
    const nodes=names.map(find);
    for(let i=0;i<nodes.length-1;i++)assert.deepEqual(nodes[i].wires,[[nodes[i+1].id]]);
    assert.deepEqual(nodes[4].wires,[]);
    const original=read('middleware/node-red/seatsense-middleware.json');
    const before=JSON.stringify(original);
    const copy=JSON.parse(before);addBufferBridge(copy);
    assert.equal(JSON.stringify(copy.slice(0,original.length)),before);
    assert.equal(new Set(flows.map(n=>n.id)).size,flows.length);
    const config=fs.readFileSync(path.join(root,'middleware/mqtt/mosquitto.conf'),'utf8');
    assert.match(config,/\/devices\/\+\/buffered in 0/);
    assert.match(config,/\/devices\/\+\/buffer-ack out 1/);
});
test('Drops retained, invalid JSON, wrong topic and mismatched identity',()=>{
    for(const m of [{...message(),retain:true},{...message(),topic:topic.replace('buffered','status')},
        {...message(),payload:'{'},{...message(),payload:JSON.stringify({deviceId:'ESP32-02',bootId:boot,seq:1})}])
        assert.equal(prepare(m),null);
    const good=prepare(message());assert.equal(good.payload.topicDeviceId,device);
    assert.equal(good.bufferExpectedAck,boot+':1');
});
test('Only matching successful storage response publishes unretained ACK',()=>{
    const m=prepare(message());
    const result={accepted:true,deviceId:device,ack:boot+':1'};
    for(const change of [{statusCode:503},{payload:{accepted:false}}, {payload:{...result,ack:boot+':2'}},
        {payload:{...result,deviceId:'ESP32-02'}}]){
        assert.equal(ack({...m,statusCode:200,payload:result,...change}),null);
    }
    assert.deepEqual(ack({...m,statusCode:200,payload:result}),{
        topic:topic.replace('buffered','buffer-ack'),payload:boot+':1',qos:1,retain:false});
});
