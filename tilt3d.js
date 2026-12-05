// One delegated listener gives every card / button / panel a real 3D tilt with a light glare that follows the cursor.
const SEL = ".step-card,.stat-card,.cb-stat-card,.cb-panel,.responsibility-list>div,.home-cta,.map-feature-card,.button-primary,.button-secondary,.cb-nav-join,.bg-civicCard,.soft-card,.cb-priority-item,.chat-launch,.not-found a";
export function initTilt() {
  if (typeof window === "undefined") return;
  if (!window.matchMedia("(hover:hover) and (pointer:fine)").matches || window.matchMedia("(prefers-reduced-motion:reduce)").matches) return;
  let cur = null;
  const reset = (el) => { el.classList.remove("t3d-on"); el.style.setProperty("--rx", "0deg"); el.style.setProperty("--ry", "0deg"); };
  document.addEventListener("pointermove", (e) => {
    const el = e.target.closest ? e.target.closest(SEL) : null;
    if (cur && cur !== el) { reset(cur); cur = null; }
    if (!el) return;
    if (!el.classList.contains("t3d")) {
      el.classList.add("t3d");
      if (getComputedStyle(el).position === "static") el.style.position = "relative";
      const g = document.createElement("span"); g.className = "t3d-glare"; g.setAttribute("aria-hidden", "true"); el.appendChild(g);
    }
    cur = el;
    const r = el.getBoundingClientRect(), px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
    const max = r.width > 480 || r.height > 300 ? 2.2 : r.height < 64 ? 7 : 9; // big panels tilt gently
    el.style.setProperty("--ry", ((px - 0.5) * 2 * max).toFixed(2) + "deg");
    el.style.setProperty("--rx", ((0.5 - py) * 2 * max).toFixed(2) + "deg");
    el.style.setProperty("--mx", (px * 100).toFixed(1) + "%");
    el.style.setProperty("--my", (py * 100).toFixed(1) + "%");
    el.classList.add("t3d-on");
  }, { passive: true });
  document.addEventListener("pointerout", (e) => { if (!e.relatedTarget && cur) { reset(cur); cur = null; } });
}
