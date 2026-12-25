'use strict';

const {
    estimateHistorical
} = require('../analytics/historical-fallback.cjs');

const SEAT_IDS = Array.from(
    { length: 8 },
    (_, i) => 'S' + (i + 1)
);

const VALID_STATES = new Set([
    'AVAILABLE',
    'OCCUPIED',
    'UNKNOWN'
]);

const CACHE_MS = 30_000;


// Validate incoming live sensor data

function isValidSnapshot(payload) {

    if (
        !Array.isArray(payload?.seats) ||
        payload.seats.length !== 8
    ) {
        return false;
    }

    if (!payload.seats.every(s =>
        s &&
        SEAT_IDS.includes(s.seatId) &&
        VALID_STATES.has(s.status)
    )) {
        return false;
    }

    if (
        new Set(
            payload.seats.map(s => s.seatId)
        ).size !== 8
    ) {
        return false;
    }

    const available = payload.seats.filter(
        s => s.status === 'AVAILABLE'
    ).length;

    const occupied = payload.seats.filter(
        s => s.status === 'OCCUPIED'
    ).length;

    return payload.total === 8
        && payload.available === available
        && payload.occupied === occupied
        && payload.unknown === 8 - available - occupied;

}


// Safe snapshot when live readings are unavailable

function unknownSnapshot() {

    return {

        seats: SEAT_IDS.map(seatId => ({
            seatId,
            status: 'UNKNOWN'
        })),

        total: 8,
        available: 0,
        occupied: 0,
        unknown: 8,
        occupancy: 0,

        recommendation: 'No confirmed available seats',

        previousSeatStates: {},
        notificationAt: null,
        zoneAlerts: []

    };

}


// Independent student dashboard snapshot provider

function createStudentSnapshotProvider({

    db,
    snapshot,
    now = Date.now,
    estimate = estimateHistorical

}) {

    let cached = null;


    // Cache historical estimates for 30 seconds

    function getHistoricalEstimate() {

        const time = now();

        if (
            cached &&
            time >= cached.time &&
            time - cached.time < CACHE_MS
        ) {

            return cached.result;

        }

        let result;

        try {

            result = estimate(db, time);

        } catch {

            // Historical database unavailable:
            // do not invent predictions or crash the portal.

            result = {

                status: 'UNAVAILABLE',
                zones: [],
                recommendedZones: []

            };

        }

        cached = {
            time,
            result
        };

        return result;

    }


    // Select the appropriate operating mode

    return async function getStudentSnapshot() {

        let payload;
        let reason;


        // Attempt to obtain live data

        try {

            payload = await snapshot();

        } catch {

            reason = 'LIVE_DATA_UNAVAILABLE';

        }


        // Validate successful responses

        if (!reason) {

            if (!isValidSnapshot(payload)) {

                reason = 'INVALID_SNAPSHOT';

            } else if (payload.unknown < 8) {

                // At least one seat is reporting.
                // Preserve actual live data.

                cached = null;

                return {

                    ...payload,

                    dataMode: payload.unknown === 0
                        ? 'LIVE'
                        : 'PARTIAL',

                    fallbackReason: null,

                    historicalEstimate: null

                };

            } else {

                // All eight seats are UNKNOWN.

                reason = 'ALL_SEATS_UNKNOWN';

            }

        }


        // No usable live readings:
        // attempt historical estimation.

        const history = getHistoricalEstimate();


        return {

            ...unknownSnapshot(),

            dataMode: history.status === 'READY'
                ? 'HISTORICAL'
                : 'UNAVAILABLE',

            fallbackReason: reason,

            historicalEstimate: history

        };

    };

}


module.exports = {
    createStudentSnapshotProvider
};