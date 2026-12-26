'use strict';
(() => {
    if(!document.getElementById('telemetry-archive'))return;
    const $=id=>document.getElementById(id);
    const el=(tag,cls,text)=>{
        const n=document.createElement(tag);
        if(cls)n.className=cls;
        if(text!=null)n.textContent=text;
        return n;
    };
    const fmt=ms=>ms==null?'—':new Date(ms).toLocaleString('en-GB',{
        timeZone:'Asia/Hebron',day:'2-digit',month:'short',
        hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'
    });
    const metric=(title,value,detail,kind)=>{
        const n=el('article','metric '+(kind||''));
        n.append(el('span','',title),el('strong','',String(value)),el('small','',detail));
        return n;
    };
    function render(data){
        const badge=$('archive-status');
        badge.textContent=data.stored?'Archive accessible':'Waiting for buffered firmware';
        badge.className='health-pill '+(data.stored?'ok':'neutral');
        $('archive-metrics').replaceChildren(
            metric('Stored observations',data.stored,'Unique records','free'),
            metric('Recovered / delayed',data.delayed,'Offline capture or queue age ≥15 s','free'),
            metric('Reported drops',data.reportedDrops,'Reported queue overflow','busy'),
            metric('Reporting devices',data.devices.filter(d=>d.stored>0).length+'/4','Since archive started')
        );
        $('archive-devices').replaceChildren(...data.devices.map(d=>{
            const item=el('article','health-device');
            item.append(el('strong','',d.deviceId),
                el('p','health-detail','Stored '+d.stored+' · Recovered/delayed '+d.delayed),
                el('p','health-detail','Reported drops '+d.reportedDrops+' · Last stored '+fmt(d.lastReceivedAt)));
            return item;
        }));
        const rows=data.recent.map(r=>{
            const tr=el('tr');
            for(const v of [r.deviceId,r.seatId,r.state,fmt(r.estimatedAt),fmt(r.receivedAt),
                (r.ageMs/1000).toFixed(1)+' s'])tr.append(el('td','',v));
            return tr;
        });
        if(!rows.length){
            const tr=el('tr'),td=el('td','','No recovered or delayed observations stored yet.');
            td.colSpan=6;tr.append(td);rows.push(tr);
        }
        $('archive-history').replaceChildren(...rows);
    }
    let busy=false;
    async function refresh(){
        if(busy)return;
        busy=true;
        try{
            const r=await fetch('/api/archive',{cache:'no-store',signal:AbortSignal.timeout(4000)});
            if(!r.ok)throw Error('Unavailable');
            render(await r.json());
        }catch{
            const badge=$('archive-status');
            badge.textContent='Archive unavailable — previous data may be stale';
            badge.className='health-pill warning';
        }finally{busy=false;}
    }
    refresh();setInterval(refresh,3000);
})();
