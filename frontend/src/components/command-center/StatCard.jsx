import { ArrowUpRight } from "lucide-react";

export default function StatCard({ label, value, detail, icon: Icon, tone = "blue" }) {
  return (
    <article className={`cb-stat-card cb-tone-${tone}`}>
      <div className="cb-stat-top">
        <span className="cb-stat-icon"><Icon size={18} /></span>
        <ArrowUpRight size={15} className="cb-stat-arrow" />
      </div>
      <div className="cb-stat-value">{Number(value || 0).toLocaleString("en-IN")}</div>
      <div className="cb-stat-label">{label}</div>
      <div className="cb-stat-detail">{detail}</div>
    </article>
  );
}
