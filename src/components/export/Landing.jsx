// The home page as plain HTML, for search engines and for the moment before the app has loaded. The app then takes its place.
import { SiteTheme } from "../basics.jsx";
import { OpenFile } from "./OpenFile.jsx";

export default function Landing({ saves }) { return <SiteTheme><OpenFile saves={saves} onOpen={() => {}} /></SiteTheme>; }
