import { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, AlertTriangle, Boxes, CheckCircle2, ChevronRight, Clock3, MapPin, PackagePlus, RefreshCw, ShieldCheck, Truck, Users } from "lucide-react";
import { toast } from "react-toastify";
import api from "../../services/api";
import { useAuth } from "../../context/AuthContext";
import ResourceMap from "./ResourceMap";
import StatCard from "./StatCard";

const RESOURCE_TYPES = ["Food packets", "Drinking water", "Medical kits", "Blankets", "Hygiene kits", "Education kits", "Emergency kits", "Sanitation supplies"];
const statusLabel = { critical: "Critical urgency", high: "High urgency", moderate: "Moderate urgency", fulfilled: "No open issues", available: "Available stock" };

function formatNumber(value) {
  return Number(value || 0).toLocaleString("en-IN");
}

export default function CommandCenter() {
  const { user } = useAuth();
  const [overview, setOverview] = useState(null);
  const [areas, setAreas] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [allocations, setAllocations] = useState([]);
  const [selectedArea, setSelectedArea] = useState(null);
  const [mapMode, setMapMode] = useState("needs");
  const [areaDetails, setAreaDetails] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [showInventoryForm, setShowInventoryForm] = useState(false);
  const [inventoryForm, setInventoryForm] = useState({ resource_type: RESOURCE_TYPES[0], quantity: "" });
  const [allocationForm, setAllocationForm] = useState({ issue_id: "", inventory_id: "", quantity: "" });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async (quiet = false) => {
    if (quiet) setRefreshing(true);
    else setLoading(true);
    setError("");
    try {
      const [overviewRes, areasRes, inventoryRes, allocationsRes] = await Promise.all([
        api.get("/resources/overview"),
        api.get("/resources/areas"),
        api.get("/resources/inventory"),
        api.get("/resources/allocations")
      ]);
      setOverview(overviewRes.data);
      setAreas(areasRes.data.areas || []);
      setInventory(inventoryRes.data.inventory || []);
      setAllocations(allocationsRes.data.allocations || []);
      setSelectedArea((current) => {
        if (!current) return areasRes.data.areas?.find((area) => area.pincode === String(user?.pincode)) || areasRes.data.areas?.[0] || null;
        return areasRes.data.areas?.find((area) => area.pincode === current.pincode) || null;
      });
    } catch (err) {
      setError(err.response?.data?.message || "Could not load resource intelligence. Check that the backend is running and database is seeded.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.pincode]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    setAreaDetails(null);
    setAllocationForm({ issue_id: "", inventory_id: "", quantity: "" });
    if (!selectedArea?.pincode) return;
    let active = true;
    api.get(`/resources/areas/${encodeURIComponent(selectedArea.pincode)}`)
      .then(({ data }) => { if (active) setAreaDetails(data); })
      .catch(() => { if (active) setAreaDetails(null); });
    return () => { active = false; };
  }, [selectedArea?.pincode]);

  const criticalAreas = useMemo(() => areas.filter((area) => area.status === "critical" || area.status === "high").sort((a, b) => (b.urgency_level - a.urgency_level) || (b.people_affected - a.people_affected)), [areas]);

  const addInventory = async (event) => {
    event.preventDefault();
    const quantity = Number(inventoryForm.quantity);
    if (!Number.isInteger(quantity) || quantity <= 0) return toast.error("Enter a valid quantity greater than zero.");
    setSaving(true);
    try {
      await api.post("/resources/inventory", { ...inventoryForm, quantity, pincode: user.pincode });
      toast.success("Resource inventory updated");
      setInventoryForm({ resource_type: RESOURCE_TYPES[0], quantity: "" });
      setShowInventoryForm(false);
      await load(true);
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not update inventory");
    } finally { setSaving(false); }
  };

  const allocateResource = async (event) => {
    event.preventDefault();
    const quantity = Number(allocationForm.quantity);
    if (!allocationForm.issue_id || !allocationForm.inventory_id || !Number.isInteger(quantity) || quantity <= 0) {
      return toast.error("Choose an issue, inventory item and valid quantity.");
    }
    setSaving(true);
    try {
      await api.post("/resources/allocate", {
        issue_id: Number(allocationForm.issue_id),
        inventory_id: Number(allocationForm.inventory_id),
        quantity
      });
      toast.success("Resource allocation recorded");
      setAllocationForm({ issue_id: "", inventory_id: "", quantity: "" });
      await load(true);
      if (selectedArea) {
        const { data } = await api.get(`/resources/areas/${encodeURIComponent(selectedArea.pincode)}`);
        setAreaDetails(data);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Allocation could not be completed");
    } finally { setSaving(false); }
  };

  const updateAllocation = async (id, status) => {
    try {
      await api.patch(`/resources/allocations/${id}/status`, { status });
      toast.success(status === "delivered" ? "Delivery marked complete" : "Allocation cancelled and stock returned");
      await load(true);
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not update allocation status");
    }
  };

  const areaIssues = areaDetails?.issues || [];
  const allocatableInventory = inventory.filter((item) => item.quantity_available > 0 && (!selectedArea || item.pincode === selectedArea.pincode));

  return (
    <div className="cb-command-page">
      <header className="cb-command-header">
        <div>
          <div className="cb-eyebrow"><span className="cb-live-dot" /> CIVICBRIDGE / OPERATIONS INTELLIGENCE</div>
          <h1>Command Center<span>.</span></h1>
          <p>See where communities need support. Coordinate resources. Track outcomes.</p>
        </div>
        <div className="cb-header-actions">
          <div className="cb-operator"><span className="cb-operator-avatar">{(user?.name || user?.anonymous_id || "O").slice(0, 1).toUpperCase()}</span><span><strong>{user?.name || user?.anonymous_id || "Operator"}</strong><small>{user?.user_type || "Civic operator"}</small></span></div>
          <button className="cb-icon-button" type="button" onClick={() => load(true)} title="Refresh data" aria-label="Refresh data"><RefreshCw size={17} className={refreshing ? "cb-spin" : ""} /></button>
        </div>
      </header>

      {error && <div className="cb-error-banner"><AlertTriangle size={18} /><span>{error}</span><button type="button" onClick={() => load()}>Retry</button></div>}

      <section className="cb-stat-grid" aria-label="Resource overview">
        <StatCard label="Critical areas" value={overview?.critical_areas} detail="Need immediate attention" icon={AlertTriangle} tone="red" />
        <StatCard label="Reported people affected" value={overview?.people_affected} detail="Sum reported across open issues" icon={Users} tone="orange" />
        <StatCard label="Resources available" value={overview?.available_units} detail="Across registered NGO stock" icon={Boxes} tone="blue" />
        <StatCard label="Units allocated" value={overview?.allocated_units} detail="Recorded against open needs" icon={CheckCircle2} tone="green" />
      </section>

      <section className="cb-main-grid">
        <div className="cb-panel cb-map-panel">
          <div className="cb-panel-heading">
            <div><div className="cb-eyebrow">GEOSPATIAL OVERVIEW</div><h2>Community resource map</h2><p>Marker colours reflect the highest open-issue urgency in each area. Select a marker to inspect stock and reports.</p></div>
            <div className="cb-map-controls">
              <div className="cb-map-mode-switch" role="group" aria-label="Map colour mode">
                <button type="button" className={mapMode === "needs" ? "active" : ""} onClick={() => setMapMode("needs")}>Need urgency</button>
                <button type="button" className={mapMode === "allocation" ? "active" : ""} onClick={() => setMapMode("allocation")}>Resource allocation</button>
              </div>
              <span className="cb-map-status"><span className="cb-live-dot" /> CONNECTED DATA</span>
            </div>
          </div>
          {loading ? <div className="cb-loading"><span className="cb-spinner" />Loading resource geography…</div> : <ResourceMap areas={areas} selectedArea={selectedArea} onSelect={setSelectedArea} mode={mapMode} />}
          <div className="cb-legend">
            {(mapMode === "needs"
              ? [['critical','#fb5364','Critical urgency'],['high','#fb923c','High urgency'],['moderate','#facc15','Moderate urgency'],['fulfilled','#34d399','No open issues']]
              : [['critical','#fb5364','Open need / no stock'],['progress','#a78bfa','Allocation in progress'],['available','#38bdf8','Stock available'],['fulfilled','#34d399','Delivered / no open needs']]
            ).map(([key,color,label]) => <span key={key}><i style={{ background: color }} />{label}</span>)}
          </div>
        </div>

        <aside className="cb-panel cb-needs-panel">
          <div className="cb-panel-heading cb-panel-heading-compact"><div><div className="cb-eyebrow">PRIORITY QUEUE</div><h2>Needs attention</h2></div><span className="cb-count-pill">{criticalAreas.length}</span></div>
          <div className="cb-priority-list">
            {criticalAreas.length ? criticalAreas.slice(0, 6).map((area) => (
              <button type="button" key={area.pincode} className={`cb-priority-item ${selectedArea?.pincode === area.pincode ? "is-selected" : ""}`} onClick={() => setSelectedArea(area)}>
                <span className={`cb-priority-indicator status-${area.status}`} />
                <span className="cb-priority-copy"><strong>{area.area_name}</strong><small>{area.open_issue_count} open reports · {area.people_affected} people affected · PIN {area.pincode}</small></span>
                <ChevronRight size={16} />
              </button>
            )) : <div className="cb-empty-state"><ShieldCheck size={24} /><strong>No critical areas</strong><span>Priority areas will appear here when demand is recorded.</span></div>}
          </div>
          <div className="cb-panel-divider" />
          <div className="cb-panel-heading cb-panel-heading-compact"><div><div className="cb-eyebrow">SELECTED ZONE</div><h2>{selectedArea?.area_name || "Area details"}</h2></div><MapPin size={17} className="cb-muted-icon" /></div>
          {selectedArea ? <div className="cb-zone-summary">
            <div className="cb-zone-status"><span className={`cb-status-dot status-${selectedArea.status}`} />{statusLabel[selectedArea.status] || "Needs assessment"}</div>
            <div className="cb-zone-metrics"><div><strong>{formatNumber(selectedArea.open_issue_count)}</strong><small>Open reports</small></div><div><strong>{formatNumber(selectedArea.people_affected)}</strong><small>Reported affected</small></div><div><strong>{formatNumber(selectedArea.allocated_units)}</strong><small>Resource units allocated</small></div></div>
            <div className="cb-zone-status cb-zone-stock"><span className="cb-status-dot status-available" />{formatNumber(selectedArea.available_units)} resource units available in this area</div>
          </div> : <p className="cb-muted-copy">Select a mapped area to see its resource status.</p>}
        </aside>
      </section>

      <section className="cb-bottom-grid">
        <div className="cb-panel cb-work-panel">
          <div className="cb-panel-heading"><div><div className="cb-eyebrow">RESOURCE OPERATIONS</div><h2>Allocation workspace</h2><p>Register stock and assign available resources to verified community needs.</p></div><button type="button" className="cb-secondary-button" onClick={() => setShowInventoryForm((value) => !value)}><PackagePlus size={16} /> Add inventory</button></div>
          {showInventoryForm && <form className="cb-inline-form" onSubmit={addInventory}>
            <label>Resource type<select value={inventoryForm.resource_type} onChange={(e) => setInventoryForm({ ...inventoryForm, resource_type: e.target.value })}>{RESOURCE_TYPES.map((type) => <option key={type}>{type}</option>)}</select></label>
            <label>Quantity<input type="number" min="1" step="1" value={inventoryForm.quantity} onChange={(e) => setInventoryForm({ ...inventoryForm, quantity: e.target.value })} placeholder="e.g. 100" required /></label>
            <button className="cb-primary-button" disabled={saving}>{saving ? "Saving…" : "Save stock"}</button>
          </form>}
          <form className="cb-allocation-form" onSubmit={allocateResource}>
            <label>Community need<select value={allocationForm.issue_id} onChange={(e) => setAllocationForm({ ...allocationForm, issue_id: e.target.value })}><option value="">Select an open issue</option>{areaIssues.filter((issue) => issue.status !== "resolved" && issue.ngo_verified).map((issue) => <option key={issue.id} value={issue.id}>{issue.need_id} · {issue.category}</option>)}</select></label>
            <label>Your available stock<select value={allocationForm.inventory_id} onChange={(e) => setAllocationForm({ ...allocationForm, inventory_id: e.target.value })}><option value="">Select inventory</option>{allocatableInventory.map((item) => <option key={item.id} value={item.id}>{item.resource_type} · {item.quantity_available} available</option>)}</select></label>
            <label>Quantity<input type="number" min="1" step="1" value={allocationForm.quantity} onChange={(e) => setAllocationForm({ ...allocationForm, quantity: e.target.value })} placeholder="Units" required /></label>
            <button className="cb-primary-button" disabled={saving || !areaIssues.length || !allocatableInventory.length}>{saving ? "Allocating…" : "Allocate resources"}<ChevronRight size={16} /></button>
          </form>
          {!areaIssues.length && <p className="cb-form-note">Select an area with open needs to load eligible issues.</p>}
          {areaIssues.length > 0 && !areaIssues.some((issue) => issue.status !== "resolved" && issue.ngo_verified) && <p className="cb-form-note">An NGO must verify an issue before resources can be allocated to it.</p>}
        </div>

        <div className="cb-panel cb-stock-panel">
          <div className="cb-panel-heading cb-panel-heading-compact"><div><div className="cb-eyebrow">YOUR INVENTORY</div><h2>Available stock</h2></div><Boxes size={18} className="cb-muted-icon" /></div>
          {inventory.length ? <div className="cb-stock-list">{inventory.slice(0, 5).map((item) => <div className="cb-stock-row" key={item.id}><span className="cb-stock-icon"><Truck size={16} /></span><span className="cb-stock-copy"><strong>{item.resource_type}</strong><small>PIN {item.pincode}</small></span><strong className="cb-stock-quantity">{formatNumber(item.quantity_available)}</strong></div>)}</div> : <div className="cb-empty-state cb-empty-small"><PackagePlus size={22} /><strong>No inventory registered</strong><span>Add your first resource stock to enable allocation.</span></div>}
          <div className="cb-panel-divider" />
          <div className="cb-panel-heading cb-panel-heading-compact"><div><div className="cb-eyebrow">FULFILMENT TRACKER</div><h2>Recent allocations</h2></div><Truck size={17} className="cb-muted-icon" /></div>
          {allocations.length ? <div className="cb-allocation-list">{allocations.slice(0, 4).map((allocation) => <div className="cb-allocation-row" key={allocation.id}><div className="cb-allocation-copy"><strong>{allocation.resource_type} · {allocation.quantity}</strong><small>{allocation.need_id} · {allocation.status}</small></div>{allocation.status === "allocated" && <div className="cb-allocation-actions"><button type="button" onClick={() => updateAllocation(allocation.id, "delivered")}>Delivered</button><button type="button" onClick={() => updateAllocation(allocation.id, "cancelled")}>Cancel</button></div>}</div>)}</div> : <p className="cb-form-note">No allocations recorded yet.</p>}
          <div className="cb-panel-divider" />
          <div className="cb-activity-line"><Activity size={15} /><span>Data refreshes when you update inventory or allocations.</span></div>
          <div className="cb-activity-line"><Clock3 size={15} /><span>Allocation records are stored with timestamps.</span></div>
        </div>
      </section>
      <footer className="cb-command-footer"><span>CIVICBRIDGE INTELLIGENCE SYSTEM</span><span>Area coordinates are approximate demo centroids unless verified by an operator.</span></footer>
    </div>
  );
}
