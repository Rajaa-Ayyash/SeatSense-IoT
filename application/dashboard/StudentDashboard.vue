<template>
  <main class="ss2">
    <header class="ss2-hero">
      <div>
        <div class="ss2-brand"><span class="ss2-symbol">S</span> SeatSense</div>
        <h1>Find your study space.</h1>
        <p>Check live availability across campus and find a seat that works for you.</p>
      </div>
      <div class="ss2-live" v-if="msg?.payload?.seats">
        <span :class="['ss2-dot', msg.payload.unknown === msg.payload.total ? 'ss2-muted-dot' : '']"></span>
        {{ msg.payload.unknown === msg.payload.total ? 'Awaiting sensors' : msg.payload.unknown > 0 ? 'Partial coverage' : 'All seats reporting' }}
      </div>
    </header>
    <div v-if="msg?.payload?.seats">
      <section class="ss2-metrics" aria-label="Seat statistics">
        <div class="ss2-metric"><span>Total seats</span><strong>{{ msg.payload.total }}</strong><small>Across 2 zones</small></div>
        <div class="ss2-metric ss2-free"><span>Available</span><strong>{{ msg.payload.available }}</strong><small>Confirmed free seats</small></div>
        <div class="ss2-metric ss2-busy"><span>Occupied</span><strong>{{ msg.payload.occupied }}</strong><small>Confirmed in use</small></div>
        <div class="ss2-metric"><span>Occupancy</span><strong>{{ msg.payload.unknown === msg.payload.total ? 'N/A' : (msg.payload.unknown > 0 ? '≥ ' : '') + msg.payload.occupancy + '%' }}</strong><small>{{ msg.payload.unknown ? msg.payload.unknown + ' unknown' : 'All seats reporting' }}</small></div>
      </section>
      <div v-if="msg.payload.unknown" class="ss2-warning" role="status">{{ msg.payload.unknown }} seat(s) have no confirmed reading. Unknown seats are excluded from recommendations.</div>
      <div class="ss2-layout">
        <section class="ss2-panel">
          <div class="ss2-sectionhead"><div><h2>Live seat map</h2><p>Select a seat to see its status.</p></div></div>
          <div class="ss2-tabs" aria-label="Filter by zone">
            <button v-for="z in ['All','A','B']" :key="z" type="button" :aria-pressed="zoneFilter === z" :class="{active:zoneFilter === z}" @click="zoneFilter = z">{{ z === 'All' ? 'All zones' : 'Zone ' + z }}</button>
          </div>
          <section v-for="z in ['A','B'].filter(z => zoneFilter === 'All' || zoneFilter === z)" :key="z" class="ss2-zone">
            <div class="ss2-zonehead"><h3>Zone {{ z }}</h3><span>{{ filteredSeats.filter(s => (Number(s.seatId.slice(1)) <= 4 ? 'A' : 'B') === z && s.status === 'AVAILABLE').length }} available</span></div>
            <div class="ss2-desk">
              <button v-for="seat in filteredSeats.filter(s => (Number(s.seatId.slice(1)) <= 4 ? 'A' : 'B') === z)" :key="seat.seatId" type="button" :class="['ss2-seat',seat.status.toLowerCase(),{selected:selectedId === seat.seatId}]" :aria-pressed="selectedId === seat.seatId" @click="selectedId=seat.seatId">
                <span class="ss2-chair" aria-hidden="true">▣</span>
                <strong>{{ seat.seatId }}</strong><small>{{ seat.status === 'AVAILABLE' ? 'Available' : seat.status === 'OCCUPIED' ? 'Occupied' : 'Unknown' }}</small>
              </button>
            </div>
          </section>
          <div class="ss2-legend"><span><i class="ss2-key available"></i>Available</span><span><i class="ss2-key occupied"></i>Occupied</span><span><i class="ss2-key unknown"></i>Unknown</span></div>
          <div v-if="selectedSeat" class="ss2-selection">
            <div><strong>Seat {{ selectedSeat.seatId }}</strong><small>{{ selectedSeat.status }}</small></div>
            <button type="button" @click="requestMode='specific';preferredSeat=selectedSeat.seatId;clearAlert()">Watch this seat</button>
          </div>
          <div class="ss2-recommend"><span>Recommended zone</span><strong>{{ msg.payload.recommendation }}</strong></div>
        </section>
        <section class="ss2-panel ss2-request">
          <div class="ss2-sectionhead"><div><h2>Find my seat</h2><p>Choose your preferences for personalized alerts.</p></div></div>
          <label for="ss2-mode">I'm looking for</label>
          <select id="ss2-mode" v-model="requestMode" @change="clearAlert"><option value="any">Any available seat</option><option value="specific">A specific seat</option><option value="group">Seats for my group</option></select>
          <div v-if="requestMode === 'specific'">
            <label for="ss2-seat">Preferred seat</label><select id="ss2-seat" v-model="preferredSeat" @change="clearAlert"><option v-for="n in 8" :key="n" :value="'S'+n">Seat S{{ n }}</option></select>
          </div>
          <div v-else>
            <label for="ss2-zone">Preferred zone</label><select id="ss2-zone" v-model="preferredZone" @change="clearAlert"><option value="All">Any zone</option><option value="A">Zone A</option><option value="B">Zone B</option></select>
          </div>
          <div v-if="requestMode === 'group'">
            <label for="ss2-size">Group size</label><select id="ss2-size" v-model.number="groupSize" @change="clearAlert"><option :value="2">2 seats</option><option :value="3">3 seats</option><option :value="4">4 seats</option></select>
            <label class="ss2-check"><input type="checkbox" v-model="adjacent" @change="clearAlert"> Seats must be next to each other</label>
          </div>
          <div :class="['ss2-match',currentMatches.length ? 'found' : '']"><strong>{{ currentMatches.length ? 'Matching seats available' : 'No matching seats yet' }}</strong><span v-if="currentMatches.length">{{ formatMatches(currentMatches) }}</span></div>
          <div class="ss2-rule"></div>
          <h3>Notification schedule</h3>
          <div class="ss2-time"><div><label for="ss2-from">From</label><input id="ss2-from" type="time" v-model="startTime" @change="clearAlert"></div><div><label for="ss2-until">Until</label><input id="ss2-until" type="time" v-model="endTime" @change="clearAlert"></div></div>
          <label class="ss2-check"><input type="checkbox" v-model="notificationsEnabled" @change="clearAlert"> Enable in-app alerts</label>
          <div class="ss2-rule"></div>
          <h3>Email alerts <span class="ss2-demo">Demo</span></h3>
          <p class="ss2-help">Email delivery is disabled in this shared build. Use the demo address to test subscriptions.</p>
          <label for="ss2-email">Email address</label><input id="ss2-email" type="email" v-model="subscriptionEmail" placeholder="demo.student@example.invalid">
          <label class="ss2-check"><input type="checkbox" v-model="emailAlertsEnabled"> Receive seat availability emails</label>
          <button class="ss2-primary" type="button" @click="saveSubscription">Save my subscription</button>
          <p v-if="subscriptionStatus" class="ss2-help" role="status">{{ subscriptionStatus }}</p>
          <div class="ss2-rule"></div>
          <h3>Notifications</h3>
          <div v-if="notificationsEnabled && alertMessage" class="ss2-match found" role="status"><strong>{{ alertMessage }}</strong><small>{{ alertTime }}</small></div>
          <div v-if="notificationsEnabled && zoneAlertMessage" class="ss2-warning" role="status">{{ zoneAlertMessage }} <small>{{ zoneAlertTime }}</small></div>
          <p class="ss2-help" v-if="!notificationsEnabled">In-app alerts are disabled.</p>
          <p class="ss2-help" v-else-if="!alertMessage && !zoneAlertMessage">Waiting for matching seats during your selected hours.</p>
        </section>
      </div>
      <footer class="ss2-footer">SeatSense · Availability is live; seats are not reserved.</footer>
    </div>
    <div v-else class="ss2-panel ss2-wait">Waiting for seat data…</div>
  </main>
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
</script><style>
.ss2{--ink:#142a39;--muted:#5e7280;--line:#dce6eb;--teal:#087f79;--green:#087a54;--red:#b43f45;max-width:1320px;margin:0 auto;padding:22px;background:#f3f7f8;color:var(--ink);font-family:Inter,"Segoe UI",Arial,sans-serif;border-radius:18px;line-height:1.5}
.ss2,.ss2 *{box-sizing:border-box}.ss2 h1,.ss2 h2,.ss2 h3,.ss2 p{margin:0}.ss2 button,.ss2 input,.ss2 select{font:inherit}.ss2 button{cursor:pointer}.ss2 button:focus-visible,.ss2 input:focus-visible,.ss2 select:focus-visible{outline:3px solid #2fa9a0;outline-offset:2px}
.ss2-hero{background:#142f42;color:#fff;border-radius:18px;padding:30px 32px;display:flex;justify-content:space-between;align-items:flex-start;gap:16px}
.ss2-brand{font-weight:700;font-size:18px;display:flex;align-items:center;gap:10px;color:#e1f7f3;letter-spacing:.02em}.ss2-symbol{display:grid;place-items:center;background:#78dbca;color:#143b43;border-radius:9px;width:30px;height:30px;font-weight:900}
.ss2-hero h1{font-size:clamp(25px,3.6vw,38px);line-height:1.17;margin:17px 0 8px;letter-spacing:-.04em;font-weight:750}.ss2-hero p{color:#c4d9e3;font-size:14px;max-width:480px}.ss2-live{display:flex;gap:8px;align-items:center;background:#254556;border:1px solid #416071;border-radius:20px;padding:7px 12px;font-size:12px;white-space:nowrap}.ss2-dot{width:9px;height:9px;border-radius:50%;background:#84e2bb}.ss2-muted-dot{background:#a5b2bf}
.ss2-metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:13px;margin:18px 0}.ss2-metric{border:1px solid var(--line);background:#fff;border-radius:13px;padding:17px 18px;display:flex;flex-direction:column;gap:3px;min-width:0}.ss2-metric span{font-size:13px;font-weight:600;color:var(--muted)}.ss2-metric strong{font-size:clamp(23px,3vw,33px);font-weight:760;letter-spacing:-.04em;line-height:1.25;overflow-wrap:anywhere}.ss2-metric small{color:var(--muted);font-size:11px}.ss2-free strong{color:var(--green)}.ss2-busy strong{color:var(--red)}
.ss2-warning{background:#fff6df;color:#775112;border:1px solid #f0dfab;border-radius:10px;padding:11px 14px;font-size:13px;margin:0 0 15px}.ss2-layout{display:grid;grid-template-columns:minmax(0,1.45fr) minmax(0,1fr);gap:16px;align-items:start}.ss2-panel{background:white;border:1px solid var(--line);border-radius:16px;padding:21px;min-width:0}.ss2-sectionhead{margin-bottom:17px}.ss2-sectionhead h2{font-size:21px;font-weight:750;letter-spacing:-.025em}.ss2-sectionhead p,.ss2-help{color:var(--muted);font-size:13px;margin-top:4px}.ss2-tabs{display:flex;gap:5px;padding:4px;background:#edf3f4;border-radius:10px;margin-bottom:20px}.ss2-tabs button{flex:1;border:0;border-radius:7px;background:transparent;color:#536873;font-weight:600;padding:8px 5px;font-size:13px}.ss2-tabs button.active{background:white;color:var(--teal);box-shadow:0 1px 4px #1537411a}
.ss2-zone{background:#f5f8f9;border:1px solid #e3ebee;border-radius:12px;padding:14px;margin:12px 0}.ss2-zonehead{display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:12px}.ss2-zonehead h3{font-size:15px;font-weight:700}.ss2-zonehead span{font-size:12px;font-weight:650;color:var(--green)}.ss2-desk{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;border-top:5px solid #d8e3e8;padding-top:10px}
.ss2-seat{border:1px solid;border-radius:10px;min-width:0;min-height:92px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;transition:transform .15s,box-shadow .15s;padding:8px 2px}.ss2-seat:hover{transform:translateY(-2px)}.ss2-seat.selected{outline:3px solid #1d6379;outline-offset:2px}.ss2-seat strong{font-size:17px}.ss2-seat small{font-size:10px;white-space:nowrap}.ss2-chair{display:grid;place-items:center;font-size:18px;width:25px;height:23px;border:1px solid currentColor;border-radius:6px 6px 3px 3px;line-height:1}.ss2-seat.available,.ss2-key.available{background:#e0f5eb;color:#076944;border-color:#88cdb1}.ss2-seat.occupied,.ss2-key.occupied{background:#fce8e8;color:#a02d37;border-color:#e7a2a7}.ss2-seat.unknown,.ss2-key.unknown{background:#e9edf1;color:#586676;border-color:#bdc8d2}.ss2-legend{display:flex;gap:13px;flex-wrap:wrap;margin:18px 0;font-size:12px;color:var(--muted)}.ss2-legend span{display:flex;gap:6px;align-items:center}.ss2-key{display:inline-block;width:11px;height:11px;border:1px solid;border-radius:3px}
.ss2-selection{border:1px solid var(--line);border-radius:10px;padding:12px;display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px}.ss2-selection small{display:block;color:var(--muted);font-size:11px}.ss2-selection button{border:1px solid #a1c8c6;background:white;color:var(--teal);border-radius:8px;padding:7px 10px;font-size:12px;font-weight:700}.ss2-recommend{background:#e6f4f1;border:1px solid #c5e4dd;border-radius:11px;padding:14px;display:flex;flex-direction:column;gap:3px;color:#155b56}.ss2-recommend span{font-size:12px}.ss2-recommend strong{font-size:17px}
.ss2-request h3{font-size:15px;font-weight:700;margin-bottom:8px}.ss2-request label:not(.ss2-check){font-size:12px;font-weight:650;color:#465d6a;display:block;margin:12px 0 5px}.ss2-request input:not([type=checkbox]),.ss2-request select{width:100%;border:1px solid #cbd9de;border-radius:8px;background:#fff;color:var(--ink);padding:10px 11px;min-height:42px;font-size:14px;min-width:0}.ss2-check{display:flex;align-items:flex-start;gap:9px;font-size:13px;margin:15px 0;color:var(--ink);cursor:pointer}.ss2-check input{accent-color:var(--teal);width:17px;height:17px;flex-shrink:0;margin:2px 0}.ss2-time{display:grid;grid-template-columns:1fr 1fr;gap:10px}.ss2-time>div{min-width:0}.ss2-match{border:1px solid #dbe5e9;border-radius:9px;padding:10px 12px;background:#f3f6f8;font-size:13px;color:#536873;display:flex;flex-direction:column;gap:4px;margin:13px 0;overflow-wrap:anywhere}.ss2-match.found{background:#e6f7ee;border-color:#bee4cf;color:#176444}.ss2-rule{height:1px;background:var(--line);margin:19px 0}.ss2-demo{font-size:10px;background:#ecf1f5;color:#536873;padding:3px 6px;border-radius:5px;margin-left:5px}.ss2-primary{width:100%;background:#087f79;color:#fff;border:0;border-radius:9px;padding:12px;font-weight:700}.ss2-primary:hover{background:#076b66}.ss2-footer{font-size:12px;color:var(--muted);text-align:center;padding:16px 0 0}.ss2-wait{margin-top:16px;text-align:center;color:var(--muted)}
@media(max-width:1000px){.ss2-layout{grid-template-columns:1fr}.ss2-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:520px){.ss2{padding:10px;border-radius:10px}.ss2-hero{padding:19px;flex-direction:column}.ss2-panel{padding:14px}.ss2-metric{padding:12px}.ss2-desk{gap:5px}.ss2-zone{padding:10px}.ss2-seat small{font-size:9px}.ss2-selection{flex-wrap:wrap}.ss2-metrics{gap:8px}}
</style>
