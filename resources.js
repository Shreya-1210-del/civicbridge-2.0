const express = require("express");
const { all, get, run } = require("../db");
const { authRequired, roleRequired } = require("../middleware/auth");

const router = express.Router();
const ngoOnly = [authRequired, roleRequired(["NGO"])];

function classifyArea(urgencyLevel, openIssues, available) {
  if (!openIssues) return available > 0 ? "available" : "fulfilled";
  if (urgencyLevel >= 3) return "critical";
  if (urgencyLevel === 2) return "high";
  return "moderate";
}

async function readAreas(pincode) {
  const params = pincode ? [String(pincode)] : [];
  const where = pincode ? "WHERE a.pincode = ?" : "";
  const rows = await all(
    `SELECT
      a.pincode, a.area_name, a.latitude, a.longitude, a.coordinate_note,
      COUNT(DISTINCT CASE WHEN i.status <> 'resolved' THEN i.id END) AS open_issue_count,
      COALESCE(SUM(CASE WHEN i.status <> 'resolved' THEN i.people_affected ELSE 0 END), 0) AS people_affected,
      COALESCE(MAX(CASE WHEN i.status <> 'resolved' AND i.urgency_tier = 'Tier 1 (Critical)' THEN 3 WHEN i.status <> 'resolved' AND i.urgency_tier = 'Tier 2 (High)' THEN 2 WHEN i.status <> 'resolved' THEN 1 ELSE 0 END), 0) AS urgency_level,
      COALESCE((SELECT SUM(ra.quantity) FROM resource_allocations ra JOIN issues ai ON ai.id = ra.issue_id WHERE ai.pincode = a.pincode AND ra.status IN ('allocated','delivered')), 0) AS allocated_units,
      COALESCE((SELECT SUM(ra.quantity) FROM resource_allocations ra JOIN issues ai ON ai.id = ra.issue_id WHERE ai.pincode = a.pincode AND ra.status = 'allocated'), 0) AS in_progress_units,
      COALESCE((SELECT SUM(ra.quantity) FROM resource_allocations ra JOIN issues ai ON ai.id = ra.issue_id WHERE ai.pincode = a.pincode AND ra.status = 'delivered'), 0) AS delivered_units,
      COALESCE((SELECT SUM(ri.quantity_available) FROM resource_inventory ri WHERE ri.pincode = a.pincode), 0) AS available_units
    FROM resource_areas a
    LEFT JOIN issues i ON i.pincode = a.pincode
    ${where}
    GROUP BY a.pincode, a.area_name, a.latitude, a.longitude, a.coordinate_note
    ORDER BY a.area_name`,
    params
  );

  return rows.map((row) => {
    const peopleAffected = Number(row.people_affected || 0);
    const allocated = Number(row.allocated_units || 0);
    const available = Number(row.available_units || 0);
    const openIssues = Number(row.open_issue_count || 0);
    return {
      ...row,
      people_affected: peopleAffected,
      allocated_units: allocated,
      in_progress_units: Number(row.in_progress_units || 0),
      delivered_units: Number(row.delivered_units || 0),
      available_units: available,
      status: classifyArea(Number(row.urgency_level || 0), openIssues, available)
    };
  });
}

router.get("/overview", ...ngoOnly, async (_req, res) => {
  try {
    const [issueStats, inventoryStats, allocationStats, areas] = await Promise.all([
      get(`SELECT COUNT(*) AS open_issues, COALESCE(SUM(people_affected),0) AS people_affected
           FROM issues WHERE status <> 'resolved'`),
      get("SELECT COALESCE(SUM(quantity_available),0) AS available_units FROM resource_inventory"),
      get("SELECT COALESCE(SUM(quantity),0) AS allocated_units FROM resource_allocations WHERE status IN ('allocated','delivered')"),
      readAreas()
    ]);
    return res.json({
      open_issues: Number(issueStats?.open_issues || 0),
      people_affected: Number(issueStats?.people_affected || 0),
      available_units: Number(inventoryStats?.available_units || 0),
      allocated_units: Number(allocationStats?.allocated_units || 0),
      critical_areas: areas.filter((area) => area.status === "critical").length
    });
  } catch (error) {
    return res.status(500).json({ message: "Failed to load resource overview", error: error.message });
  }
});

