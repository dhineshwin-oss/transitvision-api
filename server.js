// TransitVision AI — standalone backend API (runs on Glitch / any Node host).
// No dependencies. Persists to data.json. CORS enabled for the Netlify site.

const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 8080;
const DATA_FILE = path.join(__dirname, "data.json");

// ------------------------------------------------------------- seed data

function h(hoursAgo) {
  return new Date(Date.now() - hoursAgo * 3600 * 1000).toISOString();
}
function det(id, detection_type, description, latitude, longitude, severity, status, created_at, source) {
  return { id, detection_type, description, latitude, longitude, severity, confidence: 0.93, image_path: null, source: source || "Citizen Report", status, created_at, resolved_at: status === "resolved" ? created_at : null };
}
function alert(id, title, description, latitude, longitude, severity, status, created_at) {
  return { id, title, description, latitude, longitude, severity, status, created_at };
}
function traf(id, traffic_type, description, latitude, longitude, congestion_level, status, created_at) {
  return { id, traffic_type, description, latitude, longitude, congestion_level, status, created_at };
}

function seedState() {
  return {
    v: 1,
    seeded: new Date().toISOString(),
    seq: { detection: 10, alert: 5, traffic: 5 },
    detections: [
      det(1, "pothole", "Deep pothole on Avinashi Road near Anna Silai signal; two-wheeler skid reported", 10.9891, 76.9772, "high", "active", h(3), "Bus Camera AI"),
      det(2, "pothole", "Cluster of potholes on Gandhipuram 100 Feet Road, water collects at night", 10.9982, 76.9541, "medium", "active", h(7), "Bus Camera AI"),
      det(3, "waterlogging", "Waterlogging at Mettupalayam Road crossing after rain, depth ~20cm", 11.0412, 76.9331, "high", "active", h(1), "Citizen Report"),
      det(4, "pothole", "Fresh pothole near Lakshmi Mills gate on Sulaiman Karim Road", 11.0052, 76.9571, "medium", "investigating", h(26), "Citizen Report"),
      det(5, "infrastructure", "Broken signal pole on Trichy Road at Keeripatti junction", 11.0061, 77.0142, "critical", "active", h(5), "Citizen Report"),
      det(6, "pothole", "Pothole chain on Kovaipalayam flyover approach (down ramp)", 11.0211, 77.0121, "low", "resolved", h(72), "Highways Dept"),
      det(7, "waterlogging", "Drain blockage at Cross Cut Road, water spills onto carriageway", 10.9871, 76.9512, "medium", "resolved", h(96), "Citizen Report"),
      det(8, "pothole", "Major pothole on Sathyamangalam Road near Saravanampatti bus stand", 11.0333, 76.9171, "high", "resolved", h(120), "Bus Camera AI"),
      det(9, "infrastructure", "Falling pavement slabs at Thiruvalluvar Bus Stand entrance", 10.9962, 76.9546, "medium", "investigating", h(10), "Citizen Report"),
      det(10, "pothole", "Pothole near Avinashi Road signal at Avinashi East", 11.0121, 76.9721, "low", "resolved", h(160), "Citizen Report"),
    ],
    alerts: [
      alert(1, "Hit & run reported near Gandhipuram signal", "White sedan struck a scooter and fled; ANPR fragment TN 38 AB 4*** captured by junction camera", 10.9975, 76.9533, "critical", "active", h(2)),
      alert(2, "Two-wheeler accident at Sulam junction", "Three-vehicle scrape during morning rush; no serious injuries, minor congestion", 10.9925, 76.9595, "high", "investigating", h(9)),
      alert(3, "Bus route deviation — TN 38 N 9876", "Route 3A bus reported detour via Keeripatti; GPS shows 4.2 km deviation", 11.0081, 77.0181, "medium", "active", h(4)),
      alert(4, "Overloaded goods vehicle on NH 44", "TATA trailer exceeding load limit near Avinashi border checkpoint", 11.0011, 76.9791, "medium", "resolved", h(50)),
      alert(5, "Pedestrian collision at RS Puram flyover", "E-rickshaw hit pedestrian at unmarked crossing; traffic police on site", 11.0031, 77.0061, "high", "resolved", h(78)),
    ],
    traffic: [
      traf(1, "congestion", "Heavy congestion on Avinashi Road (Anna Silai to Avinashi East), 18 min delay", 10.9911, 76.9742, "High", "active", h(1)),
      traf(2, "congestion", "Gandhipuram signal queue spilling onto Bharathiar Road during rush hour", 10.9968, 76.9529, "High", "active", h(2)),
      traf(3, "waterlogging", "Waterlogging slowing traffic at Vysial Street underbridge", 11.0091, 76.9491, "Medium", "active", h(3)),
      traf(4, "congestion", "Mettupalayam Road jam near railway overbridge, long freight queue", 11.0391, 76.9291, "Medium", "resolved", h(20)),
      traf(5, "congestion", "Trichy Road bottleneck at Kovaipalayam toll approach", 11.0151, 77.0201, "Low", "resolved", h(44)),
    ],
  };
}

// ------------------------------------------------------------- store

