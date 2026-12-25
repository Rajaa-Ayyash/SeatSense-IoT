'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const num = v => v == null ? 'N/A' : Number(v).toLocaleString('en-US');
  const pct = v => v == null ? 'N/A' : Number(v).toFixed(1) + '%';
  const date = v => v == null ? '—' : new Date(v).toLocaleString([], { month:'short', day:'numeric', hour:'2-digit', minute:'2-digit', second:'2-digit', hour12:false });
  const time = v => v == null ? '—' : new Date(v).toLocaleTimeString([], { hour:'2-digit', minute:'2-digit', second:'2-digit', hour12:false });
  const duration = v => { if (v == null) return '—'; const s=Math.max(0,Math.round(Number(v)||0)), h=Math.floor(s/3600), m=Math.floor(s%3600/60); return (h?h+'h ':'')+(h||m?m+'m ':'')+(s%60)+'s'; };
  const el = (tag, cls, value) => { const n=document.createElement(tag); if(cls)n.className=cls; if(value!=null)n.textContent=value; return n; };
  function metric(label, value, detail, cls='') { const a=el('article','metric '+cls); a.append(el('span','',label),el('strong','',value),el('small','',detail)); return a; }
  function render(data) {
    const {summary:s,trend,duration:dur,accounts}=data;
    $('updated').textContent='Updated '+time(data.updatedAt);
    const latest=trend.length?trend[trend.length-1]:null;
    $('latest-time').textContent=latest?date(latest.event_time):'No snapshots recorded';
    const live=$('live-metrics'); live.replaceChildren(
      metric('Total seats','8','Across 2 zones'), metric('Available',latest?num(latest.available):'—','Confirmed free','free'),
      metric('Occupied',latest?num(latest.occupied):'—','Confirmed in use','busy'), metric('Occupancy',latest?pct(latest.occupancy):'N/A',latest&&latest.unknown?latest.unknown+' unknown seats':'Latest recorded snapshot')
    );
    $('warning').replaceChildren();
    if(latest&&latest.unknown>0){const w=el('div','warning',latest.unknown+' seat(s) have unknown status. Partial occupancy is a confirmed minimum, not an estimate of the missing seats.');$('warning').append(w);}
    $('trend').replaceChildren();
    trend.forEach((item,i)=>{
      const b=el('button','bar-button'); b.type='button'; b.title=date(item.event_time)+' · '+pct(item.occupancy);
      const track=el('span','bar-track'); const bar=el('span','bar '+(item.unknown>0?'partial':'complete'));
      bar.style.height=(item.occupancy==null?3:Math.max(2,Math.min(100,item.occupancy)))+'%'; track.append(bar); b.append(track,el('small','bar-label',(i===0||i===trend.length-1||i%5===0)?time(item.event_time):''));
      b.addEventListener('click',()=>{$('selected').textContent=pct(item.occupancy)+' · '+date(item.event_time)+' · '+num(item.available)+' available · '+num(item.occupied)+' occupied · '+num(item.unknown)+' unknown';});
      $('trend').append(b);
    });
    $('selected').textContent=latest?pct(latest.occupancy)+' · '+date(latest.event_time)+' · '+num(latest.available)+' available · '+num(latest.occupied)+' occupied · '+num(latest.unknown)+' unknown':'No historical readings yet.';
    $('zones').replaceChildren();
    if(latest){['A','B'].forEach(z=>{
      const key=z.toLowerCase(),occupied=Number(latest['zone_'+key+'_occupied'])||0,unknown=Number(latest['zone_'+key+'_unknown'])||0,available=Math.max(0,4-occupied-unknown);
      const box=el('div','zone'); const head=el('div','zone-head'); head.append(el('strong','','Zone '+z),el('span','',occupied+' / 4 occupied'));
      const bar=el('div','zone-bar'); const free=el('i','seg-free'),busy=el('i','seg-busy'),unk=el('i','seg-unknown'); free.style.width=available*25+'%';busy.style.width=occupied*25+'%';unk.style.width=unknown*25+'%';bar.append(free,busy,unk);
      const foot=el('div','zone-foot');foot.append(el('span','free',available+' available'),el('span','busy',occupied+' occupied'),el('span','',unknown+' unknown'));box.append(head,bar,foot);$('zones').append(box);
    });}else $('zones').append(el('p','muted','Waiting for a recorded snapshot.'));
    $('snapshot-count').textContent=num(s.complete_snapshots)+' / '+num(s.total_snapshots)+' complete snapshots';
    $('history-metrics').replaceChildren(metric('Average occupancy',pct(s.average_occupancy),'Complete snapshots only'),metric('Peak occupancy',pct(s.highest_occupancy),'Highest recorded rate','busy'),metric('Lowest occupancy',pct(s.lowest_occupancy),'Lowest recorded rate','free'),metric('Peak sampled hour',s.peak_hour==null?'N/A':String(s.peak_hour).padStart(2,'0')+':00',pct(s.peak_hour_occupancy)+' average · server local time'));
    $('data-note').textContent=num(s.total_records)+' seat records · '+num(s.total_snapshots)+' snapshots · Each complete snapshot has equal weight; this is not a time-weighted average.';
    $('duration').replaceChildren();
    if(dur.length){dur.forEach(row=>{const tr=el('tr');[row.seat_id,row.zone,duration((Number(row.occupied_seconds)||0)+(Number(row.available_seconds)||0)),duration(row.occupied_seconds),duration(row.available_seconds)].forEach(v=>tr.append(el('td','',v)));$('duration').append(tr);});}
    else {const tr=el('tr');const td=el('td','','No seat usage intervals yet.');td.colSpan=5;tr.append(td);$('duration').append(tr);}
    $('accounts').replaceChildren(metric('Registered accounts',accounts?num(accounts.registered):'N/A','Verified university accounts'),metric('Enabled email alerts',accounts?num(accounts.enabled):'N/A','Opted in; schedule still applies','free'),metric('Accounts notified',accounts?num(accounts.notified):'N/A','At least one successful SMTP send'));
  }
  fetch('/api/analytics',{credentials:'same-origin',cache:'no-store'}).then(async r=>{if(r.status===401){location.href='/';return null;}if(!r.ok)throw Error('Could not load dashboard data');return r.json();}).then(data=>{if(data)render(data);}).catch(()=>{$('updated').textContent='Unable to load analytics';$('warning').append(el('div','warning','Check that the SeatSense database exists and contains historical records.'));});
})();
