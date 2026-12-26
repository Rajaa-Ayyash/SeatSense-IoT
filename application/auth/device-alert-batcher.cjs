'use strict';

const STATUSES = new Set(['UNKNOWN', 'ONLINE', 'OFFLINE']);

function normalize(change) {
    if (!change || typeof change.deviceId !== 'string' ||
        !/^ESP32-0[1-4]$/.test(change.deviceId) ||
        !['ONLINE', 'OFFLINE'].includes(change.newStatus) ||
        !STATUSES.has(change.previousStatus) ||
        change.previousStatus === change.newStatus) return null;

    const value = change.changedAt;

    const time = typeof value === 'number'
        ? new Date(value).getTime()
        : typeof value === 'string'
            ? Date.parse(value)
            : NaN;

    return {
        deviceId: change.deviceId,
        previousStatus: change.previousStatus,
        newStatus: change.newStatus,
        changedAt: Number.isFinite(time) ? time : null
    };
}

function createDeviceAlertBatcher({
    sendBatch,
    windowMs = 5000,
    onError = (error, changes) => console.error(
        'Device alert email failed for ' +
        changes.map(c => c.deviceId).join(', ') + ':',
        error.message
    )
}) {
    if (typeof sendBatch !== 'function') {
        throw new TypeError('sendBatch must be a function');
    }

    if (!Number.isFinite(windowMs) || windowMs < 0) {
        throw new RangeError('Invalid aggregation window');
    }

    const states = new Map();

    let pending = [];
    let timer = null;
    let sending = Promise.resolve();

    function flush() {
        timer = null;

        const batch = pending;
        pending = [];

        if (!batch.length) return;

        sending = sending.then(async () => {
            const changes = batch.map(item => item.record.change);

            let sent = false;

            try {
                await sendBatch(changes);
                sent = true;
            } catch (error) {
                try {
                    onError(error, changes);
                } catch {}
            }

            for (const { record, resolve } of batch) {
                record.delivery = sent ? 'sent' : 'failed';

                resolve({
                    deviceId: record.change.deviceId,
                    status: record.change.newStatus,
                    sent
                });
            }
        });
    }

    function accept(input) {
        const change = normalize(input);

        if (!change) return null;

        const previous = states.get(change.deviceId);

        if (previous) {
            const old = previous.change;

            const retry =
                previous.delivery === 'failed' &&
                old.previousStatus === change.previousStatus &&
                old.newStatus === change.newStatus &&
                old.changedAt === change.changedAt;

            if (!retry) {
                if (
                    old.newStatus === change.newStatus ||
                    old.newStatus !== change.previousStatus
                ) return null;

                if (
                    old.changedAt !== null &&
                    change.changedAt !== null &&
                    change.changedAt < old.changedAt
                ) return null;
            }
        }

        const record = {
            change,
            delivery: 'queued'
        };

        states.set(change.deviceId, record);

        return new Promise(resolve => {
            pending.push({ record, resolve });

            if (timer === null) {
                timer = setTimeout(flush, windowMs);
            }
        });
    }

    function enqueue(changes) {
        return Promise.all(
            changes.map(accept).filter(Boolean)
        );
    }

    return { enqueue };
}

module.exports = { createDeviceAlertBatcher };