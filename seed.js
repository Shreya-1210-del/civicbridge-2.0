const bcrypt = require("bcryptjs");
const { initDb, run, get, all } = require("./db");
const { getUrgencyTier, runMatchingForIssue, generateContactToken } = require("./utils");

// Deterministic PRNG so every fresh install shows the same demo city.
function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const DAY = 864e5;
const ts = (ms) => new Date(Date.now() - ms).toISOString().slice(0, 19).replace("T", " ");
const tsAhead = (ms) => new Date(Date.now() + ms).toISOString().slice(0, 19).replace("T", " ");

// pincode, neighbourhood, lat, lng  (synthetic demo centroids, not ward geometry)
const AREAS = [
  ["560001", "MG Road", 12.9767, 77.5993], ["560002", "City Market", 12.9635, 77.5775], ["560003", "Malleshwaram", 13.0035, 77.5704],
  ["560011", "Jayanagar", 12.925, 77.5938], ["560034", "Koramangala", 12.9352, 77.6245], ["560038", "Indiranagar", 12.9784, 77.6408],
  ["560066", "Whitefield", 12.9698, 77.75], ["560100", "Electronic City", 12.8452, 77.6602], ["560078", "JP Nagar", 12.9063, 77.5857],
  ["560103", "Bellandur", 12.9304, 77.6784], ["560024", "Hebbal", 13.0358, 77.597], ["560043", "Kammanahalli", 13.016, 77.64],
  ["560076", "Bannerghatta Rd", 12.89, 77.597], ["560037", "Marathahalli", 12.9569, 77.7011],
  ["110001", "Connaught Place", 28.6315, 77.2167], ["110002", "Daryaganj", 28.6448, 77.241], ["110016", "Hauz Khas", 28.5494, 77.2001], ["110024", "Lajpat Nagar", 28.5677, 77.243],
  ["400001", "Fort", 18.9322, 72.8347], ["400050", "Bandra", 19.0596, 72.8295], ["400070", "Kurla", 19.0728, 72.8826], ["400092", "Borivali", 19.2307, 72.8567],
  ["600001", "Parrys", 13.0878, 80.2785], ["600020", "Adyar", 13.0067, 80.257], ["600040", "Anna Nagar", 13.085, 80.2101], ["600042", "Velachery", 12.9815, 80.218],
  ["700001", "BBD Bagh", 22.5726, 88.3512], ["700019", "Ballygunge", 22.5258, 88.366], ["700091", "Salt Lake", 22.5867, 88.417], ["700156", "New Town", 22.58, 88.48],
  ["500001", "Abids", 17.385, 78.475], ["500034", "Banjara Hills", 17.4156, 78.4347], ["500081", "Madhapur", 17.4486, 78.3908], ["500032", "Gachibowli", 17.4401, 78.3489]
];
const LANG = { 560: "Kannada,English", 110: "Hindi,English", 400: "Marathi,Hindi", 600: "Tamil,English", 700: "Bengali,English", 500: "Telugu,Urdu" };
const CATS = ["Medical", "Food", "Disaster", "Education", "Sanitation", "Infrastructure", "Livelihood", "Community Welfare"];
const TEXT = {
  Medical: ["Elderly residents need medicine delivery this week.", "Mobile health camp needed for a low-income lane.", "BP and insulin stock running short at a community clinic."],
  Food: ["Shelter is short of cooked meals for dozens of residents.", "Dry ration kits needed for daily-wage families.", "Community kitchen needs volunteers and supplies."],
  Disaster: ["Waterlogging in low-lying blocks after heavy rain.", "Fallen tree blocking a lane and a power line.", "Boundary wall collapse near homes after the storm."],
  Education: ["Volunteer tutors needed for board-exam students.", "Night school needs books and a safe study space.", "Digital literacy sessions needed for senior students."],
  Sanitation: ["Drain blockage causing stagnant water near the market.", "Garbage pile-up near the bus stop for several days.", "Public toilet block needs urgent repair and cleaning."],
  Infrastructure: ["Streetlights out across two lanes near a school.", "Deep pothole causing accidents at the junction.", "Broken footpath slabs near the metro entrance."],
  Livelihood: ["Mentors needed for a women's self-help group.", "Skilling workshop wanted for street vendors.", "Micro-loan counselling for small shopkeepers."],
  "Community Welfare": ["Senior citizen support camp needs on-ground volunteers.", "Blankets needed for cold nights at the shelter.", "Neighbourhood safety walk needs coordinators."]
};
const SKILLS = ["medical", "first aid", "community outreach", "food distribution", "logistics", "teaching", "education", "counseling", "sanitation", "public health", "disaster response", "infrastructure", "maintenance", "livelihood"];
const FIRST = ["Asha", "Ravi", "Nina", "Imran", "Pooja", "Arjun", "Divya", "Farhan", "Lakshmi", "Rohit", "Sneha", "Kabir", "Meghana", "Tarun", "Ayesha", "Vikram", "Priya", "Sanjay", "Ishita", "Naveen", "Rhea", "Harsh", "Kavya", "Omar", "Tanvi"];
const LAST = ["Rao", "Kumar", "Das", "Ali", "Shah", "Nair", "Menon", "Iyer", "Khan", "Reddy", "Sen", "Patil", "Joshi", "Bose", "Gupta", "Pillai"];
const RES = ["Food packets", "Drinking water", "Medical kits", "Education kits", "Hygiene kits", "Sanitation supplies", "Emergency kits", "Blankets"];
const POSTS = ["Medical camp this Friday at the community hall.", "Flood-prep volunteer orientation at 5 PM today.", "Ration kit distribution on Saturday, 10 AM.", "Tutor sign-ups open for board-exam prep.", "Drain clean-up drive this Sunday. Gloves provided.", "Blanket collection point open all week."];

