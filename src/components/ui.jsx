// The site's controls, on top of Radix Themes, so every page uses the same sizes, colors and behavior.
import { AlertDialog, Button, Callout, DropdownMenu, Flex, IconButton, SegmentedControl, Select, TextField, Theme } from "@radix-ui/themes";
import { Download, Info, Search as SearchIcon, TriangleAlert } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { highlight } from "../lib/search.js";

/** Wraps each React root. Light or dark comes from the class on <html> (see Base.astro). */
export const SiteTheme = ({ children }) => (
  <Theme accentColor="gray" grayColor="gray" radius="large" panelBackground="solid" hasBackground={false} appearance="inherit">{children}</Theme>
);

const KINDS = {
  default: { variant: "surface", color: "gray", highContrast: true }, primary: { variant: "solid", color: "ruby" },
  quiet: { variant: "ghost", color: "gray" }, danger: { variant: "outline", color: "red" },
};
/** A button, or a link that looks like one when it has an `href`. */
export function Btn({ kind = "default", icon = false, size = "2", href, children, ...props }) {
  const Tag = icon ? IconButton : Button;
  const look = { ...KINDS[kind], size };
  return href ? <Tag asChild {...look}><a href={href} {...props}>{children}</a></Tag> : <Tag type="button" {...look} {...props}>{children}</Tag>;
}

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
  const pick = (v) => onChange(options.find(([x]) => String(x) === v)[0]);
  if (options.length > 4) return <Picker label={label} value={String(value)} options={options} onChange={pick} />;
  return (
    <div className="seg-wrap">
      <SegmentedControl.Root aria-label={label} value={String(value)} onValueChange={pick}>
        {options.map(([v, text]) => <SegmentedControl.Item key={v} value={String(v)}>{text}</SegmentedControl.Item>)}
      </SegmentedControl.Root>
    </div>
  );
}

export function Search({ label, value, onChange, size = "2" }) {
  return (
    <TextField.Root className="search" type="search" size={size} placeholder={label} aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      <TextField.Slot><SearchIcon size={16} aria-hidden="true" /></TextField.Slot>
    </TextField.Root>
  );
}

export function Stat({ icon: Icon, label, value, sub, subTone = "flat", valueTone = "", href }) {
  const Tag = href ? "a" : "div";
  return (
    <Tag className="stat" href={href}>
      <div className="label">{Icon && <Icon aria-hidden="true" />}{label}</div>
      <div className={`value ${valueTone}`}>{value}</div>
      {sub && <div className={`sub ${subTone}`}>{sub}</div>}
    </Tag>
  );
}

export function Notice({ warn, icon: Icon = warn ? TriangleAlert : Info, title, children }) {
  return (
    <Callout.Root className="notice" color={warn ? "amber" : "gray"} highContrast={!warn} role={warn ? "alert" : "status"}>
      <Callout.Icon><Icon size={17} aria-hidden="true" /></Callout.Icon>
      <div className="notice-text">{title && <strong>{title}</strong>}<div>{children}</div></div>
    </Callout.Root>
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
    if (top < 0) window.scrollBy(0, top);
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
