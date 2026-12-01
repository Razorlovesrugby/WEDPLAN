import type { Config } from "tailwindcss";

export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // The five themeable tokens. They read CSS custom properties so the
        // public site can restyle its whole subtree from the database (spec 14
        // §5) without the planner app changing colour: `globals.css` defines
        // the defaults on :root, and only the site's root element overrides
        // them. Channels rather than hex so `/40`, `/60`, `/85` still work.
        ink: "rgb(var(--site-ink) / <alpha-value>)",
        paper: "rgb(var(--site-paper) / <alpha-value>)",
        line: "rgb(var(--site-line) / <alpha-value>)",
        muted: "rgb(var(--site-muted) / <alpha-value>)",
        accent: "rgb(var(--site-accent) / <alpha-value>)",
        // NOT themeable, on purpose. Text laid over a photograph and the scrim
        // that makes it legible have to hold over *whatever the photograph is*,
        // whichever way the palette runs: in a dark palette `paper` is the dark
        // colour, so white-ish type over a photo written as `text-paper` goes
        // dark on dark. These two are the fixed answer (spec 27, Evening).
        onphoto: "rgb(251 248 243 / <alpha-value>)",
        scrim: "rgb(18 22 19 / <alpha-value>)",
        // The planner's own tokens (spec 62 §3.1), defined on `[data-planner]`
        // in globals.css. They resolve to nothing on a public page.
        "app-canvas": "rgb(var(--app-canvas) / <alpha-value>)",
        "app-panel": "rgb(var(--app-panel) / <alpha-value>)",
        "app-surface": "rgb(var(--app-surface) / <alpha-value>)",
        "app-ink": "rgb(var(--app-ink) / <alpha-value>)",
        "app-muted": "rgb(var(--app-muted) / <alpha-value>)",
        "app-faint": "rgb(var(--app-faint) / <alpha-value>)",
        "app-line": "rgb(var(--app-line) / <alpha-value>)",
        "app-fill": "rgb(var(--app-fill) / <alpha-value>)",
        "app-primary": "rgb(var(--app-primary) / <alpha-value>)",
        "app-primary-hover": "rgb(var(--app-primary-hover) / <alpha-value>)",
        "app-toggle-active": "rgb(var(--app-toggle-active) / <alpha-value>)",
        "status-green": "rgb(var(--status-green) / <alpha-value>)",
        "status-blue": "rgb(var(--status-blue) / <alpha-value>)",
        "status-sky": "rgb(var(--status-sky) / <alpha-value>)",
        "status-orange": "rgb(var(--status-orange) / <alpha-value>)",
        "status-grey": "rgb(var(--status-grey) / <alpha-value>)",
        "callout-green-bg": "rgb(var(--callout-green-bg) / <alpha-value>)",
        "callout-green-border": "rgb(var(--callout-green-border) / <alpha-value>)",
        "callout-green-button": "rgb(var(--callout-green-button) / <alpha-value>)",
        tierA: "#2f6f4f",
        tierB: "#b07d2b",
        tierC: "#8a8580",
        // Fixed 8-colour palette for cut-line tiers, indexed by tier_position
        // (spec 5, part A, A6 decision 4) — not planner-choosable. cut0-2
        // match the legacy tierA/B/C hues so a wedding with today's two
        // lines looks unchanged; cut3-7 extend it for the 4th-8th line.
        cut0: "#2f6f4f",
        cut1: "#b07d2b",
        cut2: "#8a8580",
        cut3: "#8c3f4f",
        cut4: "#3f5a7c",
        cut5: "#4f7a5c",
        cut6: "#6a4f7c",
        cut7: "#7c5c3e",
      },
      fontFamily: {
        sans: ["ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
        // Planner faces (spec 62 §3.2): fall back to the system stack off the planner shell.
        app: ["var(--font-app, ui-sans-serif)", "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
        "app-title": ["var(--font-app-title, ui-serif)", "Georgia", "Cambria", "serif"],
        serif: ["ui-serif", "Georgia", "Cambria", "serif"],
        // The public site's faces (spec 14 §5). Loaded by src/lib/fonts and
        // exposed as variables on the site's root element, so these resolve to
        // the fallback stack anywhere else — the planner app never loads them.
        script: ["var(--font-script)", "Snell Roundhand", "Apple Chancery", "cursive"],
        body: ["var(--font-body)", "Georgia", "Cambria", "serif"],
        // Spec 25 Part C. A theme sets --font-display and --font-label to the
        // faces it wants; Script points both back at its own two, so nothing
        // changes for a wedding that keeps it.
        // The fallback goes INSIDE var(), not as the next entry in the list:
        // an undefined custom property makes the whole font-family declaration
        // invalid at computed-value time, so `var(--font-display), var(--font-script)`
        // would render a Script-theme heading in the browser default rather
        // than in Pinyon.
        display: ["var(--font-display, var(--font-script))", "Georgia", "Cambria", "serif"],
        label: ["var(--font-label, var(--font-body))", "Georgia", "Cambria", "serif"],
      },
    },
  },
  plugins: [],
} satisfies Config;
