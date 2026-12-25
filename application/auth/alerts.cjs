'use strict';
const ZONES={A:['S1','S2','S3','S4'],B:['S5','S6','S7','S8']};
const TIMEZONE='Asia/Hebron';
const DEFAULT={requestMode:'any',preferredSeat:'S1',preferredZone:'All',groupSize:2,adjacent:true,startTime:'08:00',endTime:'18:00',enabled:false,inApp:false};
const formatter=new Intl.DateTimeFormat('en-GB',{timeZone:TIMEZONE,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function withinSchedule(p,at){
 const time=formatter.format(new Date(at));
 return p.startTime===p.endTime || (p.startTime<p.endTime ? time>=p.startTime&&time<p.endTime : time>=p.startTime||time<p.endTime);
}
function normalize(form){
 const p={requestMode:form.get('requestMode'),preferredSeat:form.get('preferredSeat'),preferredZone:form.get('preferredZone'),groupSize:Number(form.get('groupSize')),adjacent:form.get('adjacent')==='1',startTime:form.get('startTime'),endTime:form.get('endTime'),enabled:form.get('enabled')==='1',inApp:form.get('inApp')==='1'};
 const time=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
 if(!['any','specific','group'].includes(p.requestMode)||!/^S[1-8]$/.test(p.preferredSeat||'')||!['All','A','B'].includes(p.preferredZone)||![2,3,4].includes(p.groupSize)||!time.test(p.startTime||'')||!time.test(p.endTime||'')||!['0','1'].includes(form.get('enabled'))||!['0','1'].includes(form.get('adjacent'))||!['0','1'].includes(form.get('inApp')))throw Error('Invalid preferences. Check the seat, zone and notification hours.');
 return p;
}
function matches(p,seats){
 const available=new Set(seats.filter(s=>s.status==='AVAILABLE').map(s=>s.seatId));
 if(p.requestMode==='specific')return available.has(p.preferredSeat)?[[p.preferredSeat]]:[];
 const result=[];
 for(const zone of p.preferredZone==='All'?['A','B']:[p.preferredZone]){
  const ids=ZONES[zone];
  if(p.requestMode==='any'){for(const id of ids)if(available.has(id))result.push([id]);}
  else if(p.adjacent){for(let i=0;i<=ids.length-p.groupSize;i++){const g=ids.slice(i,i+p.groupSize);if(g.every(id=>available.has(id)))result.push(g);}}
  else{
   const free=ids.filter(id=>available.has(id));
   function choose(i,group){if(group.length===p.groupSize){result.push(group);return;}for(let j=i;j<free.length;j++)choose(j+1,[...group,free[j]]);}
   choose(0,[]);
  }
 }
 return result;
}
function validSnapshot(data){
 if(!Array.isArray(data?.seats)||data.seats.length!==8)return false;
 const ids=new Set();
 for(const s of data.seats){if(!s||!/^S[1-8]$/.test(s.seatId)||ids.has(s.seatId)||!['AVAILABLE','OCCUPIED','UNKNOWN'].includes(s.status))return false;ids.add(s.seatId);}
 return true;
}
function createAlerts({db,snapshot,sendAlert,now=Date.now,intervalMs=5000,cooldownMs=60000}){
 db.exec(`CREATE TABLE IF NOT EXISTS auth_alert_preferences (
  email TEXT PRIMARY KEY, preferences TEXT NOT NULL, matching INTEGER NOT NULL DEFAULT 0,
  last_sent_at INTEGER, last_attempt_at INTEGER, updated_at INTEGER NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1
 )`);
 const get=db.prepare('SELECT * FROM auth_alert_preferences WHERE email=?');
 const all=db.prepare('SELECT p.* FROM auth_alert_preferences p INNER JOIN auth_users u ON p.email=u.email');
 const upsert=db.prepare(`INSERT INTO auth_alert_preferences(email,preferences,matching,updated_at)
  VALUES(?,?,0,?) ON CONFLICT(email) DO UPDATE SET preferences=excluded.preferences,matching=0,updated_at=excluded.updated_at,revision=auth_alert_preferences.revision+1`);
 const rearm=db.prepare('UPDATE auth_alert_preferences SET matching=0 WHERE email=? AND revision=?');
 const attempt=db.prepare('UPDATE auth_alert_preferences SET last_attempt_at=? WHERE email=? AND revision=?');
 const sent=db.prepare('UPDATE auth_alert_preferences SET matching=1,last_sent_at=? WHERE email=? AND revision=?');
 function read(email){const row=get.get(email);return {email,preferences:row?JSON.parse(row.preferences):{...DEFAULT},timezone:TIMEZONE,lastSentAt:row?.last_sent_at??null};}
 function save(email,form){
  const p=normalize(form),row=get.get(email),encoded=JSON.stringify(p);
  // Saving the same selection does not reset the anti-duplicate gate.
  if(!row||row.preferences!==encoded)upsert.run(email,encoded,now());
  return read(email);
 }
 function disable(email){
  const row=get.get(email);
  if(row){const p=JSON.parse(row.preferences);if(p.enabled){p.enabled=false;upsert.run(email,JSON.stringify(p),now());}}
  return read(email);
 }
 let busy=false,stopped=false,timer=null;
 async function tick(){
  if(stopped||busy||typeof sendAlert!=='function')return;
  busy=true;
  try{
   const rows=all.all();
   if(!rows.some(r=>JSON.parse(r.preferences).enabled))return;
   let data;try{data=await snapshot();}catch{return;}
   if(stopped||!validSnapshot(data))return;
   const fetchedAt=now();
   for(const row of rows){
    if(stopped||now()-fetchedAt>15000)return;
    const current=get.get(row.email);
    if(!current||current.revision!==row.revision)continue;
    const p=JSON.parse(current.preferences);
    if(!p.enabled)continue;
    const groups=matches(p,data.seats);
    // An unknown reading never counts as available. Rearm only on no match or outside schedule.
    if(!groups.length||!withinSchedule(p,now())){if(current.matching)rearm.run(row.email,row.revision);continue;}
    if(current.matching)continue;
    if(current.last_attempt_at!==null&&now()-current.last_attempt_at<cooldownMs)continue;
    // Store attempt before touching SMTP to avoid rapid retries even after a restart.
    attempt.run(now(),row.email,row.revision);
    try{
     await sendAlert(row.email,groups);
     if(!stopped)sent.run(now(),row.email,row.revision);
    }catch{console.error('SeatSense availability email failed; will retry after cooldown if still eligible.');}
   }
  }finally{busy=false;}
 }
 function start(){if(!timer&&typeof sendAlert==='function'){timer=setInterval(()=>tick().catch(()=>console.error('SeatSense alert monitoring failed.')),intervalMs);timer.unref();}}
 function stop(){stopped=true;if(timer)clearInterval(timer);}
 return {read,save,disable,tick,start,stop};
}
module.exports={createAlerts,normalize,matches,withinSchedule,validSnapshot};
