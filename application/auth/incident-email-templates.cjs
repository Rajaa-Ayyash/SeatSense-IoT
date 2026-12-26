'use strict';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
}[c]));
const timestamp = ms => new Date(ms).toLocaleString('en-GB', {
    timeZone:'Asia/Hebron',day:'2-digit',month:'long',year:'numeric',
    hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'
}) + ' (Palestine time)';

function incidentEmail(events) {
    if (!Array.isArray(events) || !events.length) throw Error('No sensor events');
    const opened = events.filter(e => e.event === 'OPENED').length;
    const recovered = events.length - opened;
    const subject = events.length === 1
        ? 'SeatSense - Sensor ' + (opened ? 'alert: ' : 'recovered: ') + events[0].seatId
        : 'SeatSense - Sensor incident summary (' + opened + ' opened, ' + recovered + ' recovered)';
    const title = opened && recovered ? 'Sensor incident update' : opened ? 'Sensor readings unavailable' : 'Sensor readings restored';
    const accent = opened ? '#B45B16' : '#16794B';
    const details = e => e.event === 'OPENED'
        ? 'The device reported online, but this seat remained UNKNOWN. A sensor or seat-data fault is suspected, not proven.'
        : 'A confirmed seat reading has returned while the device is online.';
    const text = ['SeatSense | Smart Campus Seating',title,'',
        ...events.flatMap(e => [
            '#' + e.incidentId + ' | ' + e.seatId + ' | ' + (e.event === 'OPENED' ? 'ALERT' : 'RECOVERED'),
            'Device: ' + e.deviceId + ' | Zone ' + e.zone,
            'Detected: ' + timestamp(e.startedAt), 'Confirmed: ' + timestamp(e.eventAt),
            details(e),''
        ]),
        'Check the sensor, wiring and seat telemetry if the problem persists.',
        'This maintenance alert is separate from device connectivity alerts.'
    ].join('\n');
    const cards = events.map(e => `
        <div style="border:1px solid #dce6eb;border-radius:12px;padding:18px;margin:0 0 15px">
        <p style="margin:0 0 7px;font-size:12px;font-weight:bold;color:${e.event === 'OPENED' ? '#B45B16' : '#16794B'}">${e.event === 'OPENED' ? 'SUSPECTED SENSOR FAULT' : 'RECOVERY CONFIRMED'}</p>
        <h2 style="margin:0 0 10px;color:#142f42;font-size:23px">${esc(e.seatId)} &middot; ${esc(e.deviceId)}</h2>
        <p style="margin:0 0 8px;color:#546977">Zone ${esc(e.zone)} &middot; Incident #${esc(e.incidentId)}</p>
        <p style="margin:0 0 8px;line-height:1.6"><strong>First observed:</strong> ${esc(timestamp(e.startedAt))}<br><strong>Event time:</strong> ${esc(timestamp(e.eventAt))}</p>
        <p style="margin:0;line-height:1.6">${esc(details(e))}</p></div>`).join('');
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
        <body style="margin:0;background:#edf4f5;font:15px Arial,sans-serif;color:#142f42">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:16px">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:white;border:1px solid #dce6eb;border-radius:14px">
        <tr><td style="background:#142f42;padding:25px;color:#fff;border-bottom:5px solid ${accent}"><strong style="font-size:23px;color:#a9e9db">SeatSense</strong><br>Smart Campus Seating</td></tr>
        <tr><td style="padding:25px"><h1 style="margin:0 0 12px;font-size:27px">${esc(title)}</h1>
        <p style="line-height:1.6;color:#546977">${opened} new incident(s) &middot; ${recovered} recovery event(s)</p>
        ${cards}<div style="background:#edf4f5;padding:15px;border-radius:9px;line-height:1.6"><strong>Recommended action</strong><br>Check the sensor, wiring and seat telemetry if the problem persists.</div></td></tr>
        <tr><td style="font-size:12px;padding:20px;color:#546977;border-top:1px solid #dce6eb">SeatSense &middot; Administrator maintenance notification</td></tr>
        </table></td></tr></table></body></html>`;
    return {subject,text,html};
}
module.exports = { incidentEmail };
