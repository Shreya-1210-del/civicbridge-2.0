const express = require("express");
const { all, get } = require("../db");
const router = express.Router();
const assistantWindows = new Map();
function assistantRateLimit(req, res, next) {
  const key = req.ip || req.socket.remoteAddress || "unknown";
  const now = Date.now();
  const entry = assistantWindows.get(key) || { start: now, count: 0 };
  if (now - entry.start > 60_000) { entry.start = now; entry.count = 0; }
  entry.count += 1;
  assistantWindows.set(key, entry);
  if (entry.count > 20) return res.status(429).json({ message: "Please wait a moment before asking another question." });
  if (assistantWindows.size > 5000) assistantWindows.clear();
  next();
}

router.get("/overview", async (_req, res) => {
  try {
    const [totals, areas] = await Promise.all([
      get(`SELECT COUNT(*) AS reported, SUM(CASE WHEN status <> 'resolved' THEN 1 ELSE 0 END) AS open,
        SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END) AS resolved,
        SUM(CASE WHEN urgency_tier = 'Tier 1 (Critical)' AND status <> 'resolved' THEN 1 ELSE 0 END) AS critical FROM issues`),
      all(`SELECT a.pincode, a.area_name, a.latitude, a.longitude,
        COUNT(CASE WHEN i.status <> 'resolved' THEN 1 END) AS open_issue_count,
        SUM(CASE WHEN i.status <> 'resolved' THEN i.people_affected ELSE 0 END) AS people_affected,
        MAX(CASE WHEN i.status <> 'resolved' AND i.urgency_tier = 'Tier 1 (Critical)' THEN 3 WHEN i.status <> 'resolved' AND i.urgency_tier = 'Tier 2 (High)' THEN 2 WHEN i.status <> 'resolved' THEN 1 ELSE 0 END) AS urgency_level
        FROM resource_areas a LEFT JOIN issues i ON i.pincode = a.pincode GROUP BY a.pincode, a.area_name, a.latitude, a.longitude ORDER BY a.area_name`)
    ]);
    const f = await get(`SELECT i.need_id, i.category, i.description, i.created_at, i.ngo_verified, a.area_name
      FROM issues i LEFT JOIN resource_areas a ON a.pincode = i.pincode
      WHERE i.status <> 'resolved' AND i.urgency_tier = 'Tier 1 (Critical)' ORDER BY i.created_at DESC LIMIT 1`);
    const createdMs = f ? new Date(String(f.created_at).includes("T") ? f.created_at : String(f.created_at).replace(" ", "T") + "Z").getTime() : 0;
    const featured = f ? { need_id: f.need_id, category: f.category, description: f.description, area_name: f.area_name, team_notified: Boolean(f.ngo_verified), minutes_ago: Math.max(1, Math.round((Date.now() - createdMs) / 60000)) } : null;
    const volunteers = await get("SELECT COUNT(*) AS total FROM users WHERE user_type = 'Volunteer'");
    const stock = await get("SELECT COALESCE(SUM(quantity_available),0) AS total FROM resource_inventory");
    const recentRows = await all(`SELECT i.category, i.status, i.urgency_tier, i.created_at, a.area_name
      FROM issues i LEFT JOIN resource_areas a ON a.pincode = i.pincode ORDER BY i.created_at DESC LIMIT 8`);
    const recent = recentRows.map((r) => ({ category: r.category, status: r.status, area_name: r.area_name || "Unmapped area", critical: String(r.urgency_tier).startsWith("Tier 1"),
      minutes_ago: Math.max(1, Math.round((Date.now() - new Date(String(r.created_at).includes("T") ? r.created_at : String(r.created_at).replace(" ", "T") + "Z").getTime()) / 60000)) }));
    res.json({
      featured,
      recent,
      stats: { reported: Number(totals?.reported || 0), open: Number(totals?.open || 0), resolved: Number(totals?.resolved || 0), critical: Number(totals?.critical || 0), volunteers: Number(volunteers?.total || 0), resources: Number(stock?.total || 0) },
      areas: areas.map((a) => ({ ...a, open_issue_count: Number(a.open_issue_count || 0), people_affected: Number(a.people_affected || 0), status: !Number(a.open_issue_count) ? "resolved" : Number(a.urgency_level) >= 3 ? "critical" : Number(a.urgency_level) === 2 ? "high" : "moderate" }))
    });
  } catch (error) {
    res.status(500).json({ message: "Unable to load the public overview" });
  }
});

