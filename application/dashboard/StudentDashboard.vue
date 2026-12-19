
<template>
  <div class="ss-student">

    <h1>SeatSense</h1>
    <p>Smart Campus Seat Finder</p>

    <div v-if="msg && msg.payload && msg.payload.seats">

      <!-- Statistics -->

      <div class="ss-stats">

        <div class="ss-stat">
          <span>Total Seats</span>
          <h2>{{ msg.payload.total }}</h2>
        </div>

        <div class="ss-stat">
          <span>Available</span>
          <h2 style="color:#16a34a">
            {{ msg.payload.available }}
          </h2>
        </div>

        <div class="ss-stat">
          <span>Occupied</span>
          <h2 style="color:#dc2626">
            {{ msg.payload.occupied }}
          </h2>
        </div>

        <div class="ss-stat">
          <span>Occupancy</span>
          <h2>{{ msg.payload.unknown === msg.payload.total ? 'N/A' : (msg.payload.unknown > 0 ? 'Min ' : '') + msg.payload.occupancy + '%' }}</h2>
        </div>

      </div>

      <p v-if="msg.payload.unknown > 0" class="ss-warning">
        {{ msg.payload.unknown }} seat(s) have unknown status.
      </p>

      <!-- Recommendation -->

      <div class="ss-recommend">
        Recommended: {{ msg.payload.recommendation }}
      </div>

      <!-- Live Seat Map -->

      <h2>Live Seat Map</h2>

      <select v-model="zoneFilter" class="ss-filter">
        <option value="All">All Zones</option>
        <option value="A">Zone A</option>
        <option value="B">Zone B</option>
      </select>

      <div class="ss-map">

        <button
          v-for="seat in filteredSeats"
          :key="seat.seatId"
          :class="['ss-seat', seat.status.toLowerCase(),
                   { 'ss-selected': selectedId === seat.seatId }]"
          @click="selectedId = seat.seatId">

          <div style="font-size:30px">🪑</div>
          <strong>{{ seat.seatId }}</strong>

          <small>
            Zone {{ Number(seat.seatId.slice(1)) <= 4 ? 'A' : 'B' }}
          </small>

          <small>{{ seat.status }}</small>

        </button>

      </div>

      <div class="ss-legend">
        <span>🟢 Available</span>
        <span>🔴 Occupied</span>
        <span>⚪ Unknown</span>
      </div>

      <div v-if="selectedSeat" class="ss-detail">
        Selected seat: {{ selectedSeat.seatId }}
        — {{ selectedSeat.status }}
      </div>

      <!-- Personal Seat Request -->

      <section class="ss-request">

        <h2>Find My Seat</h2>

        <p>
          Customize your seat preferences and receive
          personalized availability alerts.
        </p>

        <label>What are you looking for?</label>

        <select
          v-model="requestMode"
          @change="clearAlert"
          class="ss-filter">

          <option value="any">
            Any available seat
          </option>

          <option value="specific">
            A specific seat
          </option>

          <option value="group">
            Seats for me and my friends
          </option>

        </select>

        <!-- Specific Seat -->

        <div v-if="requestMode === 'specific'">

          <label>Preferred Seat</label>

          <select
            v-model="preferredSeat"
            @change="clearAlert"
            class="ss-filter">

            <option
              v-for="n in 8"
              :key="n"
              :value="'S'+n">

              Seat {{ 'S'+n }}

            </option>

          </select>

        </div>

        <!-- Preferred Zone -->

        <div v-else>

          <label>Preferred Zone</label>

          <select
            v-model="preferredZone"
            @change="clearAlert"
            class="ss-filter">

            <option value="All">Any Zone</option>
            <option value="A">Zone A</option>
            <option value="B">Zone B</option>

          </select>

        </div>

        <!-- Group Seats -->

        <div v-if="requestMode === 'group'">

          <label>Number of Seats</label>

          <select
            v-model.number="groupSize"
            @change="clearAlert"
            class="ss-filter">

            <option :value="2">2 Seats</option>
            <option :value="3">3 Seats</option>
            <option :value="4">4 Seats</option>

          </select>

          <label class="ss-checkbox">

            <input
              type="checkbox"
              v-model="adjacent"
              @change="clearAlert">

            Seats must be next to each other

          </label>

        </div>

        <!-- Notification Schedule -->

        <h3>Notification Schedule</h3>

        <div class="ss-time-grid">

          <div>

            <label>From</label>

            <input
              type="time"
              v-model="startTime"
              @change="clearAlert"
              class="ss-filter">

          </div>

          <div>

            <label>Until</label>

            <input
              type="time"
              v-model="endTime"
              @change="clearAlert"
              class="ss-filter">

          </div>

        </div>

        <label class="ss-checkbox">

          <input
            type="checkbox"
            v-model="notificationsEnabled"
            @change="clearAlert">

          Enable Personal Alerts

        </label>

        <!-- Current Matches -->

        <div
          v-if="currentMatches.length"
          class="ss-notice">

          <strong>Available Now</strong>

          <p>{{ formatMatches(currentMatches) }}</p>

        </div>

        <div v-else class="ss-warning">
          No seats currently match your request.
        </div>

        <!-- Personal Notifications -->
