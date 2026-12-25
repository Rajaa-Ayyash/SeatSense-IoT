<template>
  <main class="ss-admin">
    <header class="ssa-hero">
      <div>
        <div class="ssa-brand"><span>S</span> SeatSense / Management</div>
        <h1>Campus space analytics</h1>
        <p>Track occupancy, compare study zones and understand seat usage.</p>
      </div>
      <div class="ssa-stamp" v-if="msg?.payload?.updatedAt"><i></i> Updated {{ formatTime(msg.payload.updatedAt) }}</div>
    </header>
    <div v-if="summary">
      <div class="ssa-title"><h2>Latest recorded occupancy</h2><span v-if="latest">{{ formatDate(latest.event_time) }}</span></div>
      <div class="ssa-metrics">
        <div class="ssa-metric"><span>Total seats</span><strong>8</strong><small>Across 2 zones</small></div>
        <div class="ssa-metric free"><span>Available</span><strong>{{ latest ? latest.available : '—' }}</strong><small>Confirmed free</small></div>
        <div class="ssa-metric busy"><span>Occupied</span><strong>{{ latest ? latest.occupied : '—' }}</strong><small>Confirmed in use</small></div>
        <div class="ssa-metric"><span>Occupancy</span><strong>{{ latest ? occupancyLabel(latest) : 'N/A' }}</strong><small>{{ latest ? latest.unknown + ' unknown seats' : 'No recorded data' }}</small></div>
      </div>
      <div class="ssa-warning" v-if="latest && latest.unknown > 0" role="status">{{ latest.unknown }} seat(s) have unknown status. Partial occupancy is a confirmed minimum, not an estimate of the missing seats.</div>

      <div class="ssa-layout">
        <section class="ssa-panel ssa-trend-panel">
          <div class="ssa-panelhead"><div><h2>Occupancy trend</h2><p>Last {{ trend.length }} recorded snapshots (up to 30)</p></div><div class="ssa-legend"><span><i class="complete"></i>Complete</span><span><i class="partial"></i>Minimum</span><span><i class="missing"></i>No data</span></div></div>
          <div v-if="trend.length">
            <div class="ssa-chart">
              <div class="ssa-axis"><span>100%</span><span>75%</span><span>50%</span><span>25%</span><span>0%</span></div>
              <div class="ssa-plot-scroll">
                <div class="ssa-plot" :style="{minWidth: Math.max(280,trend.length*24)+'px'}">
                  <button v-for="(item,i) in trend" :key="item.snapshot_id" type="button" class="ssa-chart-item" :class="{chosen: selectedSnapshot && selectedSnapshot.snapshot_id === item.snapshot_id}" :aria-label="formatDate(item.event_time) + ', ' + occupancyLabel(item)" @click="selectedId=item.snapshot_id" :title="formatDate(item.event_time) + ' · ' + occupancyLabel(item)">
                    <span class="ssa-chart-track"><span v-if="item.occupancy != null" :class="['ssa-bar',item.unknown>0?'partial':'complete']" :style="{height:Math.max(2,clamp(item.occupancy))+'%'}"></span><span v-else class="ssa-bar missing"></span></span>
                    <span class="ssa-tick">{{ i===0 || (i===trend.length-1 && i>1) || (i%5===0 && i>1 && i<trend.length-3) ? formatTime(item.event_time,true) : '' }}</span>
                  </button>
                </div>
              </div>
            </div>
            <div v-if="selectedSnapshot" class="ssa-selected"><div><strong>{{ occupancyLabel(selectedSnapshot) }}</strong><small>{{ formatDate(selectedSnapshot.event_time) }}</small></div><div class="ssa-selected-values"><span class="free">{{ selectedSnapshot.available }} available</span><span class="busy">{{ selectedSnapshot.occupied }} occupied</span><span>{{ selectedSnapshot.unknown }} unknown</span></div></div>
          </div>
          <div v-else class="ssa-empty">No historical readings yet.</div>
        </section>
        <section class="ssa-panel">
          <div class="ssa-panelhead"><div><h2>Zone comparison</h2><p>Latest recorded snapshot</p></div></div>
          <div v-if="latest">
            <div v-for="z in zones" :key="z.name" class="ssa-zone">
              <div class="ssa-zonehead"><strong>Zone {{ z.name }}</strong><span>{{ z.occupied }} / 4 occupied</span></div>
              <div class="ssa-zonebar" :aria-label="'Zone '+z.name+', '+z.available+' available, '+z.occupied+' occupied, '+z.unknown+' unknown'">
                <span class="seg-free" :style="{width:z.available*25+'%'}"></span><span class="seg-busy" :style="{width:z.occupied*25+'%'}"></span><span class="seg-unknown" :style="{width:z.unknown*25+'%'}"></span>
              </div>
              <div class="ssa-zonefoot"><span class="free">{{ z.available }} available</span><span class="busy">{{ z.occupied }} occupied</span><span>{{ z.unknown }} unknown</span></div>
            </div>
            <div class="ssa-note">Each zone contains four seats.</div>
          </div>
          <div v-else class="ssa-empty">Waiting for a recorded snapshot.</div>
        </section>
      </div>

      <div class="ssa-title"><h2>Historical performance</h2><span>{{ num(summary.complete_snapshots) }} / {{ num(summary.total_snapshots) }} complete snapshots</span></div>
      <div class="ssa-metrics history">
        <div class="ssa-metric"><span>Average occupancy</span><strong>{{ percent(summary.average_occupancy) }}</strong><small>Complete snapshots only</small></div>
        <div class="ssa-metric busy"><span>Peak occupancy</span><strong>{{ percent(summary.highest_occupancy) }}</strong><small>Highest recorded rate</small></div>
        <div class="ssa-metric free"><span>Lowest occupancy</span><strong>{{ percent(summary.lowest_occupancy) }}</strong><small>Lowest recorded rate</small></div>
        <div class="ssa-metric"><span>Peak sampled hour</span><strong>{{ summary.peak_hour != null ? summary.peak_hour + ':00' : 'N/A' }}</strong><small>{{ percent(summary.peak_hour_occupancy) }} average · server local time</small></div>
      </div>
      <div class="ssa-data-note"><span><strong>{{ num(summary.total_records) }}</strong> seat records</span><span><strong>{{ num(summary.total_snapshots) }}</strong> snapshots</span><span>Each complete snapshot has equal weight; this is not a time-weighted average.</span></div>

      <section class="ssa-panel ssa-duration">
        <div class="ssa-panelhead"><div><h2>Seat usage duration</h2><p>Recorded occupied and available time per seat</p></div><div class="ssa-legend"><span><i class="dur-busy"></i>Occupied</span><span><i class="dur-free"></i>Available</span></div></div>
        <div v-if="duration.length" class="ssa-table-scroll">
          <table class="ssa-table"><thead><tr><th>Seat</th><th>Zone</th><th>Recorded time</th><th>Occupied</th><th>Available</th></tr></thead><tbody>
            <tr v-for="seat in duration" :key="seat.seat_id"><td><strong>{{ seat.seat_id }}</strong></td><td><span class="ssa-zone-tag">Zone {{ seat.zone }}</span></td><td><div class="ssa-durationbar" :title="'Occupied '+formatDuration(seat.occupied_seconds)+' · Available '+formatDuration(seat.available_seconds)"><span class="seg-busy" :style="{width:durationPercent(seat.occupied_seconds)+'%'}"></span><span class="seg-free" :style="{width:durationPercent(seat.available_seconds)+'%'}"></span></div></td><td class="busy">{{ formatDuration(seat.occupied_seconds) }}</td><td class="free">{{ formatDuration(seat.available_seconds) }}</td></tr>
          </tbody></table>
        </div>
        <div v-else class="ssa-empty">No seat usage intervals yet.</div>
        <p class="ssa-note">Estimated from consecutive known readings. Gaps over 120 seconds and time after the last reading are excluded. Unknown intervals are not counted.</p>
      </section>
      <div class="ssa-title"><h2>Student accounts & email alerts</h2></div>
      <div class="ssa-metrics accounts">
        <div class="ssa-metric"><span>Registered accounts</span><strong>{{ accounts ? num(accounts.registered) : 'N/A' }}</strong><small>Verified university accounts</small></div>
        <div class="ssa-metric free"><span>Enabled email alerts</span><strong>{{ accounts ? num(accounts.enabled) : 'N/A' }}</strong><small>Opted in; schedule still applies</small></div>
        <div class="ssa-metric"><span>Accounts notified</span><strong>{{ accounts ? num(accounts.notified) : 'N/A' }}</strong><small>At least one successful SMTP send</small></div>
      </div>
      <p class="ssa-note" v-if="!accounts">Account statistics unavailable. Start the SeatSense student portal to initialize its tables.</p>
      <footer class="ssa-footer">SeatSense · Local management dashboard · Historical analytics include test readings.</footer>
    </div>
    <div v-else class="ssa-panel ssa-empty">Waiting for historical analytics…</div>
  </main>