router.get("/areas", ...ngoOnly, async (_req, res) => {
  try {
    return res.json({ areas: await readAreas() });
  } catch (error) {
    return res.status(500).json({ message: "Failed to load resource areas", error: error.message });
  }
});

router.get("/areas/:pincode", ...ngoOnly, async (req, res) => {
  try {
    const [areas, issues] = await Promise.all([
      readAreas(req.params.pincode),
      all(`SELECT id, need_id, category, description, pincode, people_affected, urgency_tier, status, ngo_verified, created_at
           FROM issues WHERE pincode = ? ORDER BY CASE WHEN status = 'resolved' THEN 1 ELSE 0 END, created_at DESC`, [String(req.params.pincode)])
    ]);
    if (!areas.length) return res.status(404).json({ message: "Area not found" });
    return res.json({ ...areas[0], issues });
  } catch (error) {
    return res.status(500).json({ message: "Failed to load area details", error: error.message });
  }
});

router.get("/inventory", ...ngoOnly, async (req, res) => {
  try {
    const inventory = await all(
      `SELECT id, pincode, resource_type, quantity_total, quantity_available, updated_at
       FROM resource_inventory WHERE ngo_id = ? ORDER BY updated_at DESC`,
      [req.user.id]
    );
    return res.json({ inventory });
  } catch (error) {
    return res.status(500).json({ message: "Failed to load inventory", error: error.message });
  }
});

router.get("/allocations", ...ngoOnly, async (req, res) => {
  try {
    const allocations = await all(
      `SELECT ra.id, ra.quantity, ra.status, ra.created_at, i.need_id, i.category,
              ri.resource_type, ri.pincode
       FROM resource_allocations ra
       JOIN issues i ON i.id = ra.issue_id
       JOIN resource_inventory ri ON ri.id = ra.inventory_id
       WHERE ra.allocated_by = ?
       ORDER BY ra.created_at DESC LIMIT 12`,
      [req.user.id]
    );
    return res.json({ allocations });
  } catch (error) {
    return res.status(500).json({ message: "Failed to load allocations", error: error.message });
  }
});

router.post("/inventory", ...ngoOnly, async (req, res) => {
  try {
    const resourceType = String(req.body.resource_type || "").trim();
    const quantity = Number(req.body.quantity);
    const pincode = String(req.body.pincode || req.user.pincode);
    if (!resourceType || resourceType.length > 80 || !Number.isInteger(quantity) || quantity < 1 || quantity > 1000000) {
      return res.status(400).json({ message: "Provide a resource type and a valid positive whole-number quantity" });
    }
    if (pincode !== String(req.user.pincode)) {
      return res.status(403).json({ message: "You can register inventory only for your registered pincode" });
    }
    await run(
      `INSERT INTO resource_inventory (ngo_id, pincode, resource_type, quantity_total, quantity_available)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(ngo_id, pincode, resource_type) DO UPDATE SET
         quantity_total = quantity_total + excluded.quantity_total,
         quantity_available = quantity_available + excluded.quantity_available,
         updated_at = CURRENT_TIMESTAMP`,
      [req.user.id, pincode, resourceType, quantity, quantity]
    );
    const item = await get("SELECT * FROM resource_inventory WHERE ngo_id = ? AND pincode = ? AND resource_type = ?", [req.user.id, pincode, resourceType]);
    return res.status(201).json(item);
  } catch (error) {
    return res.status(500).json({ message: "Failed to save inventory", error: error.message });
  }
});

