# CivicBridge 2.2

**Problem:** When a street floods, a clinic runs out of medicine, or a drain blocks, residents struggle to get the right help quickly. Reports scatter across WhatsApp groups and offices; volunteers and NGO stock stay mismatched.

**What CivicBridge does:** Residents report a need once. The system matches the right volunteer (skills, same area, availability, language) and surfaces NGO inventory so a coordinated response can start in minutes—not days.

React 18 + Vite + Tailwind + Leaflet (frontend) · Express + SQLite + JWT (backend).

## 60-second judge demo (no signup)

1. Open the site and click **Try as Resident**, **Try as Volunteer**, or **Try as NGO** on the homepage.
2. Or after `npm start`, use the buttons — they call `/api/auth/demo` and land you in the role dashboard with synthetic data.

Demo accounts (password `password123` if you prefer manual login):

| Role | Login |
|---|---|
| NGO (Koramangala, has inventory) | `ngo5@civicbridge.local` |
| Volunteer (pending + active + completed) | `vol1@civicbridge.local` |
| Resident | `user1@civicbridge.local` |

All 34 NGOs, 90 volunteers and 45 residents use the same password pattern.

## Run

```bash
npm install
npm run seed     # rebuilds the synthetic demo city (safe to re-run)
npm start        # API :5000, web :5173
```

Open http://localhost:5173. Map tiles need a network connection.

## What is real (shown, not claimed)

- **Matching algorithm** (see `backend/utils.js` → `scoreVolunteer`):
  - Same area **+30**
  - Matching skills **+25**
  - Availability fit for urgency **+20**
  - Local language **+10**
  - High completion rate **+10**
  - Has transport **+5**
- Score **breakdown** is stored and shown on the volunteer dashboard for every pending match.
- Urgency tier is derived from category (Medical / Food / Disaster → Tier 1 Critical).
- Credibility score uses photo, prior resolved reports, nearby duplicates, and NGO verification.
- Live map with area search, featured critical incident, and activity modes.
- NGO command centre with resource stock and allocations.

## Synthetic data (labelled on the UI)

34 neighbourhoods (Bengaluru, Delhi, Mumbai, Chennai, Kolkata, Hyderabad) · 361 issues · 34 NGOs with inventory · 90 volunteers · 45 residents · 440+ pledges.

The map shows **SYNTHETIC DEMO DATA**. Coordinates are demo centroids, not official ward boundaries.

## India-specific design notes

- Multi-city pincode model and language tags (Kannada, Hindi, Tamil, etc.) used in matching.
- Dark, high-contrast UI that remains readable on constrained networks.
- WhatsApp / SMS reporting and full Hindi / Kannada UI strings are the natural next step; the matching and inventory core already assumes Indian neighbourhood density.

## Architecture & scaling

```
Browser (Vite/React)  →  Express API  →  SQLite (dev)
                                      →  Postgres + PostGIS (production path)
```

- Auth: JWT, role-gated routes (Volunteer / Community Member / NGO).
- Matching runs on issue create/verify and stores top-3 volunteers with score breakdown.
- For scale: move `civicbridge.db` to Postgres, add PostGIS for true distance matching, keep the same scoring interface, and put inventory under transactional locks.

## Engineering signals

- Deterministic seed (same city every fresh install).
- Role-based access middleware.
- Public overview endpoint for the landing map and stats.
- No external AI dependency for the core match — the scoring rules are explicit and inspectable.

## What changed in 2.2

- Homepage problem statement in the first screen.
- **Try as Resident / Volunteer / NGO** one-click demo (no registration).
- Match score breakdown visible on volunteer pending tasks.
- `score_breakdown` column on matches; safe migration for existing DBs.
- Cleaner README: no “AI not implemented” disclaimer; real algorithm documented.
- Hero image asset included for optional use.

## Restraint

One primary accent (cyan/teal), limited CTAs per section, synthetic data always labelled, and the map is the product moment—not decoration.
