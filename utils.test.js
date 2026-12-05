/**
 * Lightweight checks for the matching scorer.
 * Run: node backend/utils.test.js
 */
const assert = require("assert");

// Inline the pure pieces we care about (no DB) so this runs without a server.
const CATEGORY_SKILL = {
  Medical: ["medical", "first aid", "healthcare"],
  Food: ["food distribution", "logistics", "nutrition"],
  Disaster: ["disaster response", "rescue", "coordination"]
};

function parseSkills(raw) {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.map((s) => String(s).toLowerCase());
  } catch (_err) {
    return String(raw).split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  }
  return [];
}

function availabilityMatch(availability = "", urgencyTier = "") {
  const val = availability.toLowerCase();
  if (urgencyTier.includes("Tier 1")) return val.includes("full") || val.includes("daily") || val.includes("evening");
  if (urgencyTier.includes("Tier 2")) return val.includes("evening") || val.includes("weekend") || val.includes("daily");
  return val.length > 0;
}

function scorePure(volunteer, issue) {
  let score = 0;
  const breakdown = [];
  if (volunteer.pincode === issue.pincode) { score += 30; breakdown.push({ reason: "Same area", points: 30 }); }
  const skills = parseSkills(volunteer.skills);
  const expected = CATEGORY_SKILL[issue.category] || [];
  if (skills.some((s) => expected.some((e) => s.includes(e)))) { score += 25; breakdown.push({ reason: "Matching skills", points: 25 }); }
  if (availabilityMatch(volunteer.availability, issue.urgency_tier)) { score += 20; breakdown.push({ reason: "Availability fit", points: 20 }); }
  return { score, breakdown };
}

const vol = { pincode: "560034", skills: '["first aid","medical"]', availability: "daily evenings" };
const issue = { pincode: "560034", category: "Medical", urgency_tier: "Tier 1 (Critical)" };
const r = scorePure(vol, issue);
assert.strictEqual(r.score, 75, "same area + skills + availability");
assert.ok(r.breakdown.some((b) => b.reason === "Same area" && b.points === 30));
assert.ok(r.breakdown.some((b) => b.reason === "Matching skills" && b.points === 25));
assert.ok(r.breakdown.some((b) => b.reason === "Availability fit" && b.points === 20));

const far = scorePure({ ...vol, pincode: "110001" }, issue);
assert.strictEqual(far.score, 45, "skills + availability only");

console.log("utils.test.js: all assertions passed");
