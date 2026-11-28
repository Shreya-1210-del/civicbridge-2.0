import { useEffect } from "react";
import {
  CircleMarker,
  MapContainer,
  TileLayer,
  Tooltip,
  useMap,
  ZoomControl
} from "react-leaflet";
import "leaflet/dist/leaflet.css";

const STATUS_COLORS = {
  critical: "#fb5364",
  high: "#fb923c",
  moderate: "#facc15",
  fulfilled: "#34d399",
  available: "#38bdf8",
  progress: "#a78bfa"
};

function MapViewport({ areas }) {
  const map = useMap();
  useEffect(() => {
    if (!areas.length) return;
    const valid = areas.filter((area) => area.latitude !== null && area.latitude !== undefined && area.longitude !== null && area.longitude !== undefined && Number.isFinite(Number(area.latitude)) && Number.isFinite(Number(area.longitude)) && Math.abs(Number(area.latitude)) <= 90 && Math.abs(Number(area.longitude)) <= 180);
    if (valid.length > 1) {
      map.fitBounds(valid.map((area) => [Number(area.latitude), Number(area.longitude)]), { padding: [48, 48], maxZoom: 13 });
    } else if (valid[0]) {
      map.setView([Number(valid[0].latitude), Number(valid[0].longitude)], 12);
    }
  }, [areas, map]);
  return null;
}

export default function ResourceMap({ areas = [], selectedArea, onSelect, mode = "needs" }) {
  const plottedAreas = areas.filter((area) => area.latitude !== null && area.latitude !== undefined && area.longitude !== null && area.longitude !== undefined && Number.isFinite(Number(area.latitude)) && Number.isFinite(Number(area.longitude)) && Math.abs(Number(area.latitude)) <= 90 && Math.abs(Number(area.longitude)) <= 180);

  return (
    <div className="cb-map-shell">
      <MapContainer center={[12.9767, 77.5993]} zoom={11} zoomControl={false} scrollWheelZoom className="cb-leaflet-map">
        <ZoomControl position="topright" />
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; CARTO'
          url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
        />
        <MapViewport areas={plottedAreas} />
        {plottedAreas.map((area) => {
          const allocationStatus = area.in_progress_units > 0 ? "progress" : area.delivered_units > 0 ? "fulfilled" : area.available_units > 0 ? "available" : area.open_issue_count > 0 ? "critical" : "fulfilled";
          const markerStatus = mode === "allocation" ? allocationStatus : area.status;
          const color = STATUS_COLORS[markerStatus] || STATUS_COLORS.available;
          const active = selectedArea?.pincode === area.pincode;
          return (
            <CircleMarker
              key={area.pincode}
              center={[Number(area.latitude), Number(area.longitude)]}
              radius={active ? 15 : area.status === "critical" ? 12 : 9}
              pathOptions={{ color, fillColor: color, fillOpacity: active ? 0.95 : 0.72, weight: active ? 4 : 2 }}
              eventHandlers={{
                click: () => onSelect(area),
                mouseover: (event) => {
                  event.target.setRadius(active ? 19 : 16);
                  event.target.setStyle({ fillOpacity: 1, weight: 4 });
                },
                mouseout: (event) => {
                  event.target.setRadius(active ? 15 : area.status === "critical" ? 12 : 9);
                  event.target.setStyle({ fillOpacity: active ? 0.95 : 0.72, weight: active ? 4 : 2 });
                }
              }}
            >
              <Tooltip direction="top" offset={[0, -8]} opacity={1}>
                <div className="cb-map-tooltip">
                  <strong>{area.area_name}</strong>
                  <span>{area.open_issue_count || 0} open reports</span>
                  <span>{area.people_affected || 0} people affected</span>
                  <span>{area.allocated_units || 0} resource units allocated</span>
                </div>
              </Tooltip>
            </CircleMarker>
          );
        })}
      </MapContainer>
      {!plottedAreas.length && (
        <div className="cb-map-empty">No mapped areas yet. Add verified area coordinates to begin.</div>
      )}
      <div className="cb-map-overlay cb-map-overlay-top">RESOURCE DEMAND / LIVE GEOGRAPHY</div>
      <div className="cb-map-scale"><span /> LOW DEMAND <span /> HIGH DEMAND</div>
    </div>
  );
}
