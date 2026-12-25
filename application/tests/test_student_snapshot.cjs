'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const {
    createStudentSnapshotProvider
} = require('../auth/student-snapshot.cjs');


function makeSnapshot(unknown = 0) {

    const seats = Array.from(
        { length: 8 },
        (_, i) => ({
            seatId: 'S' + (i + 1),
            status: i < unknown
                ? 'UNKNOWN'
                : 'AVAILABLE'
        })
    );

    return {

        seats,
        total: 8,
        available: 8 - unknown,
        occupied: 0,
        unknown,
        occupancy: 0,

        recommendation: 'Zone A / Zone B',

        previousSeatStates: {},
        notificationAt: 123,
        zoneAlerts: ['Zone A example']

    };

}


const history = {

    status: 'READY',

    zones: [
        {
            zone: 'A',
            estimatedAvailabilityPct: 60
        }
    ],

    recommendedZones: ['A']

};


// Test 1: Normal and partial operation

test('Live and partial modes keep actual data and do not query history', async () => {

    let unknown = 0;
    let calls = 0;

    const get = createStudentSnapshotProvider({

        snapshot: async () => makeSnapshot(unknown),

        estimate: () => {
            calls++;
            return history;
        }

    });

    assert.equal(
        (await get()).dataMode,
        'LIVE'
    );

    unknown = 3;

    const partial = await get();

    assert.equal(partial.dataMode, 'PARTIAL');
    assert.equal(partial.available, 5);
    assert.equal(partial.historicalEstimate, null);
    assert.equal(partial.notificationAt, 123);
    assert.equal(calls, 0);

});


// Test 2: All seats UNKNOWN

test('All unknown seats trigger estimates without creating confirmed seats or alerts', async () => {

    const get = createStudentSnapshotProvider({

        snapshot: async () => makeSnapshot(8),

        estimate: () => history

    });

    const result = await get();

    assert.equal(result.dataMode, 'HISTORICAL');

    assert.equal(
        result.fallbackReason,
        'ALL_SEATS_UNKNOWN'
    );

    assert.equal(result.unknown, 8);
    assert.equal(result.available, 0);

    assert.ok(
        result.seats.every(s => s.status === 'UNKNOWN')
    );

    assert.equal(result.notificationAt, null);

    assert.deepEqual(result.zoneAlerts, []);

    assert.deepEqual(
        result.historicalEstimate,
        history
    );

});


// Test 3: Node-RED disconnected

test('Node-RED API failure activates historical fallback', async () => {

    const get = createStudentSnapshotProvider({

        snapshot: async () => {
            throw Error('Offline');
        },

        estimate: () => history

    });

    const result = await get();

    assert.equal(result.dataMode, 'HISTORICAL');

    assert.equal(
        result.fallbackReason,
        'LIVE_DATA_UNAVAILABLE'
    );

});


// Test 4: Malformed live snapshot

test('Invalid live snapshot does not create false confirmed availability', async () => {

    const get = createStudentSnapshotProvider({

        snapshot: async () => ({
            seats: []
        }),

        estimate: () => history

    });

    const result = await get();

    assert.equal(result.dataMode, 'HISTORICAL');

    assert.equal(
        result.fallbackReason,
        'INVALID_SNAPSHOT'
    );

    assert.equal(result.available, 0);

});


// Test 5: Historical fallback unavailable

test('Insufficient history and database errors remain unavailable', async () => {

    const insufficient = createStudentSnapshotProvider({

        snapshot: async () => makeSnapshot(8),

        estimate: () => ({
            status: 'INSUFFICIENT_DATA',
            zones: []
        })

    });

    const failure = createStudentSnapshotProvider({

        snapshot: async () => makeSnapshot(8),

        estimate: () => {
            throw Error('Database unavailable');
        }

    });

    assert.equal(
        (await insufficient()).dataMode,
        'UNAVAILABLE'
    );

    assert.equal(
        (await failure()).historicalEstimate.status,
        'UNAVAILABLE'
    );

});


// Test 6: Cache expiration and automatic recovery

test('Cache expires and recovery immediately returns to partial or live data', async () => {

    let unknown = 8;
    let time = 1000;
    let calls = 0;

    const get = createStudentSnapshotProvider({

        snapshot: async () => makeSnapshot(unknown),

        now: () => time,

        estimate: () => {
            calls++;
            return history;
        }

    });

    await get();
    await get();

    assert.equal(calls, 1);

    time += 31_000;

    await get();

    assert.equal(calls, 2);

    unknown = 6;

    assert.equal(
        (await get()).dataMode,
        'PARTIAL'
    );

    unknown = 0;

    assert.equal(
        (await get()).dataMode,
        'LIVE'
    );

    unknown = 8;

    await get();

    assert.equal(calls, 3);

});