// SeatSense Student 3: isolated tests of the Function bodies in the exported flow.
// Run from repo root: node application/tests/test_application.cjs
// Optional argument: path to the trusted SeatSense flow JSON.
// This does not start Node-RED, MQTT, a dashboard, or SMTP.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const flowPath = process.argv[2] || path.join(__dirname, '../automation/SeatSense_Student3_Team_Flows.json');
const nodes = JSON.parse(fs.readFileSync(flowPath, 'utf8'));
const byName = new Map(nodes.map(n => [n.name, n]));
const state = new Map();
let passed = 0;
function run(name, msg) {
  const node = byName.get(name);
  assert.ok(node && node.type === 'function', 'Missing Function: ' + name);
  if (!state.has(name)) state.set(name, new Map());
  const store = state.get(name);
  return new Function('msg', 'node', 'context', node.func)(msg, {
    warn() {}, error(message) { throw new Error(message); }
  }, { get: k => store.get(k), set: (k, v) => store.set(k, v) });
}
function test(label, fn) {
  fn();
  console.log('PASS: ' + label);
  passed++;
}
function snapshot(name) {
  const inject = byName.get(name);
  assert.equal(inject.type, 'inject');
  let msg = { payload: JSON.parse(inject.payload), _msgid: name };
  for (const step of ['Calculate Seat Occupancy','Smart Notifications','Zone Recommendation','Zone Full Detection']) {
    msg = run(step, msg);
  }
  return msg.payload;
}
function counts(p) { return [p.available,p.occupied,p.unknown,p.occupancy]; }
const baseline = snapshot('Test 8 Seats');
test('Baseline: 8 seats, 50% occupancy, tied recommendation', () => {
  assert.deepEqual(counts(baseline),[4,4,0,50]);
  assert.equal(baseline.recommendation,'Zone A / Zone B');
});
const released = snapshot('Test Seat 2 Released');
test('S2 released: 37.5%, Zone A and release notification', () => {
  assert.deepEqual(counts(released),[5,3,0,37.5]);
  assert.deepEqual(released.notifications,[{zone:'A',seats:['S2']}]);
  assert.equal(released.recommendation,'Zone A');
});
const sub = {...JSON.parse(byName.get('Test Student Subscription').payload), verified:1, timezone:'UTC'};
const event = {...released, notificationAt:Date.parse('2026-12-19T12:00:00Z')};
function match(s, snap=event) {
  return run('Subscription Matching Engine',{payload:[s],seatSnapshot:snap});
}
test('Adjacent group: exact S1, S2, S3', () => {
  const result = match(sub);
  assert.equal(result[0][0].to,sub.email);
  assert.match(result[0][0].payload,/Available Seats: S1, S2, S3/);
});
test('Specific seat: S2', () => {
  assert.match(match({...sub,request_mode:'specific',preferred_seat:'S2'})[0][0].payload,/Available Seats: S2/);
});
test('Any seat: newly available S2', () => {
  assert.match(match({...sub,request_mode:'any',preferred_zone:'All'})[0][0].payload,/Available Seats: S2/);
});
test('Disabled and unverified subscriptions are ignored', () => {
  assert.equal(match({...sub,enabled:0}),null);
  assert.equal(match({...sub,verified:0}),null);
});
test('Outside allowed schedule: no notification', () => {
  assert.equal(match({...sub,start_time:'13:00',end_time:'15:00'}),null);
});
test('Overnight notification window', () => {
  const overnight = {...event,notificationAt:Date.parse('2026-12-19T23:00:00Z')};
  assert.ok(match({...sub,start_time:'22:00',end_time:'06:00'},overnight));
});
const repeated = snapshot('Test Seat 2 Released');
test('Unchanged snapshot does not repeat release or match', () => {
  assert.deepEqual(repeated.notifications,[]);
  assert.equal(match(sub,{...repeated,notificationAt:event.notificationAt}),null);
});
const full = snapshot('Test Zone A Full');
test('Zone A full: 75%, recommends Zone B and warns once', () => {
  assert.deepEqual(counts(full),[2,6,0,75]);
  assert.equal(full.recommendation,'Zone B');
  assert.deepEqual(full.zoneAlerts,['Zone A is now full!']);
  assert.deepEqual(snapshot('Test Zone A Full').zoneAlerts,[]);
});
const unknown = snapshot('Test Unknown Seat');
test('UNKNOWN seat is not counted as available or occupied', () => {
  assert.deepEqual(counts(unknown),[2,5,1,62.5]);
  assert.equal(unknown.zones.find(z=>z.name==='Zone A').status,'UNKNOWN');
  assert.equal(match({...sub,request_mode:'specific',preferred_seat:'S4'},unknown),null);
});
test('Demo SMTP node is disabled and disconnected', () => {
  const mail = nodes.find(n=>n.type==='e-mail');
  assert.equal(mail.d,true);
  for(const n of nodes) for(const wire of n.wires || []) assert.ok(!wire.includes(mail.id));
});
console.log('\n'+passed+' application tests passed.');
