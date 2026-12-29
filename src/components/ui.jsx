// The site's controls, on top of Radix Themes, so every page uses the same sizes, colors and behavior.
import { AlertDialog, Button, DropdownMenu, Flex, Select, TextField } from "@radix-ui/themes";
import { Download, Search as SearchIcon } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { highlight } from "../lib/search.js";
import { BAR, Btn, Choice } from "./basics.jsx";

export * from "./basics.jsx";

/** Asks before doing something that can't be undone. `children` is the button that opens it. */
export function Confirm({ title, action, text, onConfirm, children }) {
  return (
    <AlertDialog.Root>
      <AlertDialog.Trigger>{children}</AlertDialog.Trigger>
      <AlertDialog.Content maxWidth="440px">
        <AlertDialog.Title size="4">{title}</AlertDialog.Title>
        <AlertDialog.Description size="2">{text}</AlertDialog.Description>
        <Flex gap="3" mt="5" justify="end">
          <AlertDialog.Cancel><Button variant="soft" color="gray">Cancel</Button></AlertDialog.Cancel>
          <AlertDialog.Action><Button color="red" onClick={onConfirm}>{action}</Button></AlertDialog.Action>
        </Flex>
      </AlertDialog.Content>
    </AlertDialog.Root>
  );
}

/** A dropdown. `options` are [[value, label], ...] with string values. */
export function Picker({ label, value, options, onChange, placeholder, size = "2" }) {
  return (
    <Select.Root value={value} onValueChange={onChange} size={size}>
      <Select.Trigger aria-label={label} placeholder={placeholder} />
      <Select.Content position="popper">{options.map(([v, text]) => <Select.Item key={v} value={String(v)}>{text}</Select.Item>)}</Select.Content>
    </Select.Root>
  );
}

/** Pick one of a few views. More than four become a dropdown, which fits any screen. */
export function Segmented({ label, value, options, onChange }) {
  const Kind = options.length > 4 ? Picker : Choice;
  return <Kind label={label} value={String(value)} options={options} onChange={(v) => onChange(options.find(([x]) => String(x) === v)[0])} />;
}

export function Search({ label, value, onChange, size = "2" }) {
  return (
    <TextField.Root className="search" type="search" size={size} placeholder={label} aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      <TextField.Slot><SearchIcon size={16} aria-hidden="true" /></TextField.Slot>
    </TextField.Root>
  );
}

export function Panel({ title, side, children }) {
  return <section className="panel">{title && <div className="panel-head"><h2>{title}</h2>{side}</div>}{children}</section>;
}

/** Text with the searched words marked. */
export const Marked = ({ text, parts }) => (parts?.length ? highlight(text, parts).map(([t, hit], i) => (hit ? <mark key={i}>{t}</mark> : t)) : text);

/** Search, filters and sorting for a list. It stays at the top of the screen while the list scrolls. */
export function Tools({ search, children, status, onReset, changed }) {
  const ref = useRef(null), first = useRef(true);
  // After a change made from deep inside a list, go back to its start, before the new list measures where it is.
  useLayoutEffect(() => {
    if (first.current) { first.current = false; return; }
    const top = ref.current.previousElementSibling.getBoundingClientRect().top;
    if (top < BAR) window.scrollBy(0, top - BAR);
  }, [changed]);
  return (
    <>
      <span />
      <div className="tools" ref={ref}>
        <div className="toolbar">{search}<div className="filters">{children}</div></div>
        {status && <p className="status" role="status">{status}{onReset && <button type="button" onClick={onReset}>Clear search and filters</button>}</p>}
      </div>
    </>
  );
}

/** Runs slow jobs such as downloads, one at a time: [run, busy, error]. */
export function useTask() {
  const [state, setState] = useState({ busy: false, error: "" });
  async function run(job) {
    if (state.busy) return;
    setState({ busy: true, error: "" });
    try { await job(); setState({ busy: false, error: "" }); }
    catch (e) { setState({ busy: false, error: e.message || "The download failed." }); }
  }
  return [run, state.busy, state.error];
}

/** A menu of downloads. `items` are [[label, job, detail?], ...]; empty ones can be false. */
export function Downloads({ items, label = "Download" }) {
  const [run, busy, error] = useTask();
  return (
    <>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger><Btn disabled={busy}><Download size={16} aria-hidden="true" />{busy ? "Preparing…" : label}<DropdownMenu.TriggerIcon /></Btn></DropdownMenu.Trigger>
        <DropdownMenu.Content align="end">{items.filter(Boolean).map(([text, job, detail]) => <DropdownMenu.Item key={text} shortcut={detail} onSelect={() => run(job)}>{text}</DropdownMenu.Item>)}</DropdownMenu.Content>
      </DropdownMenu.Root>
      {error && <span className="down small" role="alert">{error}</span>}
    </>
  );
}
