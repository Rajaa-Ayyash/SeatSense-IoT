'use strict';

const DAY = 24 * 60 * 60 * 1000;
const WINDOW_DAYS = 30;
const BUCKET_MINUTES = 5;
const MIN_SAMPLES = 3;
const TIME_ZONE = 'Asia/Hebron';


// Palestine local time

const localClock = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    hourCycle: 'h23'
});

function localTime(timestamp) {
    const parts = Object.fromEntries(
        localClock.formatToParts(new Date(timestamp))
            .map(p => [p.type, p.value])
    );

    return {
        date: parts.year + '-' + parts.month + '-' + parts.day,
        weekday: parts.weekday,
        hour: parts.hour
    };
}


// Read valid historical snapshots

function readSamples(db, nowMs) {
    return db.prepare(`
        WITH complete AS (
            SELECT snapshot_id,
                   MAX(recorded_at) AS event_time,
                   MAX(id) AS latest_id,

                   SUM(
                       zone = 'A' AND status = 'AVAILABLE'
                   ) AS available_a,

                   SUM(
                       zone = 'B' AND status = 'AVAILABLE'
                   ) AS available_b

            FROM seat_history

            WHERE recorded_at BETWEEN ? AND ?

            GROUP BY snapshot_id

            HAVING COUNT(*) = 8

               AND COUNT(DISTINCT seat_id) = 8

               AND SUM(
                   status IN ('AVAILABLE', 'OCCUPIED')
               ) = 8

               AND SUM(CASE

                   WHEN zone = 'A'
                   AND seat_id IN ('S1','S2','S3','S4')
                   THEN 1

                   WHEN zone = 'B'
                   AND seat_id IN ('S5','S6','S7','S8')
                   THEN 1

                   ELSE 0

               END) = 8
        ),

        sampled AS (
            SELECT *,

                   ROW_NUMBER() OVER (

                       PARTITION BY
                           CAST(event_time / 300000 AS INTEGER)

                       ORDER BY event_time DESC, latest_id DESC

                   ) AS rank

            FROM complete
        )

        SELECT
            event_time,
            available_a,
            available_b

        FROM sampled

        WHERE rank = 1

        ORDER BY event_time ASC

    `).all(
        nowMs - WINDOW_DAYS * DAY,
        nowMs
    );
}


// Helper functions

function roundPct(value) {
    return Math.round(value * 10) / 10;
}

function dateCount(samples) {
    return new Set(
        samples.map(s => s.local.date)
    ).size;
}

function enoughForPattern(samples) {
    return samples.length >= MIN_SAMPLES
        && dateCount(samples) >= 2;
}


// Historical estimation algorithm

function estimateHistorical(db, nowMs = Date.now()) {

    if (!Number.isSafeInteger(nowMs)) {
        throw new TypeError('Invalid estimation time');
    }

    const samples = readSamples(db, nowMs).map(row => ({
        ...row,
        local: localTime(row.event_time)
    }));

    const current = localTime(nowMs);


    // Priority 1: Same weekday and hour

    const sameHour = samples.filter(s =>
        s.local.hour === current.hour
    );

    const sameWeekday = sameHour.filter(s =>
        s.local.weekday === current.weekday
    );


    // Default: Recent historical data

    let selected = samples;
    let basis = 'RECENT_HISTORY';


    // Select the most relevant dataset

    if (enoughForPattern(sameWeekday)) {

        selected = sameWeekday;
        basis = 'SAME_WEEKDAY_AND_HOUR';

    } else if (enoughForPattern(sameHour)) {

        selected = sameHour;
        basis = 'SAME_HOUR';

    }


    // Estimation metadata

    const metadata = {
        basis,
        sampleCount: selected.length,
        sampleDays: dateCount(selected),
        minimumSamples: MIN_SAMPLES,
        windowDays: WINDOW_DAYS,
        bucketMinutes: BUCKET_MINUTES,
        timeZone: TIME_ZONE,

        earliestAt:
            selected[0]?.event_time ?? null,

        latestAt:
            selected.at(-1)?.event_time ?? null
    };


    // Never invent estimates when history is insufficient

    if (selected.length < MIN_SAMPLES) {

        return {
            status: 'INSUFFICIENT_DATA',
            ...metadata,
            zones: [],
            recommendedZones: []
        };

    }


    // Aggregate availability for both zones

    const totals = ['A', 'B'].map(zone => {

        const key = zone === 'A'
            ? 'available_a'
            : 'available_b';

        return {

            zone,

            freeTotal: selected.reduce(
                (sum, s) => sum + s[key], 0
            ),

            samplesWithFreeSeat: selected.filter(
                s => s[key] > 0
            ).length

        };

    });


    // Calculate estimated availability,
    // occupancy and historical chance of finding a free seat

    const zones = totals.map(z => {

        const availability = roundPct(
            100 * z.freeTotal /
            (4 * selected.length)
        );

        return {

            zone: z.zone,

            estimatedAvailabilityPct: availability,

            estimatedOccupancyPct: roundPct(
                100 - availability
            ),

            chanceOfAtLeastOnePct: roundPct(
                100 * z.samplesWithFreeSeat /
                selected.length
            )

        };

    });


    // Historical zone recommendation
    // Priority: chance of finding at least one free seat
    // Tie-breaker: average seat availability

    const bestChance = Math.max(
        ...totals.map(z => z.samplesWithFreeSeat)
    );

    const candidates = totals.filter(
        z => z.samplesWithFreeSeat === bestChance
    );

    const bestAvailability = Math.max(
        ...candidates.map(z => z.freeTotal)
    );


    return {

        status: 'READY',

        ...metadata,

        zones,

        recommendedZones: bestChance === 0
            ? []
            : candidates
                .filter(z =>
                    z.freeTotal === bestAvailability
                )
                .map(z => z.zone)

    };

}


module.exports = {
    estimateHistorical
};