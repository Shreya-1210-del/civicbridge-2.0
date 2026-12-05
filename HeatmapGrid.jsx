import { useMemo, useState, useEffect } from "react";
import { CircleMarker, MapContainer, TileLayer, Tooltip, ZoomControl, useMap, useMapEvents } from "react-leaflet";
import "leaflet/dist/leaflet.css";

const CITY_NAMES = { 560: "Bengaluru", 110: "New Delhi", 400: "Mumbai", 600: "Chennai", 700: "Kolkata", 500: "Hyderabad" };
const INDIA = [[7.2, 68.2], [35.8, 97.6]];
const COLORS = { red: "#ff5d78", orange: "#ffad62", yellow: "#f3d36b", green: "#53d6ad" };
const areaTone = (n) => (n >= 8 ? "red" : n >= 4 ? "orange" : n >= 1 ? "yellow" : "green");
const cityTone = (n) => (n >= 40 ? "red" : n >= 20 ? "orange" : n >= 1 ? "yellow" : "green");

function ZoomWatch({ onZoom }) {
  const map = useMapEvents({ zoomend: () => onZoom(map.getZoom()) });
  return null;
}
function Fly({ view }) {
  const map = useMap();
  useEffect(() => {
    if (view) map.flyToBounds(view, { padding: [50, 50], duration: 1.2, maxZoom: 12 });
  }, [view, map]);
  return null;
}

export default function HeatmapGrid({ data, onSelect }) {
  const [zoom, setZoom] = useState(5);
  const [view, setView] = useState(null);
  const rows = useMemo(() => data.filter((r) => r.latitude != null && r.longitude != null), [data]);
  const cities = useMemo(() => {
    const g = {};
    rows.forEach((r) => { (g[String(r.pincode).slice(0, 3)] ||= []).push(r); });
    return Object.entries(g).map(([k, list]) => ({
      key: k, name: CITY_NAMES[k] || `Zone ${k}`, areas: list,
      lat: list.reduce((s, r) => s + r.latitude, 0) / list.length, lng: list.reduce((s, r) => s + r.longitude, 0) / list.length,
      open: list.reduce((s, r) => s + Number(r.open_count || 0), 0), total: list.reduce((s, r) => s + Number(r.issue_count || 0), 0),
      resolved: list.reduce((s, r) => s + Number(r.resolved_count || 0), 0),
      bounds: [[Math.min(...list.map((r) => r.latitude)), Math.min(...list.map((r) => r.longitude))], [Math.max(...list.map((r) => r.latitude)), Math.max(...list.map((r) => r.longitude))]]
    })).sort((a, b) => b.open - a.open);
  }, [rows]);
  const zoomed = zoom >= 8;
  const go = (c) => { setView(c ? c.bounds : INDIA); };

  return (
    <div className="hm-wrap">
      <div className="hm-tabs">
        <button type="button" className={!zoomed ? "on" : ""} onClick={() => go(null)}>All India</button>
        {cities.map((c) => <button key={c.key} type="button" onClick={() => go(c)}>{c.name} · {c.open}</button>)}
      </div>
      <div className="india-map">
        <MapContainer bounds={INDIA} minZoom={4} maxZoom={15} maxBounds={[[0, 60], [42, 105]]} zoomControl={false} scrollWheelZoom className="india-leaflet">
          <ZoomControl position="topright" />
          <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> &copy; CARTO' url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png" />
          <ZoomWatch onZoom={setZoom} />
          <Fly view={view} />
          {!zoomed && cities.map((c) => {
            const color = COLORS[cityTone(c.open)];
            return (
              <CircleMarker key={c.key} center={[c.lat, c.lng]} radius={9 + Math.sqrt(c.open) * 1.6} className={`glow-${cityTone(c.open) === "red" ? "critical" : cityTone(c.open) === "orange" ? "high" : "moderate"}`}
                pathOptions={{ color, fillColor: color, fillOpacity: 0.55, weight: 2 }}
                eventHandlers={{ click: () => { setView(c.bounds); onSelect({ city: c.name, pincode: `${c.areas.length} areas`, issue_count: c.total, resolved_count: c.resolved }); } }}>
                <Tooltip permanent direction="bottom" offset={[0, 6]} className="india-label"><b>{c.name}</b> {c.open}</Tooltip>
              </CircleMarker>
            );
          })}
          {zoomed && rows.map((r) => {
            const open = Number(r.open_count || 0), color = COLORS[areaTone(open)];
            return (
              <CircleMarker key={r.pincode} center={[r.latitude, r.longitude]} radius={7 + Math.min(open, 16) * 0.5} className={open >= 8 ? "glow-critical" : ""}
                pathOptions={{ color, fillColor: color, fillOpacity: 0.85, weight: 2 }}
                eventHandlers={{ click: () => onSelect({ ...r, city: r.area_name, issue_count: Number(r.issue_count || 0), resolved_count: Number(r.resolved_count || 0) }) }}>
                <Tooltip direction="top" opacity={1}><strong>{r.area_name}</strong><br />{open} open · {Number(r.resolved_count || 0)} resolved</Tooltip>
              </CircleMarker>
            );
          })}
        </MapContainer>
        <div className="map-sample-chip india-chip"><span /> SYNTHETIC DEMO DATA</div>
        <div className="hm-key">
          <span><i className="hm-red" />{zoomed ? "8+ open" : "40+ open"}</span>
          <span><i className="hm-orange" />{zoomed ? "4–7 open" : "20–39 open"}</span>
          <span><i className="hm-yellow" />{zoomed ? "1–3 open" : "1–19 open"}</span>
          <span><i className="hm-green" />none open</span>
        </div>
      </div>
    </div>
  );
}