async function resetTables() {
  for (const t of ["resource_allocations", "resource_inventory", "resource_areas", "pledges", "badges", "community_posts", "matches", "issues", "users"]) await run(`DELETE FROM ${t}`);
  await run("DELETE FROM sqlite_sequence WHERE name IN ('users','issues','matches','community_posts','badges','pledges','resource_inventory','resource_allocations')");
}

async function runSeed(reset = true) {
  await initDb();
  if (reset) await resetTables();
  for (const a of AREAS) {
    await run(`INSERT OR IGNORE INTO resource_areas (pincode, area_name, latitude, longitude, coordinate_note) VALUES (?, ?, ?, ?, 'Synthetic demo centroid; replace with verified ward geometry')`, a);
  }
  const existing = await get("SELECT COUNT(*) AS count FROM users");
  if (!reset && existing?.count > 0) return { skipped: true };

  const rand = rng(20261129);
  const pick = (a) => a[Math.floor(rand() * a.length)];
  const between = (a, b) => a + Math.floor(rand() * (b - a + 1));
  const hash = await bcrypt.hash("password123", 10);
  const addUser = async (anon, name, email, type, pincode, o = {}) =>
    (await run(
      `INSERT INTO users (anonymous_id, name, email, password_hash, user_type, pincode, skills, language, transport, availability, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      [anon, name, email, hash, type, pincode, JSON.stringify(o.skills || []), o.language || LANG[pincode.slice(0, 3)] || "English", o.transport || "none", o.availability || "daily", ts(between(20, 90) * DAY)]
    )).lastID;

  // NGOs: one per area. ngo1..ngo3 keep the original demo identities.
  const ngoByPin = {}, ngoIds = [];
  const ngoNames = ["Seva Trust", "Hope Collective", "Care Foundation"];
  const suffix = ["Relief Circle", "Neighbours Trust", "Seva Collective", "Care Network", "Aid Forum"];
  for (let i = 0; i < AREAS.length; i++) {
    const [pin, area] = AREAS[i];
    const id = await addUser(`ORG-${20001 + i}`, ngoNames[i] || `${area} ${suffix[i % 5]}`, `ngo${i + 1}@civicbridge.local`, "NGO", pin, { transport: "van" });
    ngoByPin[pin] = id; ngoIds.push(id);
  }

  // Volunteers: first five are fixed demo accounts, the rest are generated.
  const fixed = [
    ["Asha Rao", "560001", ["medical", "first aid", "community outreach"], "bike", "daily-evening"],
    ["Ravi Kumar", "560001", ["food distribution", "logistics"], "scooter", "weekends"],
    ["Nina Das", "560002", ["teaching", "education", "counseling"], "none", "daily-morning"],
    ["Imran Ali", "560003", ["sanitation", "public health", "disaster response"], "car", "daily-full"],
    ["Pooja Shah", "560003", ["infrastructure", "maintenance", "livelihood"], "bike", "weekends-evening"]
  ];
  const volIds = [];
  for (let i = 0; i < 90; i++) {
    const f = fixed[i];
    const area = f ? null : rand() < 0.6 ? pick(AREAS.slice(0, 14)) : pick(AREAS);
    const pin = f ? f[1] : area[0];
    const skills = f ? f[2] : [pick(SKILLS), pick(SKILLS), pick(SKILLS)].filter((s, j, a) => a.indexOf(s) === j);
    volIds.push(await addUser(`VOL-${10001 + i}`, f ? f[0] : `${pick(FIRST)} ${pick(LAST)}`, `vol${i + 1}@civicbridge.local`, "Volunteer", pin, {
      skills, transport: f ? f[3] : pick(["bike", "scooter", "car", "none"]),
      availability: f ? f[4] : pick(["daily-evening", "weekends", "daily-morning", "daily-full", "weekends-evening", "daily"])
    }));
  }

  // Community members
  const memberIds = [], memberByPin = {};
  for (let i = 0; i < 45; i++) {
    const pin = i === 0 ? "560001" : i === 1 ? "560002" : pick(AREAS)[0];
    const id = await addUser(`USR-${30001 + i}`, i === 0 ? "Kiran" : i === 1 ? "Meera" : pick(FIRST), `user${i + 1}@civicbridge.local`, "Community Member", pin);
    memberIds.push(id); (memberByPin[pin] ||= []).push(id);
  }

  // Issues: weighted so some neighbourhoods are hotspots and others are calm.
  const weights = AREAS.map((a) => (a[0].startsWith("560") ? 3 + rand() * 6 : 1 + rand() * 3));
  const total = weights.reduce((s, w) => s + w, 0);
  const pickArea = () => { let r = rand() * total; for (let i = 0; i < AREAS.length; i++) { r -= weights[i]; if (r <= 0) return AREAS[i]; } return AREAS[0]; };
  const insertIssue = async (n, o) =>
    (await run(
      `INSERT INTO issues (need_id, reporter_id, category, description, pincode, people_affected, photo_path, online_resolvable, urgency_tier, credibility_score, status, ngo_verified, created_at) VALUES (?,?,?,?,?,?,NULL,?,?,?,?,?,?)`,
      [`NEED-${50001 + n}`, o.reporter, o.category, o.description, o.pincode, o.people, o.online ? 1 : 0, getUrgencyTier(o.category), o.cred, o.status, o.verified ? 1 : 0, o.created]
    )).lastID;

  const issueIds = [];
  for (let n = 0; n < 360; n++) {
    const [pin] = pickArea(), category = pick(CATS), ageDays = 0.1 + Math.pow(rand(), 1.6) * 45;
    const resolved = ageDays > 2 && rand() < 0.45, verified = resolved || rand() < 0.7;
    issueIds.push(await insertIssue(n, {
      reporter: rand() < 0.15 ? ngoByPin[pin] : pick(memberByPin[pin] || memberIds), category, description: pick(TEXT[category]), pincode: pin,
      people: between(4, 140), online: rand() < 0.35, cred: verified ? between(70, 98) : between(35, 70),
      status: resolved ? "resolved" : "open", verified, created: ts(ageDays * DAY)
    }));
  }
  // A fresh critical report so the homepage map has a live incident to feature.
  issueIds.push(await insertIssue(360, {
    reporter: (memberByPin["560034"] || memberIds)[0], category: "Disaster", description: "Water main leak on 8th Cross is flooding the road and nearby homes.",
    pincode: "560034", people: 85, online: false, cred: 94, status: "open", verified: true, created: ts(12 * 60000)
  }));

  // Volunteer matching + progress states
  for (const id of issueIds) await runMatchingForIssue(id);
  const rows = await all(`SELECT m.id, m.issue_id, i.status AS istatus FROM matches m JOIN issues i ON i.id = m.issue_id ORDER BY m.issue_id, m.match_score DESC`);
  const first = new Map();
  for (const r of rows) if (!first.has(r.issue_id)) first.set(r.issue_id, r);
  for (const m of first.values()) {
    if (m.istatus === "resolved") await run("UPDATE matches SET status='completed', contact_token=?, token_expiry=? WHERE id=?", [generateContactToken(), ts(DAY), m.id]);
    else if (rand() < 0.3) await run("UPDATE matches SET status='accepted', contact_token=?, token_expiry=? WHERE id=?", [generateContactToken(), tsAhead(48 * 3600e3), m.id]);
  }
  // Make the primary demo volunteer's dashboard rich: pending, active and completed work.
  const have = new Set((await all("SELECT issue_id FROM matches WHERE volunteer_id=?", [volIds[0]])).map((r) => r.issue_id));
  let k = 0;
  for (const iss of await all("SELECT id, status FROM issues WHERE pincode='560001' ORDER BY id LIMIT 14")) {
    if (have.has(iss.id)) continue;
    const st = iss.status === "resolved" ? "completed" : k++ % 3 === 0 ? "accepted" : "pending";
    const demoBreakdown = JSON.stringify([
      { reason: "Same area", points: 30 },
      { reason: "Matching skills", points: 25 },
      { reason: "Availability fit", points: 20 }
    ]);
    await run("INSERT INTO matches (issue_id, volunteer_id, match_score, status, contact_token, token_expiry, score_breakdown) VALUES (?,?,?,?,?,?,?)",
      [iss.id, volIds[0], between(55, 95), st, st === "accepted" ? generateContactToken() : null, st === "accepted" ? tsAhead(48 * 3600e3) : null, demoBreakdown]);
  }
  const badges = [["First Responder", 0], ["Community Care Star", 0], ["Hunger Relief Champion", 1], ["Learning Ally", 2], ["Cleanliness Guardian", 3], ["Fix-It Volunteer", 4], ["Disaster Support Hero", 3]];
  for (const [name, v] of badges) await run("INSERT OR IGNORE INTO badges (volunteer_id, badge_name, awarded_at) VALUES (?,?,?)", [volIds[v], name, ts(between(1, 30) * DAY)]);

  // Resource inventory + allocations (stock is decremented consistently)
  const stock = {};
  for (const pin of Object.keys(ngoByPin)) {
    stock[pin] = [];
    for (const type of RES.slice().sort(() => rand() - 0.5).slice(0, 3)) {
      const qty = between(80, 400);
      const r = await run("INSERT INTO resource_inventory (ngo_id, pincode, resource_type, quantity_total, quantity_available) VALUES (?,?,?,?,?)", [ngoByPin[pin], pin, type, qty, qty]);
      stock[pin].push(r.lastID);
    }
    const open = await all("SELECT id FROM issues WHERE pincode=? AND status<>'resolved' AND ngo_verified=1 ORDER BY id LIMIT 4", [pin]);
    const done = await all("SELECT id FROM issues WHERE pincode=? AND status='resolved' AND ngo_verified=1 ORDER BY id LIMIT 2", [pin]);
    for (const [list, forced] of [[open, null], [done, "delivered"]]) {
      for (const iss of list) {
        const inv = pick(stock[pin]), qty = between(5, 30), roll = rand();
        const status = forced || (roll < 0.5 ? "allocated" : roll < 0.85 ? "delivered" : "cancelled");
        if (status !== "cancelled") {
          const u = await run("UPDATE resource_inventory SET quantity_available = quantity_available - ? WHERE id=? AND quantity_available >= ?", [qty, inv, qty]);
          if (!u.changes) continue;
        }
        await run("INSERT INTO resource_allocations (issue_id, inventory_id, allocated_by, quantity, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?)",
          [iss.id, inv, ngoByPin[pin], qty, status, ts(between(0, 20) * DAY), ts(between(0, 5) * DAY)]);
      }
    }
  }

  // Pledges on online-resolvable open issues
  for (const iss of await all("SELECT id FROM issues WHERE online_resolvable=1 AND status<>'resolved'")) {
    for (let j = between(2, 10); j > 0; j--)
      await run("INSERT INTO pledges (issue_id, pledger_id, amount_mock, created_at) VALUES (?,?,?,?)", [iss.id, pick(memberIds.concat(volIds)), pick([50, 100, 250, 500]), ts(between(0, 25) * DAY)]);
  }
  // NGO announcements
  for (let i = 0; i < 30; i++) {
    const pin = pick(AREAS)[0];
    await run("INSERT INTO community_posts (author_id, pincode, content, post_type, created_at) VALUES (?,?,?,'announcement',?)", [ngoByPin[pin], pin, pick(POSTS), ts(between(0, 14) * DAY)]);
  }
  return { ok: true };
}

if (require.main === module) {
  runSeed(true).then(() => { console.log("Seeded CivicBridge demo data."); process.exit(0); }).catch((e) => { console.error("Seed failed:", e); process.exit(1); });
}
module.exports = { runSeed };
