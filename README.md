# CivicBridge 2.0

CivicBridge is a civic-response and volunteer-coordination platform. This upgrade adds an NGO-facing dark operations Command Center with a geographical resource map, resource inventory, auditable allocations and delivery tracking while retaining the existing citizen, volunteer and NGO workflows.

## Stack

- Frontend: React 18, Vite, Tailwind CSS, React Router
- Map: Leaflet + React-Leaflet with CARTO dark map tiles and OpenStreetMap attribution
- Icons: Lucide React
- Backend: Node.js + Express
- Database: SQLite
- Authentication: JWT

## What changed in this version

### Command Center

- Dark, map-first command-centre interface for NGO accounts.
- KPI cards for critical areas, people affected, available resource units and allocated resource units.
- Interactive map markers with hover tooltips and click-to-select area details.
- Consistent status colours: red (critical), orange (high), yellow (moderate), green (no open issues/fulfilled), blue (available stock), purple (reserved for in-progress states).
- Responsive layout, hover feedback, focus states and reduced-motion support.

### Resource operations

- NGO-owned inventory, grouped by resource type and pincode.
- Add stock to the NGO's registered pincode.
- Allocate stock to an open issue in the same pincode.
- Inventory is decremented atomically when an allocation is created.
- Mark allocations delivered or cancel them; cancellation returns reserved stock to available inventory.
- Allocation history is visible in the Command Center.
- Backend authorization restricts inventory and allocation operations to authenticated NGO users and their registered pincode.

### Map data and interpretation

The included demo seed defines approximate Bengaluru pincode centroids for `560001`, `560002` and `560003`. They are demonstration coordinates, not authoritative ward boundaries or verified incident locations. Replace them with verified municipal ward/pincode geometry before using CivicBridge for operational decisions.

Map marker colour represents the highest urgency tier among open issues in that area. The map separately reports people affected, available inventory and allocated resource units. These quantities are deliberately not combined into a single shortage percentage because people affected and resource units are different measures.

The map uses externally hosted CARTO dark tiles based on OpenStreetMap data. An internet connection is required for the basemap. OpenStreetMap and CARTO tile usage policies apply.

## Setup

Requirements: Node.js 18.20+ and npm.

1. Install workspace dependencies from the repository root:

   ```bash
   npm install
   ```

2. Copy environment examples if you need to override defaults:

   ```bash
   cp backend/.env.example backend/.env
   cp frontend/.env.example frontend/.env
   ```

3. Start the app:

   ```bash
   npm start
   ```

   - Backend: `http://localhost:5000`
   - Frontend: `http://localhost:5173`
   - API health: `http://localhost:5000/api/health`

4. The backend initializes the schema and seeds demo data only when the database has no users. To reset the local demo database and restore all seeded demo data:

   ```bash
   npm run seed
   ```

   **Warning:** the seed command resets the local demo tables. Do not run it against a database containing real user data.

## Demo accounts

All seeded demo accounts use password `password123`.

- NGO: `ngo1@civicbridge.local`, `ngo2@civicbridge.local`, `ngo3@civicbridge.local`
- Volunteer: `vol1@civicbridge.local` through `vol5@civicbridge.local`
- Community members: `user1@civicbridge.local`, `user2@civicbridge.local`

The Command Center appears on the NGO dashboard. The selected default map area follows the logged-in NGO's pincode when that pincode exists in the area table.

## API additions

All `/api/resources` endpoints require a valid JWT and the NGO role unless otherwise noted.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/resources/overview` | Command Center KPI data |
| GET | `/api/resources/areas` | Geographical area summary |
| GET | `/api/resources/areas/:pincode` | Area details and open issues |
| GET | `/api/resources/inventory` | Current NGO's inventory |
| POST | `/api/resources/inventory` | Add stock to the NGO's registered pincode |
| GET | `/api/resources/allocations` | Current NGO's recent allocations |
| POST | `/api/resources/allocate` | Reserve stock for an open issue |
| PATCH | `/api/resources/allocations/:id/status` | Mark delivered or cancel an allocation |

## Environment configuration

### Frontend

`VITE_API_BASE_URL` defaults to `/api`, which is proxied to `http://localhost:5000` during local Vite development. When deploying the frontend separately (including Vercel), set the build-time environment variable `VITE_API_BASE_URL` to the full URL of the matching deployed backend, for example `https://your-api.example.com/api`. The Vercel rewrite only serves the React application for page routes; it does not proxy API requests. If this variable is omitted in production, API calls will go to the frontend origin and will not reach your backend.

### Backend

- `PORT`: backend port (default `5000`)
- `JWT_SECRET`: set a long, random secret for any shared or deployed environment. The fallback in source is for local development only.

Do not commit `.env` files or real credentials.

## Build and checks

```bash
npm run build
```

The repository does not include automated integration tests yet. Verify the following manually after setup:

1. Sign in as an NGO and open Workspace.
2. Confirm the Command Center loads KPI data and map areas.
3. Select an area matching the NGO's pincode.
4. Add inventory and confirm available stock increases.
5. Allocate a positive quantity to an open issue and confirm stock decreases.
6. Mark the allocation delivered and confirm it remains in the allocation history.
7. Cancel a still-allocated item and confirm stock is returned.
8. Sign in as a volunteer/community member and confirm their existing dashboards still load.

## Known limitations

- Demo coordinates are approximate centroids for three Bengaluru pincodes only.
- The map colour is an urgency classification, not an AI prediction or a verified shortage calculation.
- Resource allocations are generic counted units; the current issue-reporting flow does not yet capture per-resource-type demand quantities.
- AI complaint classification, voice reporting, predictive hotspot forecasting and automated optimization are not implemented in this upgrade. The existing credibility and volunteer matching workflows remain as they were.
- Real deployments need verified geospatial boundaries, explicit resource requirements, stronger production security configuration, operational backups, and real-world pilot validation.


## Public homepage and CivicBridge Guide

The public homepage includes a dark, colour-coded Leaflet map, responsive navigation, community activity metrics, civic responsibility guidance, and a custom not-found page. Public overview metrics are loaded from `/api/public/overview`; mapped locations use the approximate demo centroids already stored in `resource_areas`, so map coverage is intentionally limited. The homepage labels this coverage rather than implying that it is a complete live city map.

The CivicBridge Guide is available from the homepage chat launcher. It has a curated offline response mode for common questions. To enable generated AI answers, set `OPENAI_API_KEY` in the backend environment (and optionally `OPENAI_MODEL`, default `gpt-4o-mini`). The key must remain server-side and must never be placed in frontend variables. If the provider is unavailable, the guide falls back to the curated responses. The guide is informational, not legal advice or emergency support.

Uploaded issue photos are resized and converted to WebP in the browser where supported before upload; the backend still enforces its 5 MB upload limit.