router.post("/assistant", assistantRateLimit, async (req, res) => {
  const message = String(req.body?.message || "").trim().slice(0, 1200);
  if (!message) return res.status(400).json({ message: "Please enter a question." });
  const system = `You are CivicBridge Guide, a friendly and practical assistant for CivicBridge. Explain civic responsibilities in clear, non-partisan language and explain this platform accurately. Civic responsibilities can include keeping public spaces clean, segregating and disposing waste properly, conserving water and electricity, following traffic and public-safety rules, respecting public property, reporting hazards through appropriate local channels, participating respectfully in community decisions, and helping neighbours when safe. Explain that exact duties, complaint channels and legal rules vary by city/state/country; do not invent local laws, emergency contacts, service guarantees, or CivicBridge features. CivicBridge is a community response platform where people can report local needs, volunteers can connect with requests, and NGOs can verify needs and coordinate available resources. The app supports issue reporting, volunteer matching, community feed, donations and NGO resource coordination. Do not claim AI prediction, government integration, real-time verified maps, or automatic resolution. Public map data may be illustrative or limited. For immediate danger or medical emergencies, tell users to contact their local emergency services. Keep answers concise, actionable and kind.`;
  if (process.env.OPENAI_API_KEY && typeof fetch === "function") {
    try {
      const response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({ model: process.env.OPENAI_MODEL || "gpt-4o-mini", temperature: 0.4, max_tokens: 350, messages: [{ role: "system", content: system }, { role: "user", content: message }] })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || "AI provider request failed");
      return res.json({ answer: data.choices?.[0]?.message?.content || "I couldn't form an answer just now. Please try again." , mode: "ai" });
    } catch (error) {
      console.error("CivicBridge assistant AI error:", error.message);
    }
  }
  const q = message.toLowerCase();
  let answer;
  if (/civicbridge|what.*(platform|app)|how.*work/.test(q)) answer = "CivicBridge brings residents, volunteers and NGOs together around local community needs. Residents can report an issue, volunteers can find ways to help, and NGOs can verify requests and coordinate resources. The platform also includes a community feed, volunteer matching and contribution features. It supports coordination; it does not guarantee that a government agency will resolve a report.";
  else if (/responsib|duty|duties|citizen|citizenship/.test(q)) answer = "Everyday civic responsibility starts with shared care: keep streets and public spaces clean, sort and dispose of waste correctly, conserve water and electricity, respect public property, follow traffic and safety rules, and treat neighbours fairly. You can also participate in local consultations and report hazards through your city’s official channels. Exact rules differ by location.";
  else if (/report|complain|issue|problem|pothole|garbage|water/.test(q)) answer = "If you notice a local problem, record the location, describe what happened, and add a clear photo if it is safe. On CivicBridge, choose “Report an Issue” and provide the requested details. For urgent danger, contact your local emergency service or responsible public authority rather than relying only on an app report.";
  else if (/volunteer|help|contribute/.test(q)) answer = "You can help by joining CivicBridge as a volunteer, reviewing community needs and responding only when you can do so safely. Follow the request details, coordinate respectfully, and never put yourself or others at risk. Availability and matching depend on the information in the platform.";
  else if (/ngo|organisation|organization|resource/.test(q)) answer = "NGOs can use CivicBridge to review and verify community needs in their registered area, record available resources and allocate stock to verified requests. Keep inventory accurate and confirm delivery with the community. The map and sample area data may be limited, so verify details before acting.";
  else answer = "I can help with civic responsibilities, reporting local issues, volunteering, NGO coordination, and how CivicBridge works. What would you like to know? For local rules or emergency help, check your official city resources.";
  res.json({ answer, mode: "guide" });
});
module.exports = router;
