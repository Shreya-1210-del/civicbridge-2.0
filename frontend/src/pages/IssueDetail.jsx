import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import VolunteerCard from "../components/VolunteerCard";
import api, { resolveUploadUrl } from "../services/api";

export default function IssueDetail() {
  const { needId } = useParams();
  const [issue, setIssue] = useState(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true); setFailed(false);
    api.get(`/issues/${needId}`).then((res) => { if (active) setIssue(res.data); }).catch(() => { if (active) setFailed(true); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [needId]);

  if (loading) return <p className="text-slate-500">Loading issue details…</p>;
  if (failed || !issue) return <section className="rounded-xl border border-slate-700 bg-slate-900 p-6 text-slate-300"><h1 className="text-xl font-semibold">Issue not available</h1><p className="mt-2 text-sm">This issue may have been removed, or the service is temporarily unavailable.</p><Link className="mt-4 inline-flex text-cyan-300" to="/heatmap">Return to community map</Link></section>;

  return (
    <div className="space-y-4">
      <section className="bg-civicCard p-5 rounded-xl border border-green-100">
        <p className="text-xs text-gray-600">{issue.need_id}</p>
        <h1 className="text-2xl font-semibold text-civicGreen">{issue.category}</h1>
        <p className="text-sm mt-2 text-gray-700">{issue.description}</p>
        <div className="grid md:grid-cols-3 gap-3 mt-4 text-sm">
          <p>Pincode: {issue.pincode}</p>
          <p>Urgency: {issue.urgency_tier}</p>
          <p>Credibility: {issue.credibility_score}</p>
          <p>Status: {issue.status}</p>
          <p>People affected: {issue.people_affected}</p>
          <p>Reporter: {issue.reporter_anonymous_id}</p>
        </div>
        {issue.photo_path && <img src={resolveUploadUrl(issue.photo_path)} alt="Issue evidence" className="mt-4 rounded-lg max-w-md border border-green-100" />}
      </section>

      <section>
        <h2 className="text-lg font-semibold text-civicGreen mb-3">Matched Volunteers (Top 3)</h2>
        <div className="grid md:grid-cols-3 gap-3">
          {issue.matches.map((m) => (
            <VolunteerCard key={m.id} volunteer={m} />
          ))}
        </div>
      </section>
    </div>
  );
}