</template>
<script>
export default {
 data(){return {selectedId:null}},
 computed:{
  summary(){return this.msg?.payload?.summary || null},
  trend(){return Array.isArray(this.msg?.payload?.trend)?this.msg.payload.trend:[]},
  duration(){return Array.isArray(this.msg?.payload?.duration)?this.msg.payload.duration:[]},
  latest(){return this.trend.length?this.trend[this.trend.length-1]:null},
  selectedSnapshot(){return this.trend.find(s=>s.snapshot_id===this.selectedId)||this.latest},
  accounts(){return this.msg?.payload?.accounts||null},
  zones(){if(!this.latest)return [];return ['A','B'].map(name=>{const k=name.toLowerCase(),occupied=Number(this.latest['zone_'+k+'_occupied'])||0,unknown=Number(this.latest['zone_'+k+'_unknown'])||0;return {name,occupied,unknown,available:Math.max(0,4-occupied-unknown)}})},
  maxDuration(){return Math.max(1,...this.duration.map(s=>(Number(s.occupied_seconds)||0)+(Number(s.available_seconds)||0)))}
 },
 methods:{
  num(v){return v==null?'N/A':Number(v).toLocaleString('en-US')},
  clamp(v){return Math.min(100,Math.max(0,Number(v)||0))},
  percent(v){return v==null?'N/A':Number(v).toFixed(1)+'%'},
  occupancyLabel(s){return s.occupancy==null?'N/A':(s.unknown>0?'Min ':'')+this.percent(s.occupancy)},
  formatTime(v,short=false){return v==null?'—':new Date(v).toLocaleTimeString([],short?{hour:'2-digit',minute:'2-digit',hour12:false}:{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false})},
  formatDate(v){return v==null?'—':new Date(v).toLocaleString([], {month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false})},
  formatDuration(v){if(v==null)return '—';const s=Math.max(0,Math.round(Number(v)||0)),h=Math.floor(s/3600),m=Math.floor(s%3600/60);return (h?h+'h ':'')+(h||m?m+'m ':'')+(s%60)+'s'},
  durationPercent(v){return this.clamp((Number(v)||0)/this.maxDuration*100)}
 }
}
</script>
<style>
.ss-admin{--ink:#142a39;--muted:#5e7280;--line:#dce6eb;--teal:#087f79;--green:#087a54;--red:#a93643;max-width:1400px;width:100%;margin:0 auto;padding:22px;background:#f3f7f8;border-radius:18px;color:var(--ink);font-family:Inter,"Segoe UI",Arial,sans-serif;font-size:14px;line-height:1.5}
.ss-admin,.ss-admin *{box-sizing:border-box}.ss-admin h1,.ss-admin h2,.ss-admin p{margin:0}.ss-admin button{font:inherit;cursor:pointer}.ss-admin button:focus-visible{outline:2px solid #087f79;outline-offset:2px}
.ssa-hero{background:#142f42;border-radius:18px;color:white;padding:30px 32px;display:flex;justify-content:space-between;align-items:flex-start;gap:16px}.ssa-brand{display:flex;align-items:center;gap:9px;font-weight:700;color:#d2f2ed;font-size:15px}.ssa-brand>span{width:30px;height:30px;display:grid;place-items:center;background:#78dbca;color:#143b43;border-radius:8px;font-weight:900}.ssa-hero h1{font-size:clamp(25px,3.6vw,38px);line-height:1.14;letter-spacing:-.04em;margin:16px 0 8px;font-weight:750}.ssa-hero p{color:#c4d9e3}.ssa-stamp{display:flex;align-items:center;gap:7px;color:#e1f7f3;background:#254556;border:1px solid #416071;border-radius:20px;padding:8px 12px;font-size:12px;white-space:nowrap}.ssa-stamp i{background:#84e2bb;width:8px;height:8px;border-radius:50%}
.ssa-title{margin:22px 0 10px;display:flex;align-items:baseline;justify-content:space-between;gap:8px;flex-wrap:wrap}.ssa-title h2,.ssa-panelhead h2{font-size:19px;letter-spacing:-.025em;font-weight:750;color:var(--ink)}.ssa-title>span,.ssa-panelhead p{color:var(--muted);font-size:12px}.ssa-panelhead p{margin-top:4px}
.ssa-metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}.ssa-metric{border:1px solid var(--line);border-radius:13px;background:#fff;padding:17px 18px;display:flex;flex-direction:column;gap:3px;min-width:0}.ssa-metric>span{font-size:13px;font-weight:650;color:var(--muted)}.ssa-metric strong{font-size:clamp(23px,3vw,32px);letter-spacing:-.045em;line-height:1.25;font-weight:760;overflow-wrap:anywhere}.ssa-metric small{color:var(--muted);font-size:11px}.ss-admin .free{color:var(--green)}.ss-admin .busy{color:var(--red)}.ssa-warning{padding:12px 14px;background:#fff6df;border:1px solid #f0dfab;border-radius:10px;color:#775112;font-size:13px;margin-top:12px}
.ssa-layout{display:grid;grid-template-columns:minmax(0,1.6fr) minmax(0,1fr);gap:14px;margin-top:16px;align-items:stretch}.ssa-panel{padding:20px;background:#fff;border:1px solid var(--line);border-radius:15px;min-width:0}.ssa-panelhead{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:18px}.ssa-legend{display:flex;gap:12px;flex-wrap:wrap;color:var(--muted);font-size:11px}.ssa-legend span{display:flex;gap:5px;align-items:center}.ssa-legend i{display:block;width:10px;height:10px;border-radius:3px}.ssa-legend .complete,.ssa-bar.complete{background:#168c83}.ssa-legend .partial,.ssa-bar.partial{background:#d88c38}.ssa-legend .missing,.ssa-bar.missing{background:#d0d8df}.ssa-legend .dur-busy,.seg-busy{background:#d9868b}.ssa-legend .dur-free,.seg-free{background:#72c4a3}.seg-unknown{background:#b9c4cc}
.ssa-chart{display:flex;gap:10px;min-width:0}.ssa-axis{width:37px;flex:none;height:154px;display:flex;flex-direction:column;justify-content:space-between;font-size:10px;color:var(--muted);text-align:right}.ssa-plot-scroll{overflow-x:auto;flex:1;min-width:0;padding-bottom:4px}.ssa-plot{display:flex;gap:4px;align-items:stretch;min-height:186px}.ssa-chart-item{flex:1;min-width:20px;display:flex;flex-direction:column;justify-content:flex-start;align-items:center;border:0;background:transparent;padding:0;border-radius:4px;position:relative}.ssa-chart-track{height:154px;width:100%;background:repeating-linear-gradient(to top,#dce6eb 0 1px,transparent 1px 25%);display:flex;align-items:flex-end;padding:0 2px}.ssa-bar{display:block;width:100%;border-radius:4px 4px 0 0;min-width:8px}.ssa-bar.missing{height:5px;border-radius:2px}.ssa-chart-item.chosen .ssa-bar{outline:2px solid #142f42;outline-offset:-2px}.ssa-tick{height:28px;font-size:10px;color:var(--muted);line-height:1;white-space:nowrap;padding-top:8px;position:relative;z-index:1}.ssa-selected{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:12px;border:1px solid #dce6eb;background:#f5f8f9;border-radius:10px;align-items:center}.ssa-selected strong{font-size:20px;display:block;line-height:1.2}.ssa-selected small{font-size:11px;color:var(--muted)}.ssa-selected-values{display:flex;gap:9px;flex-wrap:wrap;font-size:12px;font-weight:650;color:var(--muted)}
.ssa-zone{margin-bottom:22px}.ssa-zonehead{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:9px}.ssa-zonehead>span{color:var(--muted);font-size:12px}.ssa-zonebar{display:flex;height:14px;background:#edf2f5;border-radius:6px;overflow:hidden}.ssa-zonebar span,.ssa-durationbar span{height:100%;display:block}.ssa-zonefoot{display:flex;gap:9px;flex-wrap:wrap;color:var(--muted);font-size:11px;margin-top:9px}.ssa-note,.ssa-empty{color:var(--muted);font-size:12px}.ssa-empty{padding:24px;text-align:center}.ssa-data-note{display:flex;gap:15px;flex-wrap:wrap;margin:10px 0 14px;color:var(--muted);font-size:12px}.ssa-data-note strong{color:var(--ink)}
.ssa-duration{margin-top:15px}.ssa-table-scroll{overflow-x:auto}.ssa-table{border-collapse:collapse;width:100%;min-width:480px;text-align:left;font-size:13px}.ssa-table th{color:var(--muted);font-weight:650;font-size:12px;background:#f4f7f8}.ssa-table tr{border-bottom:1px solid #e4ecef}.ssa-table td,.ssa-table th{padding:12px 8px}.ssa-table td:nth-child(3){width:35%}.ssa-zone-tag{background:#edf3f4;border-radius:5px;padding:3px 7px;color:#48636d;font-size:11px;white-space:nowrap}.ssa-durationbar{display:flex;height:9px;background:#edf3f5;border-radius:4px;overflow:hidden;min-width:70px}.ssa-duration .ssa-note{margin-top:10px}.ssa-metrics.accounts{grid-template-columns:repeat(3,minmax(0,1fr))}.ssa-footer{color:var(--muted);padding:18px 0 2px;text-align:center;font-size:12px}
@media(max-width:950px){.ssa-layout{grid-template-columns:1fr}.ssa-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:520px){.ss-admin{padding:10px}.ssa-hero{padding:19px;flex-direction:column}.ssa-panel{padding:14px}.ssa-metric{padding:12px}.ssa-metrics{gap:8px}.ssa-metrics.accounts{grid-template-columns:1fr}.ssa-chart{gap:5px}.ssa-title h2,.ssa-panelhead h2{font-size:17px}}
</style>
