'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { createDeviceAlertBatcher } =
    require('../auth/device-alert-batcher.cjs');

const { deviceEmail, deviceBatchEmail } =
    require('../auth/email-templates.cjs');

const base = Date.UTC(2026, 11, 26, 0, 0, 0);

const event = (
    n,
    previousStatus = 'ONLINE',
    newStatus = 'OFFLINE',
    offset = 0
) => ({
    deviceId: 'ESP32-0' + n,
    previousStatus,
    newStatus,
    changedAt: base + offset
});

function setup() {
    const batches = [];

    const batcher = createDeviceAlertBatcher({
        windowMs: 10,
        sendBatch: async changes => batches.push(changes)
    });

    return { batcher, batches };
}

test('One event keeps the original email template', async () => {
    const { batcher, batches } = setup();
    const change = event(1);

    const result = await batcher.enqueue([change]);

    assert.equal(batches.length, 1);

    assert.deepEqual(
        deviceBatchEmail(batches[0]),
        deviceEmail(change)
    );

    assert.deepEqual(result, [
        {
            deviceId: 'ESP32-01',
            status: 'OFFLINE',
            sent: true
        }
    ]);
});

test('Four events across requests produce one offline email', async () => {
    const { batcher, batches } = setup();

    const results = await Promise.all(
        [1, 2, 3, 4].map(n =>
            batcher.enqueue([event(n)])
        )
    );

    assert.equal(batches.length, 1);
    assert.equal(batches[0].length, 4);
    assert.ok(results.flat().every(r => r.sent));

    const mail = deviceBatchEmail(batches[0]);

    assert.match(mail.subject, /4 devices OFFLINE/);

    for (let n = 1; n <= 4; n++) {
        assert.ok(mail.html.includes('ESP32-0' + n));
        assert.ok(mail.text.includes('ESP32-0' + n));
        assert.ok(mail.text.includes('S' + (n * 2)));
    }

    assert.ok(mail.text.includes('\n'));
});

test('Separate windows send separate offline and recovery emails', async () => {
    const { batcher, batches } = setup();

    await batcher.enqueue([
        event(1),
        event(2)
    ]);

    await batcher.enqueue([
        event(1, 'OFFLINE', 'ONLINE', 20),
        event(2, 'OFFLINE', 'ONLINE', 20)
    ]);

    assert.equal(batches.length, 2);

    assert.match(
        deviceBatchEmail(batches[0]).subject,
        /2 devices OFFLINE/
    );

    assert.match(
        deviceBatchEmail(batches[1]).subject,
        /2 devices ONLINE/
    );
});

test('Mixed events retain offline and recovery in arrival order', async () => {
    const { batcher, batches } = setup();

    await batcher.enqueue([
        event(1),
        event(1, 'OFFLINE', 'ONLINE', 2),
        event(3, 'ONLINE', 'OFFLINE', 3)
    ]);

    assert.equal(batches.length, 1);

    assert.deepEqual(
        batches[0].map(c => c.newStatus),
        ['OFFLINE', 'ONLINE', 'OFFLINE']
    );

    const mail = deviceBatchEmail(batches[0]);

    assert.match(mail.subject, /status summary/);

    assert.match(
        mail.text,
        /2 offline event\(s\), 1 online event\(s\)/
    );
});

test('Invalid, duplicate and stale transitions are ignored', async () => {
    const { batcher, batches } = setup();

    const current = event(1, 'ONLINE', 'OFFLINE', 100);

    const pending = batcher.enqueue([current]);

    assert.deepEqual(
        await batcher.enqueue([
            current,
            event(9),
            event(2, 'ONLINE', 'ONLINE'),
            event(1, 'OFFLINE', 'ONLINE', 50)
        ]),
        []
    );

    await pending;

    assert.deepEqual(
        await batcher.enqueue([current]),
        []
    );

    assert.equal(batches.length, 1);
});

test('SMTP errors are reported and an exact failed event can retry', async () => {
    let attempts = 0;
    const errors = [];

    const batcher = createDeviceAlertBatcher({
        windowMs: 10,

        sendBatch: async () => {
            if (++attempts === 1) {
                throw Error('SMTP unavailable');
            }
        },

        onError: error => errors.push(error.message)
    });

    const changes = [event(1), event(2)];

    const failed = await batcher.enqueue(changes);

    assert.equal(failed.length, 2);
    assert.ok(failed.every(r => r.sent === false));

    assert.deepEqual(errors, ['SMTP unavailable']);

    const retry = await batcher.enqueue([changes[0]]);

    assert.equal(retry[0].sent, true);

    const recovery = await batcher.enqueue([
        event(2, 'OFFLINE', 'ONLINE', 30)
    ]);

    assert.equal(recovery[0].sent, true);
    assert.equal(attempts, 3);
});

test('Slow SMTP does not reorder subsequent windows', async () => {
    let release, started;

    const firstStarted = new Promise(resolve => {
        started = resolve;
    });

    const blocker = new Promise(resolve => {
        release = resolve;
    });

    const batches = [];

    const batcher = createDeviceAlertBatcher({
        windowMs: 10,

        sendBatch: async changes => {
            batches.push(changes);

            if (batches.length === 1) {
                started();
                await blocker;
            }
        }
    });

    const first = batcher.enqueue([event(1)]);

    await firstStarted;

    const second = batcher.enqueue([
        event(1, 'OFFLINE', 'ONLINE', 20)
    ]);

    await new Promise(resolve => setTimeout(resolve, 30));

    assert.equal(batches.length, 1);

    release();

    await Promise.all([first, second]);

    assert.equal(batches.length, 2);

    assert.deepEqual(
        batches.map(b => b[0].newStatus),
        ['OFFLINE', 'ONLINE']
    );
});