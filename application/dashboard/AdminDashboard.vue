
<template>

  <div class="sa-admin">

    <header class="sa-header">

      <h1>SeatSense Admin Dashboard</h1>
      <p>Campus Space Utilization & Analytics</p>

      <small v-if="msg?.payload?.updatedAt">
        Last updated:
        {{ formatTime(msg.payload.updatedAt) }}
      </small>

    </header>

    <div v-if="summary">

      <!-- Historical KPIs -->

      <h2>Historical Overview</h2>
      <p>Occupancy statistics use {{ summary.complete_snapshots }}
        complete snapshots out of {{ summary.total_snapshots }} total.
        Each complete snapshot has equal weight.</p>

      <div class="sa-grid">

        <div class="sa-card">
          <span>Total Records</span>
          <strong>{{ summary.total_records }}</strong>
        </div>

        <div class="sa-card">
          <span>Total Snapshots</span>
          <strong>{{ summary.total_snapshots }}</strong>
        </div>

        <div class="sa-card">
          <span>Average Occupancy</span>
          <strong>{{ percent(summary.average_occupancy) }}</strong>
        </div>

        <div class="sa-card">
          <span>Peak Occupancy</span>
          <strong style="color:#dc2626">
            {{ percent(summary.highest_occupancy) }}
          </strong>
        </div>

        <div class="sa-card">
          <span>Lowest Occupancy</span>
          <strong style="color:#16a34a">
            {{ percent(summary.lowest_occupancy) }}
          </strong>
        </div>

        <div class="sa-card">
          <span>Peak Sampled Hour</span>
          <strong>
            {{ summary.peak_hour != null
               ? summary.peak_hour + ':00'
               : 'N/A' }}
          </strong>
          <small>
            {{ percent(summary.peak_hour_occupancy) }}
            average occupancy
          </small>
        </div>

      </div>

      <!-- Latest Recorded State -->

      <section v-if="latest" class="sa-panel">

        <h2>Latest Recorded Occupancy</h2>
        <p v-if="latest.unknown === 8">
          No data: all seats have unknown status.
        </p>
        <p v-else-if="latest.unknown > 0">
          Partial data: {{ latest.unknown }} seats are unknown.
        </p>

        <div class="sa-grid">

          <div class="sa-card">
            <span>Available</span>
            <strong style="color:#16a34a">
              {{ latest.available }}
            </strong>
          </div>

          <div class="sa-card">
            <span>Occupied</span>
            <strong style="color:#dc2626">
              {{ latest.occupied }}
            </strong>
          </div>

          <div class="sa-card">
            <span>Unknown</span>
            <strong style="color:#64748b">
              {{ latest.unknown }}
            </strong>
          </div>

        </div>

      </section>

      <!-- Occupancy Chart -->

      <section class="sa-panel">

        <h2>Occupancy Trend</h2>

        <p>Last 30 recorded snapshots</p>
        <small>Blue: complete data. Amber: confirmed minimum
          occupancy. No data: all seats unknown.</small>

        <div v-if="trend.length" class="sa-chart">

          <div
            v-for="item in trend"
            :key="item.snapshot_id"
            class="sa-column">

            <strong>{{ item.occupancy == null ? 'No data' : (item.unknown > 0 ? 'Min ' : '') + percent(item.occupancy) }}</strong>

            <div class="sa-bar-track">

              <div
                v-if="item.occupancy != null" class="sa-bar"
                :style="{
                  height: item.occupancy + '%', background: item.unknown > 0 ? '#d97706' : '#2563eb'
                }"
                :title="percent(item.occupancy)">
              </div>

            </div>

            <small>
              {{ formatTime(item.event_time) }}
            </small>

          </div>

        </div>

        <p v-else>No historical readings.</p>

      </section>

      <!-- Zone Comparison -->

      <section v-if="latest" class="sa-panel">

        <h2>Zone Comparison</h2>

        <div class="sa-zone">

          <strong>Zone A</strong>

          <span>
            {{ latest.zone_a_occupied }} / 4 occupied | {{ latest.zone_a_unknown }} unknown
          </span>

          <div class="sa-progress">

            <div
              :style="{
                width: latest.zone_a_occupied / 4 * 100 + '%'
              }">
            </div>

          </div>

        </div>

        <div class="sa-zone">

          <strong>Zone B</strong>

          <span>
            {{ latest.zone_b_occupied }} / 4 occupied | {{ latest.zone_b_unknown }} unknown
          </span>

          <div class="sa-progress">

            <div
              :style="{
                width: latest.zone_b_occupied / 4 * 100 + '%'
              }">
            </div>

          </div>

        </div>

      </section>

      <!-- Seat Duration Statistics -->

      <section class="sa-panel">

        <h2>Seat Usage Duration</h2>

        <p>Estimated duration based on recorded intervals.</p>

        <div class="sa-table-container">

          <table class="sa-table">

            <thead>

              <tr>
                <th>Seat</th>
                <th>Zone</th>
                <th>Occupied (s)</th>
                <th>Available (s)</th>
              </tr>

            </thead>

            <tbody>

              <tr
                v-for="seat in duration"
                :key="seat.seat_id">

                <td>{{ seat.seat_id }}</td>

                <td>Zone {{ seat.zone }}</td>

                <td style="color:#dc2626">
                  {{ seat.occupied_seconds }}
                </td>

                <td style="color:#16a34a">
                  {{ seat.available_seconds }}
                </td>

              </tr>

            </tbody>

          </table>

        </div>

        <small>
          Gaps longer than 120 seconds and intervals
          after the last reading are excluded.
        </small>

      </section>

    </div>

    <p v-else>Waiting for historical analytics...</p>

  </div>

