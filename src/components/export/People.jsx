// Looking up the people in a followers list, and what's shown about each of them.
import { BadgeCheck, Square, UserSearch } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { audience, fame, hasWiki, loadAccounts, lookUp, storeAccounts } from "../../lib/accounts.js";
import { demoAccounts } from "../../lib/demo.js";
import { compact, fmt, plural } from "../../lib/format.js";
import { Btn } from "../ui.jsx";
import { Ext } from "./Fields.jsx";

/** Everything known about accounts, and the one lookup that can run at a time. */
export function useAccounts(demo = false) {
  const [accounts, setAccounts] = useState(demo ? demoAccounts : loadAccounts), [step, setStep] = useState(""), [problem, setProblem] = useState("");
  const stop = useRef(false), latest = useRef(accounts);
  useEffect(() => {
    const clear = () => { stop.current = true; latest.current = {}; setAccounts({}); setProblem(""); };
    addEventListener("igfstats:accounts-cleared", clear);
    return () => { stop.current = true; removeEventListener("igfstats:accounts-cleared", clear); };
  }, []);
  const run = useCallback(async (names) => {
    stop.current = false; setProblem(""); setStep("Starting…");
    setProblem(await lookUp(names, {
      known: latest.current, onStep: setStep, stopped: () => stop.current,
      onFound: (found) => { if (stop.current) return; latest.current = { ...latest.current, ...found }; setAccounts(latest.current); storeAccounts(latest.current); },
    }));
    setStep("");
  }, []);
  return { demo, accounts, step, problem, run, cancel: () => { stop.current = true; setStep("Stopping…"); } };
}

export function LookUp({ look, names, brief }) {
  const { accounts, step, problem } = look;
  if (!names.length || look.demo) return null;
  const infos = names.map((u) => accounts[u]), checked = infos.filter(hasWiki).length, left = names.length - checked;
  return (
    <div className="lookup">
      <div aria-live="polite">
        {step ? <p>{step}</p> : checked > 0
          ? <p><strong>{fmt(infos.filter((i) => i?.wiki).length)} well known</strong>, {fmt(infos.filter((i) => i?.wiki?.verified).length)} known to be verified.</p>
          : <><p><strong>See who's famous:</strong> celebrities, brands and verified accounts.</p>
            <p className="muted small">This sends the {plural(names.length, "username")} to Wikidata. Nothing else is sent.</p></>}
        {!step && !brief && checked > 0 && <p className="muted small">These come from Wikidata, not Instagram, so someone without a tick here may still be verified.</p>}
        {!step && !brief && problem && <p className="down" role="alert">{problem}</p>}
      </div>
      {step ? <Btn onClick={look.cancel}><Square size={14} aria-hidden="true" />Stop</Btn>
        : left > 0 && <Btn onClick={() => look.run(names)}><UserSearch size={16} aria-hidden="true" />{checked ? `Look up ${fmt(left)} more` : "Look up these people"}</Btn>}
    </div>
  );
}

export function PersonInfo({ info }) {
  const w = info?.wiki, f = fame(info), n = audience(info);
  if (!w) return null;
  return (
    <div className="info">
      <div className="tags">
        {w.verified && <span className="tick" title="Recorded as verified on Wikidata"><BadgeCheck aria-hidden="true" />Verified</span>}
        <b title={f.why}>{f.label}</b>
      </div>
      <div><Ext href={w.url}>{w.name}</Ext>{w.about && `, ${w.about}`}</div>
      {n != null && <div title="Last number recorded on Wikidata"><b>{compact(n)}</b> followers{w.asOf && ` in ${w.asOf.slice(0, 4)}`}</div>}
    </div>
  );
}
