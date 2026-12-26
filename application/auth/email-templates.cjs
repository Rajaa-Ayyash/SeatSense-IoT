'use strict';

const COLORS = {
    navy: '#142F42',
    teal: '#087F79',
    green: '#16794B',
    red: '#B42336',
    muted: '#647681',
    border: '#DDE6E8',
    background: '#F0F5F5'
};

const DEVICES = {
    'ESP32-01': { zone: 'Zone A', seats: ['S1', 'S2'] },
    'ESP32-02': { zone: 'Zone A', seats: ['S3', 'S4'] },
    'ESP32-03': { zone: 'Zone B', seats: ['S5', 'S6'] },
    'ESP32-04': { zone: 'Zone B', seats: ['S7', 'S8'] }
};

function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }[char]));
}

function zoneForSeat(seatId) {
    if (!/^S[1-8]$/.test(seatId)) return null;

    return Number(seatId.slice(1)) <= 4
        ? 'Zone A'
        : 'Zone B';
}

function zoneForGroup(group) {
    const zones = group.map(zoneForSeat);

    if (zones.includes(null)) return 'Zone not confirmed';

    const unique = [...new Set(zones)];

    return unique.length === 1
        ? unique[0]
        : 'Multiple zones';
}

function formatTime(timestamp) {
    if (timestamp == null) return 'Not provided';

    const date = new Date(timestamp);

    if (Number.isNaN(date.getTime())) {
        return 'Not available';
    }

    return date.toLocaleString('en-GB', {
        timeZone: 'Asia/Hebron',
        day: '2-digit',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23'
    }) + ' (Palestine time)';
}