router.post("/allocate", ...ngoOnly, async (req, res) => {
  const issueId = Number(req.body.issue_id);
  const inventoryId = Number(req.body.inventory_id);
  const quantity = Number(req.body.quantity);
  if (!Number.isInteger(issueId) || !Number.isInteger(inventoryId) || !Number.isInteger(quantity) || quantity < 1) {
    return res.status(400).json({ message: "Issue, inventory and a positive whole-number quantity are required" });
  }

  try {
    const [issue, stock] = await Promise.all([
      get("SELECT * FROM issues WHERE id = ?", [issueId]),
      get("SELECT * FROM resource_inventory WHERE id = ? AND ngo_id = ?", [inventoryId, req.user.id])
    ]);
    if (!issue) return res.status(404).json({ message: "Community need not found" });
    if (!stock) return res.status(404).json({ message: "Your inventory item was not found" });
    if (issue.status === "resolved") return res.status(409).json({ message: "Cannot allocate resources to a resolved issue" });
    if (!issue.ngo_verified) return res.status(409).json({ message: "Verify this community need before allocating resources" });
    if (String(issue.pincode) !== String(req.user.pincode) || String(stock.pincode) !== String(issue.pincode)) {
      return res.status(403).json({ message: "Allocation is limited to your registered area and your own inventory" });
    }
    if (stock.quantity_available < quantity) return res.status(409).json({ message: "Insufficient available inventory" });

    await run("BEGIN IMMEDIATE TRANSACTION");
    try {
      const latestIssue = await get("SELECT status, ngo_verified FROM issues WHERE id = ?", [issueId]);
      if (!latestIssue || latestIssue.status === "resolved") throw new Error("This community need is no longer open");
      if (!latestIssue.ngo_verified) throw new Error("Verify this community need before allocating resources");
      const update = await run(
        "UPDATE resource_inventory SET quantity_available = quantity_available - ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND quantity_available >= ?",
        [quantity, inventoryId, quantity]
      );
      if (!update.changes) throw new Error("Inventory changed before allocation. Refresh and try again.");
      const result = await run(
        "INSERT INTO resource_allocations (issue_id, inventory_id, allocated_by, quantity, status) VALUES (?, ?, ?, ?, 'allocated')",
        [issueId, inventoryId, req.user.id, quantity]
      );
      await run("COMMIT");
      const allocation = await get(
        `SELECT ra.*, i.need_id, ri.resource_type FROM resource_allocations ra
         JOIN issues i ON i.id = ra.issue_id JOIN resource_inventory ri ON ri.id = ra.inventory_id WHERE ra.id = ?`,
        [result.lastID]
      );
      return res.status(201).json(allocation);
    } catch (transactionError) {
      await run("ROLLBACK");
      throw transactionError;
    }
  } catch (error) {
    const status = /Inventory changed|no longer open|Verify this community need/i.test(error.message) ? 409 : 500;
    return res.status(status).json({ message: error.message || "Resource allocation failed" });
  }
});

router.patch("/allocations/:id/status", ...ngoOnly, async (req, res) => {
  const status = String(req.body.status || "");
  if (!["allocated", "delivered", "cancelled"].includes(status)) {
    return res.status(400).json({ message: "Status must be allocated, delivered or cancelled" });
  }
  try {
    const allocation = await get("SELECT * FROM resource_allocations WHERE id = ? AND allocated_by = ?", [Number(req.params.id), req.user.id]);
    if (!allocation) return res.status(404).json({ message: "Allocation not found" });
    if (allocation.status === "cancelled") return res.status(409).json({ message: "Cancelled allocations cannot be changed" });
    if (allocation.status === "delivered" && status !== "delivered") return res.status(409).json({ message: "Delivered allocations cannot be reversed" });
    await run("BEGIN IMMEDIATE TRANSACTION");
    try {
      const current = await get("SELECT * FROM resource_allocations WHERE id = ? AND allocated_by = ?", [allocation.id, req.user.id]);
      if (!current) throw new Error("Allocation not found");
      if (current.status === "cancelled") throw new Error("Cancelled allocations cannot be changed");
      if (current.status === "delivered" && status !== "delivered") throw new Error("Delivered allocations cannot be reversed");
      if (status === "cancelled" && current.status === "allocated") {
        await run("UPDATE resource_inventory SET quantity_available = quantity_available + ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", [current.quantity, current.inventory_id]);
      }
      await run("UPDATE resource_allocations SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", [status, current.id]);
      await run("COMMIT");
    } catch (transactionError) {
      await run("ROLLBACK");
      throw transactionError;
    }
    return res.json(await get("SELECT * FROM resource_allocations WHERE id = ?", [allocation.id]));
  } catch (error) {
    const conflict = /cannot be changed|cannot be reversed|not found/i.test(error.message);
    return res.status(conflict ? 409 : 500).json({ message: error.message || "Failed to update allocation" });
  }
});

module.exports = router;