<div class="ss-detail">

  <h3>Email Subscription (Demo)</h3>
  <p>Demo only: use demo.student@example.invalid. Email previews appear in Node-RED Debug; no email is sent.</p>

  <label>Email Address</label>

  <input
    type="email"
    v-model="subscriptionEmail"
    placeholder="demo.student@example.invalid"
    class="ss-filter">

  <label class="ss-checkbox">

    <input
      type="checkbox"
      v-model="emailAlertsEnabled">

    Receive seat availability alerts by email

  </label>

  <button
    class="ss-save-button"
    @click="saveSubscription">

    Save My Subscription

  </button>

  <p v-if="subscriptionStatus">
    {{ subscriptionStatus }}
  </p>

</div>
        <h3>Notifications</h3>

        <div
          v-if="notificationsEnabled && alertMessage"
          class="ss-notice">

          🔔 {{ alertMessage }}

          <p><small>{{ alertTime }}</small></p>

        </div>

        <div
          v-if="notificationsEnabled && zoneAlertMessage"
          class="ss-alert">

          ⚠️ {{ zoneAlertMessage }}

          <p><small>{{ zoneAlertTime }}</small></p>

        </div>

        <p v-if="!notificationsEnabled">
          Personal alerts are disabled.
        </p>

        <p v-else-if="!alertMessage && !zoneAlertMessage">
          Waiting for matching seats during your selected hours.
        </p>

      </section>

    </div>

    <p v-else>Waiting for seat data...</p>

  </div>
</template>

