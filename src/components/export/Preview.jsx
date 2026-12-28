// What the site shows, in miniature, for people who don't have an export yet. Each view links to that part of the demo.
import { useMemo, useState } from "react";
import { shades } from "../../lib/shades.js";
import { Btn, Segmented } from "../ui.jsx";
import { to } from "./route.js";
import { Slide } from "./Story.jsx";

const wave = (n, f) => Array.from({ length: n }, (_, i) => Math.max(0, Math.round(f(i) + ((i * 7919) % 13) - 4)));
const SLIDES = [
  { tone: "rose", title: "Your inner circle", big: "Theo", text: "1,500 messages back and forth, on 1,019 days.", list: [["You sent", "779", 1], ["They sent", "721", .93]] },
  { tone: "plum", title: "Your Instagram archetype", big: "3 AM Reel Goblin", text: "Sleep is a suggestion. The next reel is a promise.", badge: [..."3000000333033033333333333443344333333333034444300334433000333300"].map(Number) },
  { tone: "cobalt", title: "Your clock", big: "11 PM", text: "That's your peak hour. Certified Night Owl.", heat: wave(168, (i) => (i % 24 > 17 || i % 24 < 2 ? 16 : i % 24 > 7 ? 4 : 0)) },
];
const CHAT = [["Theo", 100, "1,500", 4], ["Priya", 60, "900", 3], ["Weekend trip", 52, "780", 3], ["Sam", 35, "520", 2], ["Noor", 22, "330", 1]];
const DIFF = [["25", "New followers", ["paper.lantern", "olive.otter", "winter.tides", "quiet.cactus"]], ["17", "Unfollowed you", ["salty.pigeon", "lazy.comet", "plain.marble", "damp.biscuit"]]];

const Cells = ({ counts, className }) => { const level = shades(counts); return <div className={className}>{counts.map((n, i) => <i key={i} className={`l${level(n)}`} />)}</div>; };
function Views({ view }) {
  const days = useMemo(() => wave(182, (i) => 5 + 6 * Math.sin(i / 17) + (i % 7 > 4 ? 5 : 0)), []);
  if (view === "wrapped") return <div className="pv-cards">{SLIDES.map((s) => <div key={s.title}><Slide slide={s} still /></div>)}</div>;
  if (view === "activity") return <div className="pv-days"><Cells counts={days} className="pv-grid" /><p><span>Less</span>{[0, 1, 2, 3, 4].map((l) => <i key={l} className={`l${l}`} />)}<span>More</span></p></div>;
  if (view === "chats") return <div className="pv-chat">{CHAT.map(([name, w, n, l]) => <div key={name}><span>{name}</span><i><u className={`l${l}`} style={{ width: `${w}%` }} /></i><b>{n}</b></div>)}</div>;
  return <div className="pv-diff">{DIFF.map(([n, title, names]) => <div key={title}><b>{n}</b><span>{title}</span>{names.map((x) => <p key={x}>@{x}</p>)}</div>)}</div>;
}
const VIEWS = {
  wrapped: ["Wrapped", "A story for every year, with pictures made to share.", "Play the sample Wrapped", to("wrapped")],
  activity: ["Activity", "Every like, message, comment and post, one square a day.", "See sample activity", ""],
  chats: ["Chats", "Who you talk to most, when, and every message, searchable.", "See sample chats", to("messages")],
  followers: ["Unfollowers", "Compare two exports to see who left, without giving anyone your password.", "See sample followers", to("followers")],
};

export function Preview() {
  const [view, setView] = useState("wrapped"), [, text, action, hash] = VIEWS[view];
  return (
    <section className="pv" aria-labelledby="pv">
      <div className="pv-head"><h2 id="pv">What you'll get</h2><Segmented label="Preview" value={view} onChange={setView} options={Object.entries(VIEWS).map(([k, [name]]) => [k, name])} /></div>
      <div className="pv-stage" aria-hidden="true"><Views view={view} /></div>
      <div className="pv-foot"><p>{text}</p><Btn href={`/demo${hash}`}>{action}</Btn></div>
    </section>
  );
}
