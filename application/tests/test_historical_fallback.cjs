'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');

const {
    estimateHistorical
} = require('../analytics/historical-fallback.cjs');

const MINUTE = 60 * 1000;
const NOW = Date.UTC(2026, 11, 26, 12, 45);


// Temporary in-memory database

function makeDb(t) {

    const db = new DatabaseSync(':memory:');

    t.after(() => db.close());

    db.exec(`
        CREATE TABLE seat_history (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            snapshot_id TEXT NOT NULL,
            seat_id TEXT NOT NULL,
            zone TEXT NOT NULL,
            status TEXT NOT NULL,
            recorded_at INTEGER NOT NULL,
            UNIQUE(snapshot_id, seat_id)
        )
    `);

    return db;
}


// Generate synthetic historical snapshots

function add(db, id, minutesAgo, freeA, freeB, invalid = '') {

    const insert = db.prepare(`
        INSERT INTO seat_history
        (snapshot_id, seat_id, zone, status, recorded_at)
        VALUES (?, ?, ?, ?, ?)
    `);

    for (let n = 1; n <= 8; n++) {

        if (invalid === 'missing' && n === 8) continue;

        const zone = n <= 4 ? 'A' : 'B';

        const position = n <= 4 ? n : n - 4;

        const free = zone === 'A' ? freeA : freeB;

        insert.run(

            id,

            'S' + n,

            invalid === 'zone' && n === 1
                ? 'B'
                : zone,

            invalid === 'unknown' && n === 1
                ? 'UNKNOWN'
                : position <= free
                    ? 'AVAILABLE'
                    : 'OCCUPIED',

            NOW - minutesAgo * MINUTE

        );

    }

}


// Test 1: Insufficient data

test('Insufficient history does not produce invented percentages', t => {

    const db = makeDb(t);

    add(db, 'one', 10, 4, 4);
    add(db, 'two', 15, 4, 4);

    const result = estimateHistorical(db, NOW);

    assert.equal(
        result.status,
        'INSUFFICIENT_DATA'
    );

    assert.deepEqual(result.zones, []);

});


// Test 2: Correct mathematical calculations

test('Complete snapshots give correct availability and historical chance', t => {

    const db = makeDb(t);

    add(db, 'a', 10, 0, 1);
    add(db, 'b', 15, 2, 1);
    add(db, 'c', 20, 4, 1);

    const result = estimateHistorical(db, NOW);

    assert.equal(result.status, 'READY');
    assert.equal(result.sampleCount, 3);
    assert.equal(result.basis, 'RECENT_HISTORY');

    assert.deepEqual(result.zones, [

        {
            zone: 'A',
            estimatedAvailabilityPct: 50,
            estimatedOccupancyPct: 50,
            chanceOfAtLeastOnePct: 66.7
        },

        {
            zone: 'B',
            estimatedAvailabilityPct: 25,
            estimatedOccupancyPct: 75,
            chanceOfAtLeastOnePct: 100
        }

    ]);

    assert.deepEqual(
        result.recommendedZones,
        ['B']
    );

});


// Test 3: Ignore invalid historical readings

test('Unknown, incomplete, wrong-zone, old and future snapshots excluded', t => {

    const db = makeDb(t);

    add(db, 'valid', 10, 4, 4);
    add(db, 'unknown', 15, 4, 4, 'unknown');
    add(db, 'missing', 20, 4, 4, 'missing');
    add(db, 'wrong', 25, 4, 4, 'zone');

    add(db, 'old', 31 * 24 * 60, 4, 4);
    add(db, 'future', -5, 4, 4);

    const result = estimateHistorical(db, NOW);

    assert.equal(result.sampleCount, 1);

    assert.equal(
        result.status,
        'INSUFFICIENT_DATA'
    );

});


// Test 4: Prevent oversampling

test('Repeated snapshots in the same five-minute bucket count once', t => {

    const db = makeDb(t);

    add(db, 'old-reading', 10, 0, 0);
    add(db, 'new-reading', 9, 4, 4);

    add(db, 'b', 15, 4, 4);
    add(db, 'c', 20, 4, 4);

    const result = estimateHistorical(db, NOW);

    assert.equal(result.sampleCount, 3);

    assert.equal(
        result.zones[0].estimatedAvailabilityPct,
        100
    );

    assert.deepEqual(
        result.recommendedZones,
        ['A', 'B']
    );

});


// Test 5: Time-aware historical estimates

test('Same weekday and hour wins when multi-day samples exist', t => {

    const db = makeDb(t);

    add(db, 'a', 10, 4, 0);

    add(db, 'b', 7 * 24 * 60 + 10, 4, 0);
    add(db, 'c', 7 * 24 * 60 + 15, 4, 0);

    add(db, 'other-hour', 120, 0, 4);

    const result = estimateHistorical(db, NOW);

    assert.equal(
        result.basis,
        'SAME_WEEKDAY_AND_HOUR'
    );

    assert.equal(result.sampleCount, 3);
    assert.equal(result.sampleDays, 2);

    assert.deepEqual(
        result.recommendedZones,
        ['A']
    );

});


// Test 6: Do not recommend a historically full zone

test('Fully occupied historical samples do not recommend a zone', t => {

    const db = makeDb(t);

    add(db, 'a', 10, 0, 0);
    add(db, 'b', 15, 0, 0);
    add(db, 'c', 20, 0, 0);

    const result = estimateHistorical(db, NOW);

    assert.equal(
        result.zones[0].estimatedOccupancyPct,
        100
    );

    assert.deepEqual(
        result.recommendedZones,
        []
    );

});