<script>
export default {

  data() {
    return {

      zoneFilter: "All",
      selectedId: null,

      requestMode: "any",
      preferredSeat: "S1",
      preferredZone: "All",
      groupSize: 2,
      adjacent: true,

      startTime: "08:00",
      endTime: "18:00",

      notificationsEnabled: false,
      subscriptionEmail: "",
emailAlertsEnabled: false,
subscriptionStatus: "",

      alertMessage: "",
      alertTime: "",

      zoneAlertMessage: "",
      zoneAlertTime: ""

    };
  },

  computed: {

    filteredSeats() {

      let seats = this.msg?.payload?.seats || [];

      if (this.zoneFilter === "A") {

        return seats.filter(
          s => Number(s.seatId.slice(1)) <= 4
        );

      }

      if (this.zoneFilter === "B") {

        return seats.filter(
          s => Number(s.seatId.slice(1)) > 4
        );

      }

      return seats;

    },

    selectedSeat() {

      let seats = this.msg?.payload?.seats || [];

      return seats.find(
        s => s.seatId === this.selectedId
      );

    },

    currentMatches() {

      return this.findMatches(
        this.msg?.payload?.seats || []
      );

    }

  },

  watch: {

    msg(newMsg) {

      if (!this.notificationsEnabled) return;

      let payload = newMsg?.payload;

      if (!payload?.seats) return;

      let eventTime = payload.notificationAt;

      if (
        !eventTime ||
        !this.isWithinSchedule(eventTime)
      ) {
        return;
      }

      // Filter zone capacity alerts

      let targetZone = this.preferredZone;

      if (this.requestMode === "specific") {

        targetZone =
          Number(this.preferredSeat.slice(1)) <= 4
          ? "A" : "B";

      }

      let zoneAlerts = (payload.zoneAlerts || [])
        .filter(alert =>
          targetZone === "All" ||
          alert.startsWith("Zone " + targetZone)
        );

      if (zoneAlerts.length > 0) {

        this.zoneAlertMessage =
          zoneAlerts.join(" | ");

        this.zoneAlertTime =
          new Date(eventTime).toLocaleTimeString();

      }

      // Compare current and previous seat states

      let previous =
        payload.previousSeatStates || {};

      if (Object.keys(previous).length === 0) {
        return;
      }

      let previousSeats = payload.seats.map(s => ({

        seatId: s.seatId,
        status: previous[s.seatId] || "UNKNOWN"

      }));

      let oldMatches =
        this.findMatches(previousSeats);

      let newMatches =
        this.findMatches(payload.seats);

      let oldKeys = oldMatches.map(
        group => group.join(",")
      );

      let fresh = newMatches.filter(
        group => !oldKeys.includes(group.join(","))
      );

      if (fresh.length > 0) {

        this.alertMessage =
          "Seats matching your request are now available: "
          + this.formatMatches(fresh);

        this.alertTime =
          new Date(eventTime).toLocaleTimeString();

      }

    }

  },

  methods: {
    saveSubscription() {

    let email = this.subscriptionEmail
        .trim().toLowerCase();

    if (
        email !== "demo.student@example.invalid"
    ) {
        this.subscriptionStatus =
            "Use demo.student@example.invalid for this demo.";
        return;
    }

    if (!this.startTime || !this.endTime) {

        this.subscriptionStatus =
            "Please select your notification hours.";

        return;
    }

    this.send({

        topic: "subscription/save",

        payload: {

            email: email,

            request_mode: this.requestMode,

            preferred_seat: this.preferredSeat,

            preferred_zone: this.preferredZone,

            group_size: this.groupSize,

            adjacent: this.adjacent ? 1 : 0,

            start_time: this.startTime,

            end_time: this.endTime,

            timezone: Intl.DateTimeFormat()
                .resolvedOptions().timeZone,

            enabled: this.emailAlertsEnabled ? 1 : 0

        }

    });

    this.subscriptionStatus =
        "Subscription request submitted.";

},

    clearAlert() {

      this.alertMessage = "";
      this.alertTime = "";

      this.zoneAlertMessage = "";
      this.zoneAlertTime = "";

    },

    isWithinSchedule(timestamp) {

      if (!this.startTime || !this.endTime) {
        return false;
      }

      let minutes = time => {

        let [h,m] = time.split(":").map(Number);

        return h * 60 + m;

      };

      let now = new Date(timestamp);

      let current =
        now.getHours() * 60 + now.getMinutes();

      let start = minutes(this.startTime);

      let end = minutes(this.endTime);

      if (start === end) return true;

      if (start < end) {

        return current >= start && current < end;

      }

      return current >= start || current < end;

    },

    findMatches(seats) {

      let available = new Set(

        seats
          .filter(s => s.status === "AVAILABLE")
          .map(s => s.seatId)

      );

      let zones = {

        A: ["S1","S2","S3","S4"],

        B: ["S5","S6","S7","S8"]

      };

      let results = [];

      // Specific seat

      if (this.requestMode === "specific") {

        return available.has(this.preferredSeat)

          ? [[this.preferredSeat]]

          : [];

      }

      let selectedZones =

        this.preferredZone === "All"

        ? ["A","B"]

        : [this.preferredZone];

      for (let zone of selectedZones) {

        let ids = zones[zone];

        // Any available seat

        if (this.requestMode === "any") {

          for (let id of ids) {

            if (available.has(id)) {

              results.push([id]);

            }

          }

        }

        // Adjacent group seats

        else if (this.adjacent) {

          for (
            let i = 0;
            i <= ids.length - this.groupSize;
            i++
          ) {

            let group = ids.slice(
              i,
              i + this.groupSize
            );

            if (group.every(
              id => available.has(id)
            )) {

              results.push(group);

            }

          }

        }

        // Non-adjacent seats within the same zone

        else {

          let free = ids.filter(
            id => available.has(id)
          );

          let choose = (start, group) => {

            if (group.length === this.groupSize) {

              results.push([...group]);

              return;

            }

            for (let i=start; i<free.length; i++) {

              choose(i+1,[...group,free[i]]);

            }

          };

          choose(0, []);

        }

      }

      return results;

    },

    formatMatches(matches) {

      return matches
        .map(group => group.join(", "))
        .join(" | ");

    }

  }

};
</script>

