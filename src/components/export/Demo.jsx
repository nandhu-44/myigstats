// The /demo page: the same explorer, on a made-up export. Nothing in it is saved or sent.
import { FolderOpen } from "lucide-react";
import { useEffect, useState } from "react";
import { demoFiles } from "../../lib/demo.js";
import { snapshotOf } from "../../lib/saved.js";
import { Btn, Notice, SiteTheme } from "../ui.jsx";
import { Explorer, Followers, openExport } from "./Explorer.jsx";

export default function DemoPage() { return <SiteTheme><Demo /></SiteTheme>; }

function Demo() {
  const [state, setState] = useState(null), [error, setError] = useState(""), [said, setSaid] = useState(false);
  const [saved, setSaved] = useState([]), [viewId, setViewId] = useState(null);
  useEffect(() => {
    let live = true;
    (async () => {
      const { list, older } = await demoFiles(), a = await openExport(list), r = snapshotOf(a.connections, a.exportedAt);
      if (live) { setSaved([older, r]); setViewId(r.id); setState({ ...a, name: "Sample export" }); }
    })().catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, []);
  // The people are invented, so links to their profiles and posts could only lead to strangers.
  const inert = (e) => {
    const a = e.target.closest("a[href*='instagram.com/']");
    if (!a || a.href.includes("/_nandhu_kn")) return;
    e.preventDefault(); setSaid(true); setTimeout(() => setSaid(false), 2600);
  };
  if (error) return <Notice warn title="The sample couldn't be opened">{error}</Notice>;
  if (!state) return <p className="empty tall-wait" role="status">Opening the sample export…</p>;
  return (
    <div onClickCapture={inert} onAuxClickCapture={inert}>
      <div className="demo-bar"><p><strong>This is sample data.</strong> Everyone in it is made up.</p><Btn kind="primary" href="/"><FolderOpen size={16} aria-hidden="true" />Use your own export</Btn></div>
      <Explorer demo archive={state} followers={<Followers demo archive={state} saved={saved} viewId={viewId} onView={setViewId} onChange={setSaved} />} saved={saved} viewId={viewId} onClose={() => { location.href = "/"; }} />
      {said && <p className="demo-said" role="status">Sample data, so this link goes nowhere.</p>}
    </div>
  );
}
