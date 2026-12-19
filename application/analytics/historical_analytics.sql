-- SeatSense historical analytics
-- Historical KPIs use complete snapshots only.
-- Partial trend values represent confirmed minimum occupancy.

WITH counts AS (
    SELECT snapshot_id,
           MAX(recorded_at) AS event_time,
           COUNT(*) AS total_seats,
           SUM(status = 'OCCUPIED') AS occupied,
           SUM(status = 'AVAILABLE') AS available
    FROM seat_history
    GROUP BY snapshot_id
),
snapshots AS (
    SELECT *,
           CASE WHEN total_seats = 8
                AND occupied + available = 8
                THEN 100.0 * occupied / 8
           END AS occupancy
    FROM counts
),
hourly AS (
    SELECT strftime('%H', event_time / 1000,
                    'unixepoch', 'localtime') AS hour,
           AVG(occupancy) AS avg_occupancy
    FROM snapshots
    WHERE occupancy IS NOT NULL
    GROUP BY hour
)
SELECT
    (SELECT COUNT(*) FROM seat_history) AS total_records,
    COUNT(*) AS total_snapshots,
    ROUND(AVG(occupancy), 2) AS average_occupancy,
    ROUND(MAX(occupancy), 2) AS highest_occupancy,
    ROUND(MIN(occupancy), 2) AS lowest_occupancy,
    (SELECT hour FROM hourly
     ORDER BY avg_occupancy DESC, hour
     LIMIT 1) AS peak_hour,
    (SELECT ROUND(avg_occupancy, 2) FROM hourly
     ORDER BY avg_occupancy DESC, hour
     LIMIT 1) AS peak_hour_occupancy,
    COUNT(occupancy) AS complete_snapshots
FROM snapshots;

-- Estimated usage duration per seat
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

-- Latest 30 snapshots
SELECT * FROM (
    SELECT snapshot_id,
           MAX(recorded_at) AS event_time,
           SUM(status = 'OCCUPIED') AS occupied,
           SUM(status = 'AVAILABLE') AS available,
           8 - SUM(status IN ('OCCUPIED', 'AVAILABLE')) AS unknown,
           CASE WHEN SUM(status IN ('OCCUPIED', 'AVAILABLE')) > 0
                THEN ROUND(100.0 * SUM(status = 'OCCUPIED') / 8, 2)
           END AS occupancy,
           SUM(zone = 'A' AND status = 'OCCUPIED') AS zone_a_occupied,
           SUM(zone = 'B' AND status = 'OCCUPIED') AS zone_b_occupied,
           4 - SUM(zone = 'A' AND status IN ('OCCUPIED', 'AVAILABLE')) AS zone_a_unknown,
           4 - SUM(zone = 'B' AND status IN ('OCCUPIED', 'AVAILABLE')) AS zone_b_unknown,
           MAX(id) AS latest_id
    FROM seat_history
    GROUP BY snapshot_id
    ORDER BY event_time DESC, latest_id DESC
    LIMIT 30
)
ORDER BY event_time ASC, latest_id ASC;