</template>

<script>

export default {

  computed: {

    summary() {
      return this.msg?.payload?.summary || null;
    },

    duration() {
      return this.msg?.payload?.duration || [];
    },

    trend() {
      return this.msg?.payload?.trend || [];
    },

    latest() {
      return this.trend.length
        ? this.trend[this.trend.length - 1]
        : null;
    }

  },

  methods: {

    formatTime(timestamp) {

      return new Date(timestamp)
        .toLocaleTimeString();

    },

    percent(value) {

      if (value === null || value === undefined) {
        return "N/A";
      }

      return Number(value).toFixed(1) + "%";

    }

  }

};

</script>

<style>

.sa-admin {
  max-width:1300px;
  margin:0 auto;
  padding:24px;
  background:#f1f5f9;
  color:#17243a;
  font-family:Arial,sans-serif;
  border-radius:16px;
}

.sa-header {
  padding:24px;
  background:#173d62;
  color:white;
  border-radius:14px;
  margin-bottom:25px;
}

.sa-header h1 {
  font-size:28px;
  margin-bottom:8px;
}

.sa-admin h2 {
  margin:18px 0;
  color:#173d62;
}

.sa-grid {
  display:grid;
  grid-template-columns:repeat(2,minmax(0,1fr));
  gap:14px;
  margin:15px 0;
}

.sa-card {
  padding:20px;
  border-radius:12px;
  background:white;
  border:1px solid #dbe4ec;
}

.sa-card strong {
  display:block;
  font-size:28px;
  margin:12px 0;
}

.sa-card span,
.sa-card small {
  color:#64748b;
}

.sa-panel {
  background:white;
  border:1px solid #dbe4ec;
  padding:22px;
  border-radius:14px;
  margin:20px 0;
}

.sa-chart {
  display:flex;
  align-items:flex-end;
  gap:16px;
  overflow-x:auto;
  padding:20px 0;
}

.sa-column {
  flex:1;
  min-width:85px;
  text-align:center;
}

.sa-bar-track {
  height:180px;
  background:#edf2f7;
  display:flex;
  align-items:flex-end;
  border-radius:7px;
  margin:12px 0;
}

.sa-bar {
  width:100%;
  background:#2563eb;
  border-radius:6px 6px 0 0;
}

.sa-zone {
  margin:20px 0;
}

.sa-zone span {
  float:right;
}

.sa-progress {
  height:14px;
  background:#e2e8f0;
  border-radius:10px;
  overflow:hidden;
  margin-top:12px;
}

.sa-progress div {
  background:#ef4444;
  height:100%;
  border-radius:10px;
}

.sa-table-container {
  overflow-x:auto;
}

.sa-table {
  border-collapse:collapse;
  width:100%;
  margin:16px 0;
}

.sa-table th {
  background:#173d62;
  color:white;
  text-align:left;
}

.sa-table td,
.sa-table th {
  padding:13px;
  border-bottom:1px solid #e2e8f0;
}

.sa-table tbody tr:nth-child(even) {
  background:#f8fafc;
}

@media (min-width:768px) {

  .sa-grid {
    grid-template-columns:repeat(3,minmax(0,1fr));
  }

}

</style>
