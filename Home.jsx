import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { ArrowRight, ArrowUpRight, CheckCircle2, HeartHandshake, MapPin, MessageCircle, ShieldCheck, Users, Waves, X, Send, Sparkles, Droplets, Trash2, Construction, Search } from "lucide-react";
import { CircleMarker, MapContainer, TileLayer, Tooltip, ZoomControl, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";
import HeroStage, { CountUp, Ticker } from "../components/HeroStage";

const initialStats = { reported: 0, critical: 0, resolved: 0, volunteers: 0, resources: 0 };
const colors = { critical: "#ff5d78", high: "#ffad62", moderate: "#f3d36b", resolved: "#53d6ad" };
function FitAreas({ areas }) {
  const map = useMap();
  useEffect(() => {
    if (areas.length > 1) map.fitBounds(areas.map((a) => [Number(a.latitude), Number(a.longitude)]), { padding: [55, 55], maxZoom: 13 });
    else if (areas.length === 1) map.setView([Number(areas[0].latitude), Number(areas[0].longitude)], 12);
  }, [areas, map]);
  return null;
}
const okCoord = (a) => a.latitude != null && a.longitude != null && Number.isFinite(Number(a.latitude)) && Number.isFinite(Number(a.longitude)) && Math.abs(Number(a.latitude)) <= 90 && Math.abs(Number(a.longitude)) <= 180;
const ago = (m) => (m == null ? "" : m < 60 ? `${Math.max(1, m)} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`);
function FlyTo({ target }) {
  const map = useMap();
  useEffect(() => { if (target) map.flyTo([Number(target.latitude), Number(target.longitude)], 14, { duration: 1.1 }); }, [target, map]);
  return null;
}
function CityMap({ areas, mode, setMode, featured }) {
  const [selected, setSelected] = useState(null);
  const [query, setQuery] = useState("");
  const [target, setTarget] = useState(null);
  const [miss, setMiss] = useState(false);
  const valid = areas.filter(okCoord);
  const focus = valid.find((a) => a.pincode === selected);
  const search = (e) => {
    e.preventDefault();
    const q = query.trim().toLowerCase();
    if (!q) return;
    const hit = valid.find((a) => a.pincode === q) || valid.find((a) => a.area_name.toLowerCase().includes(q));
    setMiss(!hit);
    if (hit) { setSelected(hit.pincode); setTarget({ ...hit }); }
  };
  const card = focus
    ? { kicker: `${String(focus.status || "").toUpperCase()} · AREA`, title: focus.area_name, meta: `${focus.open_issue_count} open reports · ${focus.people_affected} people affected`, tone: focus.status }
    : featured
      ? { kicker: `CRITICAL · ${featured.category.toUpperCase()}`, title: featured.description, meta: `Reported ${ago(featured.minutes_ago)} · ${featured.team_notified ? "Team notified" : "Awaiting NGO review"}`, tone: "critical" }
      : null;
  return <div className="home-map-wrap">
    <MapContainer center={[12.9767, 77.5993]} zoom={11} zoomControl={false} scrollWheelZoom={false} className="home-leaflet-map">
      <ZoomControl position="topright" />
      <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> &copy; CARTO' url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png" />
      <FitAreas areas={valid} />
      <FlyTo target={target} />
      {valid.map((area) => {
        const color = mode === "activity" ? (area.open_issue_count > 0 ? "#b49bff" : "#53d6ad") : (colors[area.status] || colors.moderate);
        const base = area.status === "critical" ? 11 : 8;
        const isSel = selected === area.pincode;
        return <CircleMarker key={area.pincode} center={[Number(area.latitude), Number(area.longitude)]} radius={isSel ? 15 : base}
          className={`glow-${mode === "activity" ? "activity" : area.status}`}
          pathOptions={{ color, fillColor: color, fillOpacity: 0.9, weight: isSel ? 4 : 2 }}
          eventHandlers={{ click: () => setSelected(area.pincode), mouseover: (e) => e.target.setRadius(base + 6), mouseout: (e) => e.target.setRadius(base) }}>
          <Tooltip direction="top" opacity={1}><strong>{area.area_name}</strong><br />{area.open_issue_count} open reports<br />{area.people_affected} people affected</Tooltip>
        </CircleMarker>;
      })}
    </MapContainer>
    <form className="map-search-chip" onSubmit={search}><Search size={15} /><input value={query} onChange={(e) => { setQuery(e.target.value); setMiss(false); }} placeholder="Search an area or postcode" aria-label="Search an area or postcode" />{miss && <small>NO MATCH</small>}</form>
    <div className="map-sample-chip"><span /> SYNTHETIC DEMO DATA</div>
    {card && <div className="map-feature-card"><div className="map-feature-kicker"><i /> {card.kicker}</div><strong>{card.title}</strong><p>{card.meta}</p><Link to="/heatmap">Explore needs map <ArrowUpRight size={14} /></Link></div>}
    <div className="map-mode-switch map-mode-float"><button aria-pressed={mode === "needs"} className={mode === "needs" ? "selected" : ""} onClick={() => setMode("needs")}>Need urgency</button><button aria-pressed={mode === "activity"} className={mode === "activity" ? "selected" : ""} onClick={() => setMode("activity")}>Community activity</button></div>
    <div className="map-zoom-note">DEMO CITY · NOT FOR NAVIGATION</div>
  </div>;
}
function CivicChat() {
  const [open, setOpen] = useState(false); const [messages, setMessages] = useState([{ role: "assistant", text: "Hi, I’m the CivicBridge Guide. Ask me about civic responsibilities, reporting a local issue, volunteering, or how CivicBridge works." }]); const [value, setValue] = useState(""); const [busy, setBusy] = useState(false);
  async function send(text = value) { const prompt = text.trim(); if (!prompt || busy) return; setMessages((m) => [...m, { role: "user", text: prompt }]); setValue(""); setBusy(true); try { const { data } = await api.post("/public/assistant", { message: prompt }); setMessages((m) => [...m, { role: "assistant", text: data.answer }]); } catch { setMessages((m) => [...m, { role: "assistant", text: "I’m having trouble connecting right now. Please try again in a moment, or explore the CivicBridge guide sections on this page." }]); } finally { setBusy(false); } }
  return <div className="civic-chat-root"><button className="chat-launch" onClick={() => setOpen((v) => !v)} aria-label={open ? "Close CivicBridge assistant" : "Open CivicBridge assistant"}>{open ? <X/> : <MessageCircle/>}<span>{open ? "Close" : "Ask CivicGuide"}</span></button>{open && <section className="chat-panel" aria-label="CivicBridge assistant"><header><div className="chat-avatar"><Sparkles size={17}/></div><div><strong>CivicBridge Guide</strong><small><i/> Here to help · Civic information assistant</small></div><button onClick={() => setOpen(false)} aria-label="Close chat"><X size={17}/></button></header><div className="chat-messages">{messages.map((m,i)=><div className={`chat-bubble ${m.role}`} key={i}>{m.text}</div>)}{busy && <div className="chat-bubble assistant typing">Thinking…</div>}</div><div className="chat-suggestions"><button onClick={() => send("What are my civic responsibilities?")}>Civic responsibilities</button><button onClick={() => send("How does CivicBridge work?")}>How it works</button></div><form className="chat-compose" onSubmit={(e)=>{e.preventDefault();send();}}><input value={value} onChange={(e)=>setValue(e.target.value)} placeholder="Ask a civic question…" maxLength={1200} aria-label="Your question"/><button disabled={!value.trim() || busy} aria-label="Send message"><Send size={17}/></button></form><p className="chat-disclaimer">Helpful guidance, not legal advice or emergency support.</p></section>}</div>;
}

export default function Home() {
  const { user, login } = useAuth(); const navigate = useNavigate();
  const [overview, setOverview] = useState({ stats: initialStats, areas: [] }); const [mapMode, setMapMode] = useState("needs");
  const [demoBusy, setDemoBusy] = useState(null);
  useEffect(() => { api.get("/public/overview").then(({ data }) => setOverview(data)).catch(() => {}); }, []);
  useEffect(() => { document.title = "CivicBridge — Residents report. Volunteers match. Neighbourhoods improve."; const meta = document.querySelector('meta[name="description"]'); if (meta) meta.content = "When a street floods or a clinic runs out of medicine, residents report it once. CivicBridge matches the right volunteer and allocates NGO stock so help arrives faster."; }, []);
  const tryDemo = async (role) => {
    if (demoBusy) return;
    setDemoBusy(role);
    try {
      const { data } = await api.post("/auth/demo", { role });
      login(data.token, data.user);
      navigate("/dashboard");
    } catch {
      setDemoBusy(null);
    }
  };
  const stats = useMemo(() => [{ value: overview.stats.reported, label: "Reported issues", color: "cyan" }, { value: overview.stats.critical, label: "Critical cases", color: "red" }, { value: overview.stats.resolved, label: "Resolved issues", color: "green" }, { value: overview.stats.volunteers, label: "Active volunteers", color: "blue" }, { value: overview.stats.resources, label: "Available resources", color: "violet" }], [overview]);
  const cityAreas = useMemo(() => {
    const c = {};
    overview.areas.forEach((a) => { const p = String(a.pincode).slice(0, 3); c[p] = (c[p] || 0) + 1; });
    const top = Object.entries(c).sort((x, y) => y[1] - x[1])[0]?.[0];
    return overview.areas.filter((a) => String(a.pincode).startsWith(top || ""));
  }, [overview.areas]);
  if (user) return <Navigate to="/dashboard" replace/>;
  return <div className="home-page">
    <section className="home-hero"><HeroStage events={overview.recent}/><div className="hero-eyebrow"><span/> CONNECTED PEOPLE. BETTER CITIES.</div><p className="hero-overline">A COMMUNITY RESPONSE NETWORK</p><h1>When help is slow,<br/><em>neighbourhoods pay.</em></h1><p className="hero-copy">Residents report a flood, a medicine shortage or a blocked drain once. CivicBridge matches the right volunteer and allocates NGO stock so the response is faster and visible.</p><div className="hero-actions"><Link to="/report" className="button-primary">Report an Issue <ArrowRight size={18}/></Link><Link to="/heatmap" className="button-secondary">Explore Community Map <ArrowRight size={18}/></Link></div><div className="demo-roles" aria-label="Try CivicBridge without an account"><span className="demo-label">Try in 60 seconds — no signup</span><div className="demo-buttons"><button type="button" disabled={!!demoBusy} onClick={() => tryDemo("resident")} className="demo-btn">{demoBusy === "resident" ? "Loading…" : "Try as Resident"}</button><button type="button" disabled={!!demoBusy} onClick={() => tryDemo("volunteer")} className="demo-btn">{demoBusy === "volunteer" ? "Loading…" : "Try as Volunteer"}</button><button type="button" disabled={!!demoBusy} onClick={() => tryDemo("ngo")} className="demo-btn">{demoBusy === "ngo" ? "Loading…" : "Try as NGO"}</button></div></div><div className="hero-trust"><span><ShieldCheck size={15}/> Community-led action</span><span><Users size={15}/> Built for shared progress</span><span><MapPin size={15}/> Synthetic demo data labelled</span></div><Ticker events={overview.recent}/></section>
    <section className="map-section" id="explore-map"><CityMap areas={cityAreas} mode={mapMode} setMode={setMapMode} featured={overview.featured}/></section><section className="stats-strip" aria-label="CivicBridge activity"><div className="stats-intro">A clearer picture<br/><strong>of community action.</strong></div>{stats.map((s)=><div className="stat-card" key={s.label}><i className={s.color}/><strong><CountUp value={s.value}/></strong><span>{s.label === "Active volunteers" ? "Registered volunteers" : s.label}</span></div>)}</section>
    <div className="map-legend">{mapMode === "needs" ? <><span><i className="dot critical"/> Critical</span><span><i className="dot high"/> High</span><span><i className="dot moderate"/> Moderate</span><span><i className="dot resolved"/> No open reports</span></> : <><span><i className="dot activity"/> Areas with open reports</span><span><i className="dot resolved"/> No open reports</span></>}<span className="legend-note">Synthetic demo areas.</span></div><p className="shared-line">A shared view. A stronger community.</p><section className="community-line"><span><MapPin/> Residents</span><span><Users/> Volunteer networks</span><span><HeartHandshake/> Local organizations</span><span><Waves/> City teams</span></section>
    <section className="how-section" id="how-it-works"><div className="section-kicker">FROM A CONCERN TO A SOLUTION</div><h2>Small actions. Citywide change.</h2><p className="section-lead">A simpler way to turn local knowledge into coordinated action.</p><div className="steps-grid"><article className="step-card"><div className="step-top"><span><MapPin/></span><b>01</b></div><h3>Report</h3><label>See something? Say something.</label><p>Drop a pin, add a photo, and tell your community what needs attention.</p><Link to="/report">Report a local issue <ArrowUpRight size={15}/></Link></article><article className="step-card"><div className="step-top"><span><Users/></span><b>02</b></div><h3>Connect</h3><label>The right people. In the loop.</label><p>Connect with local volunteers, NGOs, and resources ready to help.</p><Link to="/feed">Meet the community <ArrowUpRight size={15}/></Link></article><article className="step-card"><div className="step-top"><span><CheckCircle2/></span><b>03</b></div><h3>Resolve</h3><label>Make progress visible.</label><p>Follow updates, coordinate a response, and see your neighbourhood improve.</p><Link to="/register">Join the network <ArrowUpRight size={15}/></Link></article></div></section>
    <section className="responsibility-section" id="responsibilities"><div><span className="section-kicker">CIVIC LIFE IS A SHARED PROJECT</span><h2>Good cities are built<br/>in the everyday.</h2><p>Small, consistent choices protect shared spaces and make neighbourhoods safer and more welcoming.</p><Link to="/feed" className="text-link">Be part of the community <ArrowRight size={16}/></Link></div><div className="responsibility-list"><div><Trash2/><span><strong>Care for shared spaces</strong><small>Dispose of waste responsibly and keep public places clean.</small></span></div><div><Droplets/><span><strong>Use resources thoughtfully</strong><small>Conserve water, electricity and other shared resources.</small></span></div><div><Construction/><span><strong>Speak up constructively</strong><small>Report hazards through appropriate channels and share clear information.</small></span></div><div><HeartHandshake/><span><strong>Look out for one another</strong><small>Participate respectfully and help neighbours when it is safe.</small></span></div></div></section>
    <section className="home-cta"><div><span className="section-kicker">BETTER TOGETHER</span><h2>Your neighbourhood needs<br/>people who care.</h2><p>Start with one report, one helping hand, or one conversation.</p></div><div><Link to="/register" className="button-primary">Get Started <ArrowRight size={18}/></Link><Link to="/login" className="cta-login">Already part of CivicBridge? Sign in</Link></div></section>
    <CivicChat/>
  </div>;
}
