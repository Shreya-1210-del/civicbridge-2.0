import { useEffect, useRef, useState } from "react";

const ago = (m) => (m < 60 ? `${Math.max(1, m)} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`);
const label = (e) => (e.critical ? "CRITICAL" : e.status === "resolved" ? "RESOLVED" : "NEW REPORT");

export function CountUp({ value }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const to = Number(value) || 0;
    if (!to) { setN(0); return undefined; }
    let raf, t0;
    const step = (t) => {
      if (t0 === undefined) t0 = t;
      const p = Math.min(1, (t - t0) / 1100);
      setN(Math.round(to * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return n.toLocaleString("en-IN");
}

export function Ticker({ events = [] }) {
  if (!events.length) return null;
  const row = [...events, ...events];
  return (
    <div className="hero-ticker" aria-label="Recent community activity">
      <div>{row.map((e, i) => <span key={i}><i className={e.critical ? "hot" : ""} />{label(e)} · {e.category} · {e.area_name} · {ago(e.minutes_ago)}</span>)}</div>
    </div>
  );
}

// Floating 3D activity cards + moving perspective floor behind the headline. Follows the cursor.
export default function HeroStage({ events = [] }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !window.matchMedia("(hover:hover) and (pointer:fine)").matches) return undefined;
    const host = el.parentElement;
    const move = (e) => {
      const r = host.getBoundingClientRect();
      el.style.setProperty("--px", ((e.clientX - r.left) / r.width - 0.5).toFixed(3));
      el.style.setProperty("--py", ((e.clientY - r.top) / r.height - 0.5).toFixed(3));
    };
    const leave = () => { el.style.setProperty("--px", 0); el.style.setProperty("--py", 0); };
    host.addEventListener("pointermove", move);
    host.addEventListener("pointerleave", leave);
    return () => { host.removeEventListener("pointermove", move); host.removeEventListener("pointerleave", leave); };
  }, []);
  return (
    <div className="hero-stage" ref={ref} aria-hidden="true">
      <div className="hero-stage-inner">
        <div className="hero-floor" />
        {events.slice(0, 6).map((e, i) => (
          <div key={i} className={`hero-chip chip-${i}`}>
            <div style={{ animationDelay: `${i * -0.9}s` }}>
              <b className={e.critical ? "hot" : e.status === "resolved" ? "ok" : ""}><i />{label(e)}</b>
              <strong>{e.category}</strong>
              <small>{e.area_name} · {ago(e.minutes_ago)}</small>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
