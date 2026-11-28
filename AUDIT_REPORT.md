# CivicBridge archive recheck

This archive was re-opened and reviewed after the earlier delivery. The following corrections were made:

- Fixed mobile navigation so the Login route remains available inside the hamburger menu.
- Corrected map zoom-control placement so it does not collide with the map's floating labels.
- Corrected the homepage map legend when switching between urgency and community-activity modes.
- Made map coordinates reject null, invalid and out-of-range latitude/longitude values rather than accidentally plotting them at (0, 0).
- Made homepage map markers selectable and updated the area detail panel when a marker is clicked.
- Changed the public volunteer metric label to “Registered volunteers”; the database counts registered volunteer accounts and does not track live activity.
- Corrected uploaded issue-photo URLs when the frontend and backend are deployed on separate hosts.
- Removed the hard-coded legacy Railway API fallback. Production deployments must set `VITE_API_BASE_URL` to the matching backend API URL.
- Added error/empty/loading states to the community feed, donations, issue detail and heatmap pages.
- Added error handling and success/failure feedback to volunteer, NGO and community dashboard actions.
- Added a guard against publishing empty NGO announcements.
- Corrected the 404 page's nested main landmark.
- Added a timeout to optional AI-provider requests and made the assistant tolerate a missing request body.
- Updated the Node.js minimum version to 18.20.0.

## Checks completed

- All 24 frontend JavaScript/JSX files parsed with TypeScript's JSX transpiler with no diagnostics.
- All backend JavaScript files passed `node --check`.
- Both application CSS files parsed successfully with PostCSS.
- Root, frontend, backend and Vercel JSON manifests parsed successfully.
- SQLite schema statements and the public overview SQL passed an in-memory SQLite smoke test.
- The final ZIP archive was tested with `unzip -t`.

## Check not completed

A full Vite production build and browser/integration test could not be run in this environment: package installation did not complete, and `vite` was therefore unavailable. Do not interpret the static checks above as a successful production build. After extracting the project, run `npm install` and `npm run build` in an environment with npm registry access before deployment.
