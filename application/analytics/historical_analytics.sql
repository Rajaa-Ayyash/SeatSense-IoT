-- SeatSense | Student 3 | Historical analytics
-- Source: application/automation/SeatSense_Student3_Team_Flows.json
-- SQLite read-only reference queries extracted from Node-RED Function nodes.
-- Prerequisite: Initialize Seat History in the imported application.
-- The application already contains these queries. Importing the main flows is sufficient;
-- this SQL file is for documentation, inspection, and optional execution against local SQLite.
-- No student data or credentials are included.

-- 1. Historical occupancy statistics and peak sampled hour
-- Node: Calculate Historical Statistics
-- Each snapshot has equal weight. Peak hour uses the runtime local timezone. UNKNOWN does not count as occupied.
WITH snapshots AS (

    SELECT
        snapshot_id,
        MAX(recorded_at) AS event_time,
        COUNT(*) AS total_seats,

        SUM(
            CASE WHEN status = 'OCCUPIED'
            THEN 1 ELSE 0 END
        ) AS occupied,

        SUM(
            CASE WHEN status = 'AVAILABLE'
            THEN 1 ELSE 0 END
        ) AS available,

        SUM(
            CASE WHEN status = 'UNKNOWN'
            THEN 1 ELSE 0 END
        ) AS unknown,

        100.0 * SUM(
            CASE WHEN status = 'OCCUPIED'
            THEN 1 ELSE 0 END
        ) / COUNT(*) AS occupancy

    FROM seat_history

    GROUP BY snapshot_id

),

hourly AS (

    SELECT

        strftime(
            '%H',
            event_time / 1000,
            'unixepoch',
            'localtime'
        ) AS hour,

        AVG(occupancy) AS avg_occupancy

    FROM snapshots

    GROUP BY hour

)

SELECT

    (SELECT COUNT(*)
     FROM seat_history) AS total_records,

    COUNT(*) AS total_snapshots,

    ROUND(AVG(occupancy), 2)
        AS average_occupancy,

    ROUND(MAX(occupancy), 2)
        AS highest_occupancy,

    ROUND(MIN(occupancy), 2)
        AS lowest_occupancy,

    (SELECT hour
     FROM hourly
     ORDER BY avg_occupancy DESC, hour
     LIMIT 1) AS peak_hour,

    (SELECT ROUND(avg_occupancy, 2)
     FROM hourly
     ORDER BY avg_occupancy DESC, hour
     LIMIT 1) AS peak_hour_occupancy

FROM snapshots;

-- 2. Estimated occupied and available duration per seat
-- Node: Calculate Usage Duration
-- LEAD finds the next sample. Exclude intervals over 120 seconds and the interval after the last reading. Durations are estimates in seconds.
WITH history AS (

    SELECT
        seat_id,
        zone,
        status,
        recorded_at,

        LEAD(recorded_at) OVER (
            PARTITION BY seat_id
            ORDER BY recorded_at, id
        ) AS next_time

    FROM seat_history

)

SELECT

    seat_id,
    zone,

    ROUND(SUM(
        CASE
            WHEN status = 'OCCUPIED'
            AND next_time - recorded_at
                BETWEEN 0 AND 120000

            THEN next_time - recorded_at

            ELSE 0
        END
    ) / 1000.0, 2) AS occupied_seconds,

    ROUND(SUM(
        CASE
            WHEN status = 'AVAILABLE'
            AND next_time - recorded_at
                BETWEEN 0 AND 120000

            THEN next_time - recorded_at

            ELSE 0
        END
    ) / 1000.0, 2) AS available_seconds

FROM history

GROUP BY seat_id, zone

ORDER BY seat_id;

-- 3. Occupancy trend and zone comparison
-- Node: Calculate Occupancy Trend
-- Returns the latest 30 snapshots in chronological order, including counts and occupancy by zone.
SELECT *

FROM (

    SELECT

        snapshot_id,

        MAX(recorded_at) AS event_time,

        SUM(CASE
            WHEN status = 'OCCUPIED'
            THEN 1 ELSE 0
        END) AS occupied,

        SUM(CASE
            WHEN status = 'AVAILABLE'
            THEN 1 ELSE 0
        END) AS available,

        SUM(CASE
            WHEN status = 'UNKNOWN'
            THEN 1 ELSE 0
        END) AS unknown,

        ROUND(
            100.0 * SUM(CASE
                WHEN status = 'OCCUPIED'
                THEN 1 ELSE 0
            END) / COUNT(*), 2
        ) AS occupancy,

        SUM(CASE
            WHEN zone = 'A'
            AND status = 'OCCUPIED'
            THEN 1 ELSE 0
        END) AS zone_a_occupied,

        SUM(CASE
            WHEN zone = 'B'
            AND status = 'OCCUPIED'
            THEN 1 ELSE 0
        END) AS zone_b_occupied

    FROM seat_history

    GROUP BY snapshot_id

    ORDER BY event_time DESC

    LIMIT 30

)

ORDER BY event_time ASC;
