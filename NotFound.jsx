import { Link } from "react-router-dom";
import { ArrowLeft, Compass } from "lucide-react";
export default function NotFound(){return <section className="not-found" role="status"><Compass size={42}/><span>404 · WRONG TURN</span><h1>This page isn't on the map.</h1><p>The link may be outdated, or the page may have moved.</p><Link to="/"><ArrowLeft size={16}/> Back to CivicBridge</Link></section>}
