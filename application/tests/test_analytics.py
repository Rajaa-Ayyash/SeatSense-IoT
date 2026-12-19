"""SeatSense: isolated SQLite tests. No live database is touched.
Run from repo root: python application/tests/test_analytics.py
Optional argument: path to the application flow JSON.
"""
import json
import re
import sqlite3
import sys
from pathlib import Path

source = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent / 'automation' / 'SeatSense_Flows.json'
nodes = {n.get('name'): n for n in json.loads(source.read_text(encoding='utf-8'))}
def query(name):
    return re.search(r'msg\.topic\s*=\s*`(.*?)`', nodes[name]['func'], re.S).group(1).strip()

with sqlite3.connect(':memory:') as db:
    for name in ['Create Subscription Table', 'Create History Table']:
        db.execute(query(name))
    tables = {r[0] for r in db.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")}
    assert tables == {'seat_history', 'subscriptions'}
    print('PASS: database initialization')
    params = json.loads(nodes['Test Student Subscription']['payload'])
    params['now'] = 1000000
    params['email'] = 'demo.student@example.invalid'
    assert len(db.execute(nodes['Save Subscription']['sql'], params).fetchall()) == 1
    params['group_size'] = 2
    db.execute(nodes['Save Subscription']['sql'], params)
    assert db.execute('SELECT COUNT(*), group_size FROM subscriptions').fetchone() == (1, 2)
    print('PASS: subscription insert and update')
    for i, name in enumerate(['Test 8 Seats','Test Seat 2 Released','Test Zone A Full']):
        seats = json.loads(nodes[name]['payload'])
        for s in seats:
            s['zone'] = 'A' if int(s['seatId'][1:]) <= 4 else 'B'
        args = {'snapshot_id': f'snap-{i}', 'recorded_at': 1000000 + i*10000, 'seats': json.dumps(seats)}
        assert len(db.execute(nodes['Save Seat History']['sql'], args).fetchall()) == 8
        assert len(db.execute(nodes['Save Seat History']['sql'], args).fetchall()) == 0
    print('PASS: 8 records per snapshot; duplicate snapshot ignored')
    summary = db.execute(query('Calculate Historical Statistics')).fetchone()
    assert summary[:5] == (24, 3, 54.17, 75.0, 37.5)
    print('PASS: historical summary (24 records, 3 snapshots, average 54.17%)')
    durations = db.execute(query('Calculate Usage Duration')).fetchall()
    assert len(durations) == 8
    assert all(row[2]+row[3] == 20 for row in durations)
    print('PASS: per-seat usage duration')
    trend = db.execute(query('Calculate Occupancy Trend')).fetchall()
    assert len(trend) == 3
    assert [row[5] for row in trend] == [50.0, 37.5, 75.0]
    assert trend[-1][6:8] == (4,2)
    print('PASS: trend and final zone occupancy')

    db.executemany(
        "INSERT INTO seat_history (snapshot_id, seat_id, zone, status, recorded_at) VALUES (?, ?, ?, ?, ?)",
        [
            ('partial', f'S{i+1}', 'A' if i < 4 else 'B', status, 1030000)
            for i, status in enumerate(['OCCUPIED'] * 3 + ['AVAILABLE'] * 3 + ['UNKNOWN'] * 2)
        ]
    )

    db.executemany(
        "INSERT INTO seat_history (snapshot_id, seat_id, zone, status, recorded_at) VALUES (?, ?, ?, ?, ?)",
        [
            ('offline', f'S{i+1}', 'A' if i < 4 else 'B', 'UNKNOWN', 1040000)
            for i in range(8)
        ]
    )

    summary = db.execute(query('Calculate Historical Statistics')).fetchone()
    assert summary[:5] == (40, 5, 54.17, 75.0, 37.5)
    assert summary[7] == 3
    print('PASS: incomplete snapshots excluded from historical KPIs')

    trend = db.execute(query('Calculate Occupancy Trend')).fetchall()
    assert trend[-2][5] == 37.5
    assert trend[-1][5] is None
    assert trend[-1][8:10] == (4, 4)
    print('PASS: partial occupancy and offline state')

    db.executemany(
        "INSERT INTO seat_history (snapshot_id, seat_id, zone, status, recorded_at) VALUES (?, ?, ?, ?, ?)",
        [
            ('empty-room', f'S{i+1}', 'A' if i < 4 else 'B', 'AVAILABLE', 1050000)
            for i in range(8)
        ]
    )

    summary = db.execute(query('Calculate Historical Statistics')).fetchone()
    assert summary[4] == 0.0
    assert summary[7] == 4
    print('PASS: fully available seats produce true zero occupancy')

print('\n9 SQLite tests passed.')