function layout({ title, subtitle, accent, body }) {
    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${escapeHtml(title)}</title>
</head>

<body style="margin:0;padding:0;background:${COLORS.background};
font-family:Arial,Helvetica,sans-serif;color:${COLORS.navy};">

<table role="presentation" width="100%" cellspacing="0"
cellpadding="0" style="background:${COLORS.background};">
<tr>
<td align="center" style="padding:24px 12px;">

<table role="presentation" width="100%" cellspacing="0"
cellpadding="0" style="max-width:600px;background:#FFFFFF;
border:1px solid ${COLORS.border};border-radius:16px;overflow:hidden;">

<tr>
<td style="background:${COLORS.navy};padding:28px 28px 24px;
color:#FFFFFF;">

    <table role="presentation" cellspacing="0" cellpadding="0">
    <tr>
        <td style="background:#82D8CA;color:${COLORS.navy};
        font-size:22px;font-weight:bold;padding:10px 14px;
        border-radius:10px;">S</td>

        <td style="padding-left:12px;">
            <div style="font-size:24px;font-weight:bold;">
                SeatSense
            </div>
            <div style="font-size:12px;color:#B9DCD8;margin-top:4px;">
                Smart Campus Seating
            </div>
        </td>
    </tr>
    </table>

</td>
</tr>

<tr>
    <td style="height:5px;background:${accent};"></td>
</tr>

<tr>
<td style="padding:30px 28px;">

    <h1 style="font-size:26px;line-height:1.3;margin:0 0 10px;">
        ${escapeHtml(title)}
    </h1>

    <p style="color:${COLORS.muted};font-size:15px;
    line-height:1.7;margin:0 0 24px;">
        ${escapeHtml(subtitle)}
    </p>

    ${body}

</td>
</tr>

<tr>
<td style="border-top:1px solid ${COLORS.border};
background:#F8FAFA;padding:22px;text-align:center;">

    <div style="font-size:13px;font-weight:bold;color:${COLORS.teal};">
        SeatSense IoT
    </div>

    <p style="font-size:12px;color:${COLORS.muted};
    line-height:1.6;margin:8px 0 0;">
        Smart study spaces &bull; An-Najah National University
    </p>

    <p style="font-size:11px;color:${COLORS.muted};
    line-height:1.6;margin:6px 0 0;">
        This is an automated system notification.
        Please do not reply to this email.
    </p>

</td>
</tr>

</table>

</td>
</tr>
</table>

</body>
</html>`;
}

function callout(title, message, color = COLORS.teal, background = '#EAF6F3') {
    return `
    <div style="background:${background};border-left:4px solid ${color};
    border-radius:8px;padding:16px;margin:20px 0;">

        <div style="font-size:14px;font-weight:bold;color:${color};
        margin-bottom:6px;">
            ${escapeHtml(title)}
        </div>

        <div style="font-size:14px;line-height:1.7;
        color:${COLORS.navy};">
            ${escapeHtml(message)}
        </div>

    </div>`;
}

function detailRow(label, value, color = COLORS.navy) {
    return `
    <tr>
        <td style="padding:12px;border-bottom:1px solid ${COLORS.border};
        color:${COLORS.muted};font-size:14px;vertical-align:top;">
            ${escapeHtml(label)}
        </td>

        <td style="padding:12px;border-bottom:1px solid ${COLORS.border};
        color:${color};font-size:14px;font-weight:bold;
        vertical-align:top;">
            ${escapeHtml(value)}
        </td>
    </tr>`;
}


// 1. Verification Code Email

function verificationEmail(code) {
    const subject = 'Your SeatSense verification code';

    const text = [
        'SeatSense - Account Verification',
        '',
        'Your verification code is: ' + code,
        '',
        'This code expires in five minutes.',
        'Do not share your verification code with anyone.',
        '',
        'If you did not request this code, you can safely ignore this email.'
    ].join('\n');

    const body = `
        <div style="background:#EAF6F3;border:1px solid #C7E5DF;
        border-radius:12px;padding:28px 16px;text-align:center;">

            <div style="font-size:12px;font-weight:bold;
            color:${COLORS.teal};letter-spacing:2px;">
                VERIFICATION CODE
            </div>

            <div style="font-size:40px;font-weight:bold;
            letter-spacing:6px;color:${COLORS.navy};margin:16px 0;">
                ${escapeHtml(code)}
            </div>

            <div style="font-size:13px;color:${COLORS.muted};">
                Valid for 5 minutes
            </div>

        </div>

        ${callout(
            'Keep your account secure',
            'Never share this verification code with anyone.'
        )}

        <p style="font-size:14px;line-height:1.7;color:${COLORS.muted};">
            If you did not request this code, you can safely ignore
            this email.
        </p>`;

    return {
        subject,
        text,
        html: layout({
            title: 'Verify your account',
            subtitle: 'Use the verification code below to continue securely with SeatSense.',
            accent: COLORS.teal,
            body
        })
    };
}


// 2. Student Seat Availability Email

function availabilityEmail(groups) {
    const subject = 'SeatSense - Your matching seats are available!';

    const options = groups.map((group, index) => {
        const seats = group.map(String);

        return {
            number: index + 1,
            seats: seats.join(', '),
            zone: zoneForGroup(seats)
        };
    });

    const text = [
        'SeatSense - Matching Seats Available',
        '',
        'Seats matching your preferences are now available.',
        '',
        ...options.map(option =>
            `Option ${option.number}: ${option.seats} (${option.zone})`
        ),
        '',
        'Availability can change. This notification is not a reservation.',
        '',
        'You can manage your email notifications from your SeatSense account.'
    ].join('\n');

    const cards = options.map(option => `
        <tr>
        <td style="padding:0 0 12px;">

            <table role="presentation" width="100%" cellspacing="0"
            cellpadding="0" style="background:#EAF6F0;
            border:1px solid #C4E4D3;border-radius:10px;">

            <tr>
            <td style="padding:18px;">

                <div style="font-size:12px;color:${COLORS.green};
                font-weight:bold;">
                    OPTION ${option.number} &bull; AVAILABLE
                </div>

                <div style="font-size:24px;font-weight:bold;
                color:${COLORS.green};margin:9px 0;">
                    ${escapeHtml(option.seats)}
                </div>

                <div style="font-size:14px;color:${COLORS.muted};">
                    ${escapeHtml(option.zone)}
                </div>

            </td>
            </tr>

            </table>

        </td>
        </tr>`
    ).join('');

    const body = `
        <table role="presentation" width="100%"
        cellspacing="0" cellpadding="0">
            ${cards}
        </table>

        ${callout(
            'Availability is not a reservation',
            'Seat availability can change at any time. Check your live SeatSense dashboard before heading to the study area.',
            '#956216',
            '#FFF7E4'
        )}

        <p style="font-size:13px;line-height:1.7;color:${COLORS.muted};">
            You received this notification because you enabled
            email alerts in your SeatSense account.

            You can change your preferences or disable email
            notifications at any time.
        </p>`;

    return {
        subject,
        text,
        html: layout({
            title: 'Your matching seats are available!',
            subtitle: 'Good news! SeatSense has detected available seats matching your selected preferences.',
            accent: COLORS.green,
            body
        })
    };
}


// 3 & 4. Admin Device OFFLINE / ONLINE Emails

function deviceEmail(change) {
    const online = change.newStatus === 'ONLINE';

    const deviceId = String(
        change.deviceId ?? 'Unknown device'
    ).replace(/[\r\n]+/g, ' ');

    const device = Object.hasOwn(DEVICES, deviceId)
        ? DEVICES[deviceId]
        : { zone: 'Not confirmed', seats: [] };

    const seats = device.seats.join(', ') || 'Not confirmed';

    const previousStatus = change.previousStatus || 'UNKNOWN';
    const newStatus = change.newStatus;
    const detectedAt = formatTime(change.changedAt);

    const accent = online ? COLORS.green : COLORS.red;

    const background = online
        ? '#EAF6F0'
        : '#FDEEEF';

    const title = online
        ? 'Device connection restored'
        : 'Device connection lost';

    const description = online
        ? 'The device has reconnected and is reporting online.'
        : 'SeatSense has stopped receiving valid heartbeats from this device.';

    const actionTitle = online
        ? 'Recovery information'
        : 'Recommended action';

    const action = online
        ? 'Check that fresh sensor readings are received and the associated seats return to their correct live status.'
        : 'Check the ESP32 power supply, Wi-Fi connection and MQTT connectivity. Inspect the device if the issue persists.';

    const subject = `SeatSense - Device ${newStatus}: ${deviceId}`;

    const text = [
        'SeatSense - Device Status Notification',
        '',
        description,
        '',
        'Device: ' + deviceId,
        'Location: ' + device.zone,
        'Associated seats: ' + seats,
        'Previous status: ' + previousStatus,
        'Current status: ' + newStatus,
        'Detected at: ' + detectedAt,
        '',
        actionTitle + ':',
        action,
        '',
        'SeatSense IoT - Management System'
    ].join('\n');

    const body = `
        <div style="background:${background};border-radius:10px;
        padding:18px;margin-bottom:22px;">

            <div style="font-size:12px;font-weight:bold;color:${accent};">
                ${online ? 'RECOVERY NOTIFICATION' : 'DEVICE ALERT'}
            </div>

            <div style="font-size:25px;font-weight:bold;
            color:${accent};margin-top:8px;">
                ${escapeHtml(deviceId)} &bull; ${escapeHtml(newStatus)}
            </div>

        </div>

        <table role="presentation" width="100%"
        cellspacing="0" cellpadding="0"
        style="border:1px solid ${COLORS.border};border-radius:10px;">

            ${detailRow('Device ID', deviceId)}
            ${detailRow('Location', device.zone)}
            ${detailRow('Associated seats', seats)}
            ${detailRow('Previous status', previousStatus)}
            ${detailRow('Current status', newStatus, accent)}
            ${detailRow('Detected at', detectedAt)}

        </table>

        ${callout(actionTitle, action, accent, background)}

        <p style="font-size:13px;color:${COLORS.muted};line-height:1.7;">
            This notification was generated automatically by
            the SeatSense device monitoring system.
        </p>`;

    return {
        subject,
        text,
        html: layout({
            title,
            subtitle: description,
            accent,
            body
        })
    };
}

// 5. Aggregated Admin Device Status Email

function deviceBatchEmail(changes) {
    if (!Array.isArray(changes) || changes.length === 0) {
        throw new TypeError('Expected at least one device change');
    }

    // Keep the original template for a single event.
    if (changes.length === 1) {
        return deviceEmail(changes[0]);
    }

    const offline = changes.filter(
        c => c.newStatus === 'OFFLINE'
    ).length;

    const online = changes.filter(
        c => c.newStatus === 'ONLINE'
    ).length;

    const deviceCount = new Set(
        changes.map(c => c.deviceId)
    ).size;

    const mixed = offline > 0 && online > 0;

    const affectedSeats = [...new Set(
        changes.flatMap(c =>
            Object.hasOwn(DEVICES, c.deviceId)
                ? DEVICES[c.deviceId].seats
                : []
        )
    )].sort();

    const seatsLabel =
        affectedSeats.join(', ') || 'Not confirmed';

    const accent = mixed
        ? '#956216'
        : offline
            ? COLORS.red
            : COLORS.green;

    const background = mixed
        ? '#FFF7E4'
        : offline
            ? '#FDEEEF'
            : '#EAF6F0';

    const title = mixed
        ? 'Device status summary'
        : offline
            ? 'Multiple device connections lost'
            : 'Multiple device connections restored';

    const subject = mixed
        ? 'SeatSense - Device status summary (' +
            changes.length + ' changes)'
        : 'SeatSense - ' + deviceCount + ' devices ' +
            (offline ? 'OFFLINE' : 'ONLINE');

    const summary =
        deviceCount + ' device(s), ' +
        offline + ' offline event(s), ' +
        online + ' online event(s).';

    const rows = changes.map(change => {
        const id = String(change.deviceId);

        const device = Object.hasOwn(DEVICES, id)
            ? DEVICES[id]
            : { zone: 'Not confirmed', seats: [] };

        return {
            id,
            zone: device.zone,
            seats: device.seats.join(', ') || 'Not confirmed',
            previous: change.previousStatus,
            current: change.newStatus,
            detected: formatTime(change.changedAt),
            color: change.newStatus === 'ONLINE'
                ? COLORS.green
                : COLORS.red
        };
    });

    const action = mixed
        ? 'Review the recorded transitions and check the current device status on the admin dashboard.'
        : offline
            ? 'Check power, Wi-Fi and MQTT connectivity for the listed devices.'
            : 'Confirm that fresh sensor readings are received for the associated seats.';

    const text = [
        'SeatSense - ' + title,
        '',
        summary,
        'Associated seats: ' + seatsLabel,
        '',
        ...rows.flatMap(row => [
            row.id + ' | ' + row.zone + ' | Seats: ' + row.seats,
            'Transition: ' + row.previous + ' -> ' + row.current,
            'Detected at: ' + row.detected,
            ''
        ]),
        'Recommended action:',
        action,
        '',
        'These are recorded events, not a guarantee of current device status.'
    ].join('\n');

    const cards = rows.map(row => `
        <table role="presentation" width="100%" cellspacing="0"
        cellpadding="0" style="border:1px solid ${COLORS.border};
        border-radius:10px;margin:0 0 16px;">

            <tr>
                <td colspan="2" style="padding:14px;font-size:18px;
                font-weight:bold;color:${row.color};">
                    ${escapeHtml(row.id)} &bull;
                    ${escapeHtml(row.current)}
                </td>
            </tr>

            ${detailRow('Location', row.zone)}
            ${detailRow('Associated seats', row.seats)}
            ${detailRow('Previous status', row.previous)}
            ${detailRow('Status at detection', row.current, row.color)}
            ${detailRow('Detected at', row.detected)}

        </table>
    `).join('');

    const body = `
        <div style="background:${background};border-radius:10px;
        padding:18px;margin-bottom:22px;color:${accent};">

            <div style="font-size:24px;font-weight:bold;">
                ${deviceCount} affected
                ${deviceCount === 1 ? 'device' : 'devices'}
            </div>

            <p style="font-size:14px;margin:8px 0 0;">
                ${offline} OFFLINE &bull; ${online} ONLINE events
            </p>

            <p style="font-size:14px;margin:8px 0 0;">
                Associated seats: ${escapeHtml(seatsLabel)}
            </p>

        </div>

        ${cards}

        ${callout(
            'Recommended action',
            action,
            accent,
            background
        )}

        <p style="font-size:13px;color:${COLORS.muted};line-height:1.7;">
            These are recorded events. Check the live dashboard for
            the current device and seat status.
        </p>
    `;

    return {
        subject,
        text,
        html: layout({
            title,
            subtitle: 'Device transitions recorded within a short notification window.',
            accent,
            body
        })
    };
}



module.exports = {
    verificationEmail,
    availabilityEmail,
    deviceEmail,
    deviceBatchEmail
};