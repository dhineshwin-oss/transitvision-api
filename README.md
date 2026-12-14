# TransitVision AI — Backend API

Backend for the **TransitVision AI – Coimbatore Urban Monitoring Dashboard**
(hosted on Netlify).

- Zero dependencies — plain Node.js
- Stores all incidents in `data.json` (auto-created on first run with sample data)
- Endpoints:
  - `GET  /api/map-data`
  - `GET  /api/dashboard-summary`
  - `POST /api/detections` (multipart: detection_type, latitude, longitude, description, severity)
  - `PATCH /api/detections/:id/resolve?status=Verified|Resolved|Active`
  - `PATCH /api/alerts/:id/resolve?status=...`
  - `GET  /health`

Starts automatically on Glitch (`npm start`). **Do not edit** unless you know what you're doing.
