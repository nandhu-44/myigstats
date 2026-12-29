// How to ask Instagram for an export, for a phone (drawn) or a computer. Shared by the home page and the guide.
// Switching between the two is plain HTML and CSS, so the guide needs no JavaScript for it.
import { ArrowLeft, ChevronRight, Menu, Smartphone, User } from "lucide-react";

/** A drawing of one Instagram screen. Rows without a label are blank, and `tap` highlights what to press. */
function Screen({ alt, title, rows = [], button, profile }) {
  return (
    <div className="screen" role="img" aria-label={alt}>
      <div aria-hidden="true">
        {profile ? <>
          <div className="screen-top"><b>your_username</b><span className="tap icon"><Menu size={20} /></span></div>
          <div className="screen-me"><i className="face"><User size={26} /></i>{["posts", "followers", "following"].map((n) => <span key={n}><i className="bar" />{n}</span>)}</div>
          <div className="screen-grid">{Array.from({ length: 6 }, (_, i) => <i key={i} />)}</div>
        </> : <>
          <div className="screen-top"><ArrowLeft size={18} /><b>{title}</b></div>
          <div className="screen-rows">{rows.map(({ label, value, tap, icon: Icon }, i) => (
            <div key={i} className={tap ? "tap" : undefined}>{Icon && <Icon size={17} />}{label ? <span>{label}{value && <small>{value}</small>}</span> : <i className="bar" />}<ChevronRight size={16} /></div>
          ))}</div>
          {button && <div className="screen-button">{button}</div>}
        </>}
      </div>
    </div>
  );
}

const PHONE = [
  [<>Open your profile and tap the <strong>menu</strong>, the three lines at the top.</>, { profile: true, alt: "A profile, with the menu button at the top right highlighted" }],
  [<>Tap <strong>Accounts Center</strong>. Some versions call it <strong>Meta Account</strong>.</>, { title: "Settings and activity", alt: "The settings screen, with Accounts Center highlighted", rows: [{ label: "Accounts Center", value: "Password, security, personal details", tap: true, icon: User }, {}, {}] }],
  [<>Tap <strong>Your information and permissions</strong>.</>, { title: "Accounts Center", alt: "Accounts Center, with Your information and permissions highlighted", rows: [{}, { label: "Your information and permissions", tap: true }, {}] }],
  [<>Tap <strong>Export your information</strong> (or <strong>Download your information</strong>), then <strong>Create export</strong>.</>, { title: "Your information and permissions", alt: "Your information and permissions, with Export your information highlighted", rows: [{ label: "Export your information", tap: true }, {}, {}] }],
  [<>Pick your Instagram account, then tap <strong>Export to device</strong>.</>, { title: "Choose where to export", alt: "The choice of where to export, with Export to device highlighted", rows: [{ label: "Export to device", tap: true, icon: Smartphone }, { label: "Export to external service" }] }],
  [<>Set <strong>Date range</strong> to <strong>All time</strong> and <strong>Format</strong> to <strong>JSON</strong>, not HTML. Then tap <strong>Start export</strong>.</>, { title: "Confirm your export", alt: "The export settings, with Date range set to All time and Format set to JSON, both highlighted, and a Start export button", button: "Start export", rows: [{ label: "Customize information", value: "All information" }, { label: "Date range", value: "All time", tap: true }, { label: "Format", value: "JSON", tap: true }] }],
];

/** `title` is the heading beside the Phone and Computer switch. Leave it out where there already is one. */
export function ExportSteps({ title }) {
  return (
    <div className="howto">
      <div className="howto-head">
        {title && <h2>{title}</h2>}
        <fieldset><legend className="sr">Steps for</legend>{["Phone", "Computer"].map((n, i) => <label key={n}><input type="radio" name="steps-for" value={n.toLowerCase()} defaultChecked={!i} />{n}</label>)}</fieldset>
      </div>
      <div className="on-phone">
        <h3 className="sr">On a phone</h3>
        <p className="muted">Tap the highlighted option in each step. Menu labels vary slightly by Instagram version.</p>
        <ol className="shots">{PHONE.map(([text, screen]) => <li key={screen.alt}><p>{text}</p><Screen {...screen} /></li>)}</ol>
      </div>
      <div className="on-computer">
        <h3 className="sr">On a computer</h3>
        <ol>
          <li>Sign in at <a href="https://www.instagram.com/" target="_blank" rel="noopener noreferrer">instagram.com</a>.</li>
          <li>Click <strong>More</strong> at the bottom left, then <strong>Settings</strong>, then <strong>Accounts Center</strong>.</li>
          <li>Click <strong>Your information and permissions</strong>, then <strong>Export your information</strong>, then <strong>Create export</strong>.</li>
          <li>Pick your Instagram account, then <strong>Export to device</strong>.</li>
          <li>Set <strong>Date range</strong> to <strong>All time</strong> and <strong>Format</strong> to <strong>JSON</strong>, not HTML. Then click <strong>Start export</strong>.</li>
        </ol>
      </div>
    </div>
  );
}
