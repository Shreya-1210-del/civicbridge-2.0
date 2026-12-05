import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import DonationCard from "../components/DonationCard";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";

export default function Donate() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const { isAuthenticated } = useAuth();

  const load = async () => {
    setLoading(true);
    try { const { data } = await api.get("/donations/online-needs"); setItems(data); }
    catch (error) { toast.error(error.response?.data?.message || "Unable to load contribution opportunities."); }
    finally { setLoading(false); }
  };

  useEffect(() => {
    load();
  }, []);

  const pledge = async (needId) => {
    if (!isAuthenticated) {
      toast.error("Login required to pledge");
      return;
    }
    try {
      await api.post(`/donations/pledge/${needId}`, { amount_mock: 100 });
      toast.success("Pledge recorded");
      await load();
    } catch (err) {
      toast.error(err.response?.data?.message || "Pledge failed");
    }
  };

  return (
    <div>
      <h1 className="text-xl font-semibold text-civicGreen mb-4">Donation / Online Action</h1>
      {loading ? <p className="text-sm text-slate-500">Loading opportunities…</p> : items.length === 0 ? <p className="text-sm text-slate-500">There are no online contribution opportunities right now.</p> : <div className="grid md:grid-cols-2 gap-4">
        {items.map((item) => (
          <DonationCard key={item.need_id} issue={item} onPledge={pledge} />
        ))}
      </div>}
    </div>
  );
}