let state = null;
function loadState() {
  try {
    const raw = fs.readFileSync(DATA_FILE, "utf8");
    const s = JSON.parse(raw);
    if (s && s.v === 1 && Array.isArray(s.detections)) return s;
  } catch (e) { /* first run */ }
  const s = seedState();
  saveState(s);
  return s;
}
function saveState(s) {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(s));
  } catch (e) {
    console.error("save failed:", e.message);
  }
}
function getState() {
  if (!state) state = loadState();
  return state;
}

// ---------------------------------------------------------------- utils

const open = (rows) => rows.filter((r) => r.status !== "resolved");
function summary(s) {
  return {
    active_buses: 18,
    active_detections: open(s.detections).length,
    resolved_detections: s.detections.length - open(s.detections).length,
    active_alerts: open(s.alerts).length,
    critical_alerts: open(s.alerts).filter((a) => a.severity === "critical").length,
    traffic_reports: open(s.traffic).length,
  };
}
function mapStatusLabel(label) {
  if (!label) return "resolved";
  const t = String(label).trim().toLowerCase();
  if (t === "verified" || t === "investigating") return "investigating";
  if (t === "resolved" || t === "resolve") return "resolved";
  return "active";
}
function sendJSON(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, PATCH, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  });
  res.end(body);
}

// ------------------------------------------------- multipart (text fields)

function parseMultipart(body, contentType) {
  const m = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType || "");
  if (!m) return null;
  const boundary = "--" + (m[1] || m[2]).trim();
  const fields = {};
  const parts = body.split(boundary);
  for (const part of parts) {
    if (!part || part === "--" || part.trim() === "") continue;
    const headerEnd = part.indexOf("\r\n\r\n");
    if (headerEnd === -1) continue;
    const headers = part.slice(0, headerEnd);
    let value = part.slice(headerEnd + 4);
    if (value.endsWith("\r\n")) value = value.slice(0, -2);
    const nm = /name="([^"]*)"/i.exec(headers);
    if (nm) fields[nm[1]] = value;
  }
  return fields;
}

// ---------------------------------------------------------------- server

const server = http.createServer((req, res) => {
  const u = new URL(req.url, "http://localhost");
  const p = u.pathname;

  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, PATCH, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    });
    return res.end();
  }

  if (p === "/" || p === "/health") {
    return sendJSON(res, 200, { ok: true, service: "transitvision-api", time: new Date().toISOString() });
  }

  if (p === "/api/map-data" && req.method === "GET") {
    const s = getState();
    return sendJSON(res, 200, {
      detections: s.detections,
      alerts: s.alerts,
      traffic: s.traffic,
    });
  }

  if (p === "/api/dashboard-summary" && req.method === "GET") {
    return sendJSON(res, 200, summary(getState()));
  }

  if (p === "/api/detections" && req.method === "POST") {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const body = Buffer.concat(chunks);
      const fields = parseMultipart(body.toString("utf8"), req.headers["content-type"]);
      if (!fields) return sendJSON(res, 400, { error: "expected multipart/form-data" });
      const type = String(fields.detection_type || "pothole").slice(0, 40);
      const lat = Number(fields.latitude);
      const lng = Number(fields.longitude);
      const description = String(fields.description || "Road Hazard").slice(0, 300);
      const sevRaw = String(fields.severity || "medium").toLowerCase();
      const severity = ["low", "medium", "high", "critical"].includes(sevRaw) ? sevRaw : "medium";
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
        return sendJSON(res, 400, { error: "invalid coordinates" });
      }
      const s = getState();
      const row = {
        id: (s.seq.detection = (s.seq.detection || 0) + 1),
        detection_type: type, description, latitude: lat, longitude: lng,
        severity, confidence: 0.9, image_path: null, source: "Citizen Report",
        status: "active", created_at: new Date().toISOString(), resolved_at: null,
      };
      s.detections.push(row);
      saveState(s);
      return sendJSON(res, 201, row);
    });
    return;
  }

  let m = p.match(/^\/api\/detections\/(\d+)\/resolve$/);
  if (m && req.method === "PATCH") {
    const s = getState();
    const row = s.detections.find((d) => d.id === Number(m[1]));
    if (!row) return sendJSON(res, 404, { error: "detection not found" });
    const next = mapStatusLabel(u.searchParams.get("status"));
    row.status = next;
    row.resolved_at = next === "resolved" ? new Date().toISOString() : null;
    saveState(s);
    return sendJSON(res, 200, row);
  }

  m = p.match(/^\/api\/alerts\/(\d+)\/resolve$/);
  if (m && req.method === "PATCH") {
    const s = getState();
    const row = s.alerts.find((a) => a.id === Number(m[1]));
    if (!row) return sendJSON(res, 404, { error: "alert not found" });
    row.status = mapStatusLabel(u.searchParams.get("status"));
    saveState(s);
    return sendJSON(res, 200, row);
  }

  return sendJSON(res, 404, { error: "not found" });
});

state = loadState(); // warm seed at boot
server.listen(PORT, "0.0.0.0", () => {
  console.log("TransitVision API listening on port " + PORT);
});
