// The few controls the home page needs. The rest are in ui.jsx, which is only loaded once an export is open.
import { Button, Callout, IconButton, SegmentedControl, Theme } from "@radix-ui/themes";
import { Info, TriangleAlert } from "lucide-react";

/** The height of the bar that stays at the top of the page. The same as --bar in global.css. */
export const BAR = 57;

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

/** Pick one of a few views. Radix fades out one copy of each label and hides the other, so some tools find no name. Each is named here as well. */
export const Choice = ({ label, value, options, onChange }) => (
  <div className="seg-wrap">
    <SegmentedControl.Root aria-label={label} value={String(value)} onValueChange={onChange}>
      {options.map(([v, text]) => <SegmentedControl.Item key={v} value={String(v)} aria-label={text}>{text}</SegmentedControl.Item>)}
    </SegmentedControl.Root>
  </div>
);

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
