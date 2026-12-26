
const component = {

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


    dataMode() {

      const payload = this.msg?.payload;

      if (payload?.dataMode) {
        return payload.dataMode;
      }

      if (!payload?.seats || payload.unknown === payload.total) {
        return 'AWAITING';
      }

      return payload.unknown > 0 ? 'PARTIAL' : 'LIVE';

    },


    noLiveReadings() {

      const payload = this.msg?.payload;

      return !payload?.seats ||
        payload.unknown === payload.total;

    },


    historicalEstimate() {

      return this.msg?.payload?.historicalEstimate || null;

    },


    hasHistoricalEstimate() {

      return this.dataMode === 'HISTORICAL'
        && this.historicalEstimate?.status === 'READY'
        && Array.isArray(this.historicalEstimate.zones);

    },


    seatStatusLabel() {

      return {

        LIVE: 'All seats reporting',
        PARTIAL: 'Partial coverage',
        HISTORICAL: 'Historical mode',
        UNAVAILABLE: 'Data unavailable',
        AWAITING: 'Awaiting sensors'

      }[this.dataMode] || 'Awaiting sensors';

    },


    seatStatusDot() {

      if (this.dataMode === 'HISTORICAL') {
        return 'ss2-estimate-dot';
      }

      if (this.dataMode === 'PARTIAL') {
        return 'ss2-partial-dot';
      }

      return this.dataMode === 'LIVE'
        ? ''
        : 'ss2-muted-dot';

    },


    historicalBasisLabel() {

      return {

        SAME_WEEKDAY_AND_HOUR: 'Same weekday and hour',
        SAME_HOUR: 'Same hour on different days',
        RECENT_HISTORY: 'Recent history (last 30 days)'

      }[this.historicalEstimate?.basis] || 'Recorded history';

    },


    historicalRecommendation() {

      const zones = this.historicalEstimate?.recommendedZones || [];

      return zones.length

        ? zones.map(z => 'Zone ' + z).join(' / ')

        : 'No zone suggested';

    },


    historicalLatest() {

      const value = this.historicalEstimate?.latestAt;

      if (value == null) {
        return 'Not available';
      }

      return new Intl.DateTimeFormat('en-GB', {

        timeZone: 'Asia/Hebron',
        dateStyle: 'medium',
        timeStyle: 'short'

      }).format(new Date(value)) + ' (Palestine time)';

    },


    historicalUnavailableMessage() {

      if (this.historicalEstimate?.status === 'INSUFFICIENT_DATA') {

        return 'Not enough valid historical samples to provide an estimate.';

      }

      if (this.historicalEstimate?.status === 'UNAVAILABLE') {

        return 'Historical estimates are temporarily unavailable.';

      }

      return 'Waiting for confirmed readings or historical estimates. Retrying automatically.';

    },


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

      let payload = newMsg?.payload;

      if (
        !payload?.seats ||
        payload.unknown === payload.total ||
        payload.dataMode === 'HISTORICAL' ||
        payload.dataMode === 'UNAVAILABLE'
      ) {

        this.clearAlert();
        return;

      }

      if (!this.notificationsEnabled) return;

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


component.template = `
  <main class="ss2">
    <header class="ss2-hero">
      <div>
        <div class="ss2-brand"><span class="ss2-symbol">S</span> SeatSense</div>
        <h1>Find your study space.</h1>
        <p>Check live availability across campus and find a seat that works for you.</p>
      </div>
      <div class="ss2-live" v-if="msg?.payload?.seats">
        <span :class="['ss2-dot', seatStatusDot]"></span>
        {{ seatStatusLabel }}
      </div>
    </header>
    <div v-if="msg?.payload?.seats">
      <section class="ss2-metrics" aria-label="Seat statistics">
        <div class="ss2-metric"><span>Total seats</span><strong>{{ msg.payload.total }}</strong><small>Across 2 zones</small></div>
        <div class="ss2-metric ss2-free"><span>Available</span><strong>{{ noLiveReadings ? 'N/A' : msg.payload.available }}</strong><small>{{ noLiveReadings ? 'Live availability unknown' : 'Confirmed free seats' }}</small></div>
        <div class="ss2-metric ss2-busy"><span>Occupied</span><strong>{{ noLiveReadings ? 'N/A' : msg.payload.occupied }}</strong><small>{{ noLiveReadings ? 'Live occupancy unknown' : 'Confirmed in use' }}</small></div>
        <div class="ss2-metric"><span>Occupancy</span><strong>{{ msg.payload.unknown === msg.payload.total ? 'N/A' : (msg.payload.unknown > 0 ? '≥ ' : '') + msg.payload.occupancy + '%' }}</strong><small>{{ msg.payload.unknown ? msg.payload.unknown + ' unknown' : 'All seats reporting' }}</small></div>
      </section>
      <div v-if="msg.payload.unknown && !noLiveReadings" class="ss2-warning" role="status">{{ msg.payload.unknown }} seat(s) have no confirmed reading. Unknown seats are excluded from recommendations.</div>
      <section v-if="hasHistoricalEstimate"
               class="ss2-history-panel"
               aria-labelledby="ss2-history-title">

        <div class="ss2-history-head">

          <div>
            <span class="ss2-history-badge">
              HISTORICAL ESTIMATION MODE
            </span>

            <h2 id="ss2-history-title">
              Historical availability
            </h2>

            <p>
              Live readings are temporarily unavailable.
              The following estimates use recorded occupancy patterns.
            </p>
          </div>

          <div class="ss2-history-samples">
            <strong>{{ historicalEstimate.sampleCount }}</strong>

            <span>
              sampled windows across
              {{ historicalEstimate.sampleDays }} day(s)
            </span>
          </div>

        </div>


        <div class="ss2-history-grid">

          <article v-for="zone in historicalEstimate.zones"
                   :key="zone.zone"
                   class="ss2-history-zone">

            <div class="ss2-history-zonehead">

              <h3>Zone {{ zone.zone }}</h3>

              <span v-if="historicalEstimate.recommendedZones.includes(zone.zone)"
                    class="ss2-history-suggested">
                Suggested zone
              </span>

            </div>


            <p class="ss2-history-label">
              Estimated availability
            </p>

            <strong class="ss2-history-pct">
              {{ zone.estimatedAvailabilityPct }}%
            </strong>


            <div class="ss2-history-bar"
                 role="img"
                 :aria-label="'Estimated availability ' + zone.estimatedAvailabilityPct + ' percent, estimated occupancy ' + zone.estimatedOccupancyPct + ' percent'">

              <span class="ss2-history-free"
                    :style="{ width: zone.estimatedAvailabilityPct + '%' }">
              </span>

              <span class="ss2-history-busy"
                    :style="{ width: zone.estimatedOccupancyPct + '%' }">
              </span>

            </div>


            <div class="ss2-history-legend">

              <span>
                {{ zone.estimatedAvailabilityPct }}% available
              </span>

              <span>
                {{ zone.estimatedOccupancyPct }}% occupied
              </span>

            </div>


            <div class="ss2-history-chance">

              <span>
                Historical samples with at least one free seat
              </span>

              <strong>
                {{ zone.chanceOfAtLeastOnePct }}%
              </strong>

            </div>

          </article>

        </div>


        <div class="ss2-history-recommendation">

          <div>

            <small>
              Historical suggestion for finding any free seat
            </small>

            <strong>
              {{ historicalRecommendation }}
            </strong>

          </div>

          <span>Not live availability</span>

        </div>


        <div class="ss2-history-meta">

          <span>
            Basis: {{ historicalBasisLabel }}
          </span>

          <span>
            One sample per
            {{ historicalEstimate.bucketMinutes }}-minute window
          </span>

          <span>
            Latest sample: {{ historicalLatest }}
          </span>

        </div>


        <p class="ss2-history-note">

          Estimates use recorded data, which may include test readings.
          Individual seats remain unknown; no seat is reserved or
          confirmed available.

          Live data will replace these estimates automatically.

        </p>

      </section>


      <div v-else-if="noLiveReadings"
           class="ss2-warning"
           role="status">

        <strong>Live seat data unavailable.</strong>

        {{ historicalUnavailableMessage }}

      </div>

      <div class="ss2-layout">
        <section class="ss2-panel">
          <div class="ss2-sectionhead"><div><h2>Live seat map</h2><p>Select a seat to see its status.</p></div></div>
          <div class="ss2-tabs" aria-label="Filter by zone">
            <button v-for="z in ['All','A','B']" :key="z" type="button" :aria-pressed="zoneFilter === z" :class="{active:zoneFilter === z}" @click="zoneFilter = z">{{ z === 'All' ? 'All zones' : 'Zone ' + z }}</button>
          </div>
          <section v-for="z in ['A','B'].filter(z => zoneFilter === 'All' || zoneFilter === z)" :key="z" class="ss2-zone">
            <div class="ss2-zonehead"><h3>Zone {{ z }}</h3><span :class="{ 'ss2-history-unconfirmed': noLiveReadings }">{{ noLiveReadings ? 'No confirmed readings' : filteredSeats.filter(s => (Number(s.seatId.slice(1)) <= 4 ? 'A' : 'B') === z && s.status === 'AVAILABLE').length + ' available' }}</span></div>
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
          <div class="ss2-recommend"><span>Live recommendation</span><strong>{{ msg.payload.recommendation }}</strong></div>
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
          <div :class="['ss2-match',currentMatches.length ? 'found' : '']"><strong>{{ noLiveReadings ? 'Waiting for confirmed seat data' : currentMatches.length ? 'Matching seats available' : 'No matching seats yet' }}</strong><span v-if="currentMatches.length">{{ formatMatches(currentMatches) }}</span></div>
          <div class="ss2-rule"></div>
          <h3>Notification schedule</h3>
          <div class="ss2-time"><div><label for="ss2-from">From</label><input id="ss2-from" type="time" v-model="startTime" @change="clearAlert"></div><div><label for="ss2-until">Until</label><input id="ss2-until" type="time" v-model="endTime" @change="clearAlert"></div></div>
          <label class="ss2-check"><input type="checkbox" v-model="notificationsEnabled" @change="clearAlert"> Enable in-app alerts</label>
          <div class="ss2-rule"></div>
          <h3>Email alerts</h3><p class="ss2-help">Send availability alerts to your verified university email.</p>
          <div class="ss2-alert-email" v-if="alertAccountEmail">{{ alertAccountEmail }}</div>
          <p class="ss2-help">Schedule uses Palestine time. Equal start and end times mean all day.</p>
          <label class="ss2-check"><input type="checkbox" v-model="emailAlertsEnabled" :disabled="!alertsLoaded || alertsBusy"> Receive seat availability emails</label>
          <div class="ss2-match" :class="{found:savedEmailEnabled}" v-if="alertsLoaded"><strong>{{ savedEmailEnabled ? 'Email alerts active' : 'Email alerts off' }}</strong><span>Save changes to apply your selected preferences.</span><small v-if="lastAlertSent">Last sent: {{ new Date(lastAlertSent).toLocaleString() }}</small></div>
          <button class="ss2-primary" type="button" :disabled="!alertsLoaded || alertsBusy" @click="saveSubscription()">{{ alertsBusy ? 'Saving…' : 'Save my preferences' }}</button>
          <button class="ss2-stop-alert" type="button" v-if="savedEmailEnabled" :disabled="alertsBusy" @click="saveSubscription(true)">Turn off email alerts</button>
          <p v-if="subscriptionStatus" :class="['ss2-subscription-status', {error:alertSaveError}]" role="status">{{ subscriptionStatus }}</p>
          <div class="ss2-rule"></div>
          <h3>Notifications</h3>
          <div v-if="notificationsEnabled && alertMessage" class="ss2-match found" role="status"><strong>{{ alertMessage }}</strong><small>{{ alertTime }}</small></div>
          <div v-if="notificationsEnabled && zoneAlertMessage" class="ss2-warning" role="status">{{ zoneAlertMessage }} <small>{{ zoneAlertTime }}</small></div>
          <p class="ss2-help" v-if="!notificationsEnabled">In-app alerts are disabled.</p>
          <p class="ss2-help" v-else-if="!alertMessage && !zoneAlertMessage">Waiting for matching seats during your selected hours.</p>
        </section>
      </div>
      <footer class="ss2-footer">SeatSense | Seats are not reserved. Historical estimates are not live readings.</footer>
    </div>
    <div v-else class="ss2-panel ss2-wait">Waiting for seat data…</div>
  </main>
`;
const originalData = component.data;
component.data = function(){return {...originalData.call(this), msg:null, poll:null};};
component.mounted=function(){
 let previous='';
 let inFlight=false;
 const refresh=async()=>{
  if(inFlight)return;
  inFlight=true;
  try{
   const r=await fetch('/api/seats',{cache:'no-store',signal:AbortSignal.timeout(7000)});
   if(r.status===401){location.replace('/');return;}
   if(!r.ok)throw Error('Unavailable');
   const payload=await r.json(),key=JSON.stringify(payload);
   if(key!==previous){this.msg={payload};previous=key;}
  }catch{

   const empty=emptySeatSnapshot();

   empty.payload.dataMode='UNAVAILABLE';
   empty.payload.fallbackReason='PORTAL_UNAVAILABLE';

   this.msg=empty;
   previous='';

  }finally{inFlight=false;}
 };
 refresh();this.poll=setInterval(refresh,3000);
};
component.beforeUnmount=function(){clearInterval(this.poll);};
// SeatSense account alert preferences (authenticated portal only).
function emptySeatSnapshot(){
 return {payload:{seats:Array.from({length:8},(_,i)=>({seatId:'S'+(i+1),status:'UNKNOWN'})),total:8,available:0,occupied:0,unknown:8,occupancy:0,recommendation:'No confirmed available seats',previousSeatStates:{},notificationAt:null,zoneAlerts:[]}};
}
const oldAlertData = component.data;
component.data = function(){
 return {...oldAlertData.call(this),msg:emptySeatSnapshot(),alertsLoaded:false,alertsBusy:false,alertAccountEmail:'',savedEmailEnabled:false,alertSaveError:false,lastAlertSent:null};
};
component.methods.isWithinSchedule = function(timestamp){
 const time=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Hebron',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(timestamp));
 return Boolean(this.startTime&&this.endTime)&&(this.startTime===this.endTime||(this.startTime<this.endTime?time>=this.startTime&&time<this.endTime:time>=this.startTime||time<this.endTime));
};
component.methods.applyAlertPreferences = function(data){
 const p=data.preferences;
 this.alertAccountEmail=data.email;
 this.requestMode=p.requestMode;this.preferredSeat=p.preferredSeat;this.preferredZone=p.preferredZone;
 this.groupSize=p.groupSize;this.adjacent=p.adjacent;this.startTime=p.startTime;this.endTime=p.endTime;
 this.emailAlertsEnabled=p.enabled;this.savedEmailEnabled=p.enabled;this.notificationsEnabled=p.inApp;
 this.lastAlertSent=data.lastSentAt;
};
component.methods.loadAlertPreferences = async function(){
 try{
  const r=await fetch('/api/subscription',{cache:'no-store',signal:AbortSignal.timeout(5000)});
  if(r.status===401){location.replace('/');return;}
  if(!r.ok)throw Error('Unable to load preferences.');
  this.applyAlertPreferences(await r.json());this.alertsLoaded=true;this.alertSaveError=false;
 }catch{this.subscriptionStatus='Unable to load preferences. Refresh this page to retry.';this.alertSaveError=true;}
};
component.methods.saveSubscription = async function(disable=false){
 if(this.alertsBusy||!this.alertsLoaded)return;
 this.alertsBusy=true;this.subscriptionStatus='';this.alertSaveError=false;
 try{
  const fields={requestMode:this.requestMode,preferredSeat:this.preferredSeat,preferredZone:this.preferredZone,groupSize:String(this.groupSize),adjacent:this.adjacent?'1':'0',startTime:this.startTime,endTime:this.endTime,enabled:!disable&&this.emailAlertsEnabled?'1':'0',inApp:this.notificationsEnabled?'1':'0'};
  // Disabling is independent of unsaved or invalid edits.
  const r=await fetch(disable?'/api/subscription/disable':'/api/subscription',{method:'POST',body:new URLSearchParams(disable?{}:fields),signal:AbortSignal.timeout(5000)});
  if(r.status===401){location.replace('/');return;}
  const data=await r.json();if(!r.ok)throw Error(data.error||'Could not save preferences.');
  this.applyAlertPreferences(data);
  this.subscriptionStatus=data.preferences.enabled?'Preferences saved. Email alerts are active during your selected hours.':'Preferences saved. Email alerts are off.';
 }catch(e){this.alertSaveError=true;this.subscriptionStatus=e.message||'Could not save preferences.';}
 finally{this.alertsBusy=false;}
};
const mountWithSeats=component.mounted;
component.mounted=function(){mountWithSeats.call(this);this.loadAlertPreferences();};

Vue.createApp(component).mount('#app');
