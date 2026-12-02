import localFont from "next/font/local";

/**
 * The planner app's two faces (spec 62 §3.2). Self-hosted with `next/font/local`
 * like the public site's (see `index.ts`), so the build needs no network.
 * Applied only on `ShellFrame`'s root, so no public page loads or uses them.
 */

/** The planner's UI face: body 14px, labels and buttons 14px/500. */
export const appUi = localFont({
  src: [
    { path: "./Inter-latin.woff2", weight: "400 700", style: "normal" },
    { path: "./Inter-latin-ext.woff2", weight: "400 700", style: "normal" },
  ],
  variable: "--font-app",
  display: "swap",
  fallback: ["ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
});

/** Page titles and the wordmark: Instrument Serif at 400. */
export const appTitle = localFont({
  src: [
    { path: "./InstrumentSerif-latin.woff2", weight: "400", style: "normal" },
    { path: "./InstrumentSerif-latin-ext.woff2", weight: "400", style: "normal" },
  ],
  variable: "--font-app-title",
  display: "swap",
  fallback: ["ui-serif", "Georgia", "Cambria", "serif"],
});
