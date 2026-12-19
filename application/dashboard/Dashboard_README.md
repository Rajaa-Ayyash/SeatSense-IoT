# SeatSense | Dashboard source reference

Student 3 — Application & Business Layer

These two Vue files are exact copies of the FlowFuse Dashboard 2.0 **ui-template** source from the sanitized application flow at:

`../automation/SeatSense_Student3_Team_Flows.json`

| File | Features | Local route |
|---|---|---|
| StudentDashboard.vue | Occupancy, interactive seat map, zone filtering and recommendation, personal alerts, seat and group preferences, demo subscription | http://localhost:1880/dashboard/page1 |
| AdminDashboard.vue | Historical overview, occupancy trend, zone comparison, estimated seat usage durations | http://localhost:1880/dashboard/admin |

## Running the dashboards

Import and deploy the complete application JSON in Node-RED with FlowFuse Dashboard 2.0, SQLite and email modules installed. Initialize the SQLite tables and trigger the test input nodes. See the repository setup instructions.

These files are reference source for code review; **they are not independently runnable Vue applications**. The templates depend on FlowFuse's injected message state and Node-RED wiring. No separate Vue build or additional import is needed.

The repository version uses a demo-only subscription address and disables real email delivery. The dashboard displays simulated readings until live MQTT integration is completed. Historical usage durations are estimates based on recorded intervals. Do not publish screenshots containing actual students' personal information.