<style>

.ss-student {
  padding:22px;
  background:#f5f8fc;
  color:#17243a;
  border-radius:16px;
  font-family:Arial,sans-serif;
  max-width:1200px;
  margin:0 auto;
}

.ss-student h1 {
  color:#173d62;
  font-size:32px;
}

.ss-student h2 {
  margin:16px 0;
}

.ss-stats {
  display:grid;
  grid-template-columns:repeat(2,minmax(0,1fr));
  gap:12px;
  margin:20px 0;
}

.ss-stat {
  background:white;
  border:1px solid #dbe4ec;
  padding:16px;
  border-radius:12px;
}

.ss-stat h2 {
  margin:8px 0;
  font-size:28px;
}

.ss-recommend {
  background:#d9f5e6;
  color:#166534;
  padding:15px;
  border-radius:10px;
  margin-bottom:24px;
  font-weight:bold;
}

.ss-map {
  display:grid;
  grid-template-columns:repeat(2,minmax(0,1fr));
  gap:12px;
  margin:16px 0;
}

.ss-seat {
  padding:15px;
  border-radius:12px;
  cursor:pointer;
  display:flex;
  flex-direction:column;
  align-items:center;
  gap:5px;
}

.ss-seat.available {
  background:#dcfce7;
  color:#166534;
  border:2px solid #22c55e;
}

.ss-seat.occupied {
  background:#fee2e2;
  color:#991b1b;
  border:2px solid #ef4444;
}

.ss-seat.unknown {
  background:#e5e7eb;
  color:#475569;
  border:2px solid #94a3b8;
}

.ss-seat.ss-selected {
  outline:3px solid #2563eb;
  outline-offset:2px;
}

.ss-legend {
  display:flex;
  flex-wrap:wrap;
  gap:15px;
  font-size:14px;
  margin:12px 0;
}

.ss-filter {
  background:white;
  color:#17243a;
  padding:12px;
  border:1px solid #cbd5e1;
  border-radius:8px;
  margin:8px 0 14px;
  width:100%;
  box-sizing:border-box;
}

.ss-notice,
.ss-alert,
.ss-detail,
.ss-warning {
  padding:12px;
  margin:10px 0;
  border-radius:8px;
}

.ss-notice {
  background:#dcfce7;
  color:#166534;
}

.ss-alert {
  background:#fee2e2;
  color:#991b1b;
}

.ss-detail {
  background:#e0edff;
}

.ss-warning {
  background:#fef3c7;
  color:#92400e;
}

.ss-request {
  margin-top:25px;
  background:white;
  border:1px solid #dbe4ec;
  padding:22px;
  border-radius:14px;
}

.ss-request h2 {
  color:#173d62;
}

.ss-request label {
  display:block;
  font-weight:600;
  margin-top:14px;
}

.ss-request h3 {
  margin:22px 0 8px;
}

.ss-checkbox {
  display:flex !important;
  gap:10px;
  align-items:center;
  margin:16px 0;
  cursor:pointer;
}

.ss-checkbox input {
  width:18px;
  height:18px;
  accent-color:#173d62;
}

.ss-time-grid {
  display:grid;
  grid-template-columns:repeat(2,minmax(0,1fr));
  gap:12px;
}

@media (min-width:768px) {

  .ss-stats {
    grid-template-columns:repeat(4,minmax(0,1fr));
  }

  .ss-map {
    grid-template-columns:repeat(4,minmax(0,1fr));
  }

}
.ss-save-button {
  background:#173d62;
  color:white;
  padding:14px 20px;
  border-radius:10px;
  border:none;
  width:100%;
  font-weight:bold;
  font-size:15px;
  cursor:pointer;
  margin:15px 0;
}

.ss-save-button:hover {
  background:#245783;
}
</style>
