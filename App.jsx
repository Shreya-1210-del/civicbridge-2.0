import { useEffect } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import Navbar from "./components/Navbar";
import Footer from "./components/Footer";
import NotFound from "./pages/NotFound";
import { useAuth } from "./context/AuthContext";
import Dashboard from "./pages/Dashboard";
import Donate from "./pages/Donate";
import Feed from "./pages/Feed";
import Heatmap from "./pages/Heatmap";
import Home from "./pages/Home";
import IssueDetail from "./pages/IssueDetail";
import Login from "./pages/Login";
import Register from "./pages/Register";
import ReportIssue from "./pages/ReportIssue";

function ProtectedRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();
  if (loading) return <div className="p-6 text-slate-500">Loading your CivicBridge workspace…</div>;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return children;
}

export default function App() {
  const location = useLocation();
  const isDashboard = location.pathname === "/dashboard";
  const isHome = location.pathname === "/";
  useEffect(() => {
    const titles = { "/": "CivicBridge — Your City. Your Voice. Real Change.", "/login": "Sign in — CivicBridge", "/register": "Join CivicBridge", "/report": "Report a Civic Need — CivicBridge", "/feed": "Community Feed — CivicBridge", "/heatmap": "Community Needs Map — CivicBridge", "/donate": "Contribute — CivicBridge", "/dashboard": "Workspace — CivicBridge" };
    document.title = titles[location.pathname] || (location.pathname.startsWith("/issue/") ? "Issue Details — CivicBridge" : "Page Not Found — CivicBridge");
    const descriptions = { "/": "Report local civic issues, connect with volunteers and help communities coordinate practical responses with CivicBridge.", "/report": "Share a local community need with CivicBridge and help volunteers and organizations coordinate a response.", "/heatmap": "Explore reported community needs and area activity on the CivicBridge map.", "/feed": "Connect with neighbours, volunteers and local organizations through the CivicBridge community feed.", "/register": "Join CivicBridge to report community needs, volunteer and support local action.", "/login": "Sign in to your CivicBridge community response workspace." };
    let meta = document.querySelector('meta[name="description"]');
    if (meta) meta.content = descriptions[location.pathname] || "CivicBridge connects residents, volunteers and local organizations around community needs.";
  }, [location.pathname]);

  return (
    <div className={`min-h-screen ${isDashboard ? "cb-app-shell" : "cb-public-shell"}`}>
      <Navbar />
      <main className={isDashboard ? "cb-main-content" : isHome ? "cb-home-main" : "max-w-6xl mx-auto px-4 py-6"}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/report" element={<ReportIssue />} />
          <Route path="/feed" element={<Feed />} />
          <Route path="/heatmap" element={<Heatmap />} />
          <Route path="/donate" element={<Donate />} />
          <Route path="/issue/:needId" element={<IssueDetail />} />
          <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      {!isDashboard && <Footer />}
    </div>
  );
}
