'use strict';
(() => {
    const root = document.getElementById('system-health');
    if (!root) return;
    const $ = id => document.getElementById(id);
    const el = (tag, cls, text) => {
        const node = document.createElement(tag);
        if (cls) node.className = cls;
        if (text != null) node.textContent = text;
        return node;
    };
    const fmt = ms => ms == null ? '—' : new Date(ms).toLocaleString('en-GB', {
        timeZone:'Asia/Hebron',day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'
    });
    const span = ms => {
        const s = Math.max(0,Math.floor(ms/1000)), h = Math.floor(s/3600), m = Math.floor((s%3600)/60);
        return (h ? h+'h ' : '') + (h || m ? m+'m ' : '') + s%60+'s';
    };
    const labels = {
        SENSOR:'Suspected sensor fault', DEVICE:'Device offline',
        BROKER:'MQTT communication failure', MONITORING:'Health feed interruption'
    };
    const advice = {
        SENSOR:'Inspect the ultrasonic sensor, wiring and seat telemetry.',
        DEVICE:'Check power, Wi-Fi and MQTT connectivity.',
        BROKER:'Check the broker and middleware connection.',
        MONITORING:'Check Node-RED and the health snapshot bridge.'
    };
    const modes = {
        LIVE:'Live health monitoring', WAITING:'Waiting for first health snapshot',
        UNAVAILABLE:'Health feed unavailable — last observations may be stale',
        BROKER_DOWN:'MQTT broker disconnected', BROKER_UNKNOWN:'Broker connection not confirmed'
    };
    function pill(text, type) { return el('span','health-pill '+type,text); }
    function metric(label,value,detail,type) {
        const item=el('article','metric '+(type || ''));
        item.append(el('span','',label),el('strong','',value),el('small','',detail));
        return item;
    }
    function renderIncident(i) {
        const box=el('article','health-incident');
        const top=el('div','health-item-head');
        top.append(el('strong','',labels[i.kind] || i.kind),
            pill(i.state,i.state === 'ACTIVE' ? 'warning' : 'neutral'));
        box.append(top,el('h3','',i.target + (i.kind === 'SENSOR' ? ' · '+i.device_id : '')),
            el('p','muted','Incident #'+i.id+(i.zone ? ' · Zone '+i.zone : '')+' · First observed '+fmt(i.started_at)),
            el('p','',i.state === 'UNVERIFIED' ? 'Current status cannot be confirmed; not counted as recovered.' : advice[i.kind]),
            el('p','health-detail','Elapsed since first observation: '+span(i.durationMs)));
        if(i.kind === 'SENSOR') box.append(el('p','health-detail','Alert email: '+(i.open_mail || '—')));
        return box;
    }
    function render(data) {
        const online=data.devices.filter(d=>d.status==='ONLINE').length;
        const offline=data.devices.filter(d=>d.status==='OFFLINE').length;
        const confirmedFaults=data.active.filter(i=>i.kind==='SENSOR'&&i.state==='ACTIVE').length;
        const badge=$('health-mode');
        badge.textContent=modes[data.mode] || 'Unavailable';
        badge.className='health-pill '+(data.mode==='LIVE'?'ok':data.mode==='BROKER_DOWN'?'bad':'warning');
        $('health-last').textContent=data.lastSnapshotAt==null?'No health observations yet.':'Last observation: '+fmt(data.lastSnapshotAt)+' (Palestine time)';
        $('health-metrics').replaceChildren(metric('Online devices',data.mode==='LIVE'?online+'/4':'N/A','Confirmed connection','free'),
            metric('Offline devices',data.mode==='LIVE'?String(offline):'N/A','Confirmed offline','busy'),
            metric('Sensor faults',data.mode==='LIVE'?String(confirmedFaults):'N/A','Sustained UNKNOWN readings'),
            metric('Open incidents',String(data.active.length),'Includes unverified incidents'));
        $('health-devices').replaceChildren();
        for(const d of data.devices) {
            const box=el('article','health-device'), head=el('div','health-item-head');
            head.append(el('strong','',d.deviceId),pill(d.status,d.status==='ONLINE'?'ok':d.status==='OFFLINE'?'bad':'neutral'));
            const seats=el('div','health-seats');
            for(const s of d.seats) seats.append(pill(s.seatId+' · '+s.status,s.status==='AVAILABLE'?'ok':s.status==='OCCUPIED'?'bad':'neutral'));
            box.append(head,seats,el('p','health-detail','Observed uptime: '+(d.uptimePct==null?'N/A':d.uptimePct.toFixed(1)+'%')),
                el('p','health-detail','Online '+span(d.onlineMs)+' · Offline '+span(d.offlineMs)));
            $('health-devices').append(box);
        }
        $('health-active').replaceChildren(...(data.active.length?data.active.map(renderIncident):[
            el('p','muted',data.mode==='LIVE'?'No open incidents.':'No recorded open incidents; live health cannot be confirmed.')
        ]));
        const body=$('health-history');
        body.replaceChildren();
        for(const i of data.recent) {
            const tr=el('tr');
            for(const v of [labels[i.kind]||i.kind,i.target,fmt(i.started_at),fmt(i.resolved_at),span(i.durationMs),
                i.kind==='SENSOR'?(i.recovery_mail||'—'):'Existing alerts / log only']) tr.append(el('td','',v));
            body.append(tr);
        }
        if(!data.recent.length) {
            const tr=el('tr'),td=el('td','','No resolved incidents recorded.');td.colSpan=6;tr.append(td);body.append(tr);
        }
    }
    let running=false;
    async function refresh() {
        if(running)return;
        running=true;
        try{
            const r=await fetch('/api/health',{cache:'no-store',signal:AbortSignal.timeout(4000)});
            if(!r.ok)throw Error('Unavailable');
            render(await r.json());
        }catch{
            const badge=$('health-mode');badge.textContent='Health service unavailable';badge.className='health-pill bad';
            $('health-last').textContent='Cannot refresh. Displayed incident history, if any, may be stale.';
            $('health-metrics').replaceChildren();
            $('health-devices').replaceChildren();
            $('health-active').replaceChildren(el('p','muted','Cannot confirm active incidents.'));
        }finally{running=false;}
    }
    refresh();
    setInterval(refresh,3000);
})();
