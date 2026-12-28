import { fmtDateTime } from "../../lib/format.js";

/** A link out of the export. Only http and https links get this far (see archive.js). */
export const Ext = ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>;

export function FieldValue({ f }) {
  const text = f.value || fmtDateTime(f.when);
  return <>{f.href ? <Ext href={f.href}>{text}</Ext> : text}{f.value && f.when ? `, ${fmtDateTime(f.when)}` : ""}</>;
}

export const Fields = ({ fields }) => (
  <dl>{fields.map((f, i) => <div key={i} style={{ display: "contents" }}><dt>{f.of && `${f.of}: `}{f.label || "Value"}</dt><dd><FieldValue f={f} /></dd></div>)}</dl>
);
