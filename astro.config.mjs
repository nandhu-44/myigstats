import react from "@astrojs/react";
import { defineConfig } from "astro/config";
import afterBuild from "./src/build/after-build.mjs";

// Radix Themes comes with styles for every control and screen size. These are the controls this site doesn't use, and
// sizes per screen width aren't used at all, so their rules are left out. Using one of them? Take it off this list.
const UNUSED = /\.rt-(DataList|Kbd|Switch|Inset|Card|TextArea|BaseRadio|Radio|Table|Slider|BaseCheckbox|Checkbox|Separator|Badge|Section|Popover|Container|Link|HoverCard|BaseTabList|Tab|Skeleton|Tooltip|ThemePanel|BaseCard|Strong|Quote|Em(?![a-z])|Blockquote|Grid|ContextMenu|Code)|\\:rt-/;
const trimRadix = {
  postcssPlugin: "trim-radix",
  Once(root) {
    if (!/@radix-ui\/themes/.test(root.source?.input.file || "")) return;
    root.walkRules((rule) => {
      if (rule.parent.type === "atrule" && /keyframes/.test(rule.parent.name)) return;
      const keep = rule.selectors.filter((s) => !UNUSED.test(s));
      if (!keep.length) rule.remove(); else if (keep.length < rule.selectors.length) rule.selectors = keep;
    });
    root.walkAtRules((at) => { if (at.nodes && !at.nodes.length) at.remove(); });
  },
};

export default defineConfig({
  site: "https://myigstats.vercel.app",
  integrations: [react(), afterBuild()],
  server: { port: Number(process.env.PORT) || 3000 },
  devToolbar: { enabled: false },
  vite: { css: { postcss: { plugins: [trimRadix] } } },
});
