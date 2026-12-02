#!/usr/bin/env node
/**
 * The screenshot sweep (spec 62 §5.16). Looks only; it never writes to a database.
 *
 *   node scripts/screenshot-sweep.mjs capture <run-name>
 *   node scripts/screenshot-sweep.mjs compare <earlier-run> <later-run>
 *
 * Environment:
 *   SWEEP_BASE_URL  default http://localhost:3000
 *   SWEEP_COOKIE    a signed-in planner's Cookie header; without it every planner route is "not covered"
 *   SWEEP_PARAMS    JSON: values for dynamic segments, e.g. {"[token]":"abc","[id]":"..."}; a route whose
 *                   segment has no value is "not covered"
 *   SWEEP_OUT       default .sweep (git-ignored)
 *
 * Captures every route at 1366×1024 and 390×844. A route it cannot reach is written to
 * not-covered.txt with the reason, never skipped silently. Compare lists every page whose
 * pixels differ and writes report.html with both captures side by side.
 */
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const base = (process.env.SWEEP_BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const out = process.env.SWEEP_OUT ?? ".sweep";
const params = JSON.parse(process.env.SWEEP_PARAMS ?? "{}");
const cookie = process.env.SWEEP_COOKIE ?? "";
const VIEWPORTS = [
  { name: "laptop", width: 1366, height: 1024 },
  { name: "phone", width: 390, height: 844 },
];

// kind: public = reachable without signing in; planner = needs SWEEP_COOKIE.
const PUBLIC = [
  "/login", "/forgot-password", "/start", "/reset-password", "/privacy", "/auth",
  "/w", "/w/[slug]", "/w/[slug]/[household]", "/w/[slug]/[household]/save-the-date",
  "/i/[token]", "/rsvp/[token]", "/registry/[slug]", "/registry/claim/[token]",
  "/m/[token]", "/p/[token]", "/p/[token]/print", "/d/[token]",
];
const PLANNER = [
  "/", "/board", "/budget", "/calendar", "/day", "/events", "/events/[id]/run-sheet",
  "/events/[id]/seating", "/events/[id]/seating/print", "/gallery", "/gifts", "/gifts/claims",
  "/gifts/settings", "/guests", "/guests/[id]", "/guests/import", "/guests/rank", "/households/[id]",
  "/households/new", "/inbox", "/invitations", "/invitations/print", "/invitations/print/stationery",
  "/invitations/save-the-date", "/lists", "/lists/[id]", "/menu", "/moodboards", "/moodboards/[id]",
  "/moodboards/[id]/import", "/moodboards/help", "/questions", "/questions/[id]/answers", "/run-sheet",
  "/run-sheet/links", "/run-sheet/links/preview/[linkId]", "/run-sheet/links/print", "/run-sheet/people",
  "/seating", "/settings", "/settings/activity", "/setup", "/setup/plan", "/shots", "/shots/print",
  "/site", "/site/attire", "/site/extras", "/site/gifts", "/site/guestbook", "/site/history",
  "/site/questions", "/site/songs", "/site/songs/print", "/site/theme", "/timeline", "/travel",
  "/vendors", "/vendors/[id]", "/vendors/contact-sheet", "/site/preview",
].map((p) => p);

const slug = (route, vp) => `${route === "/" ? "home" : route.replace(/^\//, "").replace(/[^\w]+/g, "_")}.${vp}.png`;

function resolve(route) {
  const missing = [];
  const url = route.replace(/\[[^\]]+\]/g, (seg) => {
    if (params[seg] === undefined) missing.push(seg);
    return params[seg] ?? seg;
  });
  return { url, missing };
}

async function capture(name) {
  const { chromium } = createRequire(import.meta.url)("playwright");
  const dir = join(out, name);
  mkdirSync(dir, { recursive: true });
  const notCovered = [];
  const browser = await chromium.launch();
  const jobs = [...PUBLIC.map((r) => ({ r, planner: false })), ...PLANNER.map((r) => ({ r, planner: true }))];
  let taken = 0;
  for (const { r, planner } of jobs) {
    const { url, missing } = resolve(r);
    if (missing.length) { notCovered.push(`${r}\tno SWEEP_PARAMS value for ${missing.join(", ")}`); continue; }
    if (planner && !cookie) { notCovered.push(`${r}\tplanner route and no SWEEP_COOKIE`); continue; }
    for (const vp of VIEWPORTS) {
      const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, reducedMotion: "reduce" });
      if (planner) {
        const host = new URL(base).hostname;
        await context.addCookies(cookie.split(/;\s*/).filter(Boolean).map((p) => {
          const at = p.indexOf("=");
          return { name: p.slice(0, at), value: p.slice(at + 1), domain: host, path: "/" };
        }));
      }
      const page = await context.newPage();
      try {
        const res = await page.goto(base + url, { waitUntil: "networkidle", timeout: 60_000 });
        if (!res || res.status() >= 400) { notCovered.push(`${r}\t${vp.name}: HTTP ${res?.status() ?? "none"}`); continue; }
        await page.screenshot({ path: join(dir, slug(r, vp.name)), fullPage: true });
        taken++;
      } catch (e) {
        notCovered.push(`${r}\t${vp.name}: ${e.message.split("\n")[0]}`);
      } finally { await context.close(); }
    }
  }
  await browser.close();
  writeFileSync(join(dir, "not-covered.txt"), notCovered.join("\n") + "\n");
  console.log(`${taken} captures in ${dir}; ${notCovered.length} not covered (see not-covered.txt)`);
}

function compare(a, b) {
  const hash = (f) => createHash("sha256").update(readFileSync(f)).digest("hex");
  const pngs = (d) => readdirSync(join(out, d)).filter((f) => f.endsWith(".png"));
  const A = new Set(pngs(a)), B = new Set(pngs(b));
  const differ = [], onlyA = [], onlyB = [];
  for (const f of A) { if (!B.has(f)) onlyA.push(f); else if (hash(join(out, a, f)) !== hash(join(out, b, f))) differ.push(f); }
  for (const f of B) if (!A.has(f)) onlyB.push(f);
  const rows = differ.map((f) => `<h3>${f}</h3><div style="display:flex;gap:8px;align-items:flex-start"><img loading="lazy" style="max-width:49%" src="../${a}/${f}"><img loading="lazy" style="max-width:49%" src="../${b}/${f}"></div>`);
  mkdirSync(join(out, "compare"), { recursive: true });
  const report = join(out, "compare", `${a}__${b}.html`);
  writeFileSync(report, `<!doctype html><meta charset=utf-8><title>${a} vs ${b}</title><body style="font:14px sans-serif">${rows.join("") || "<p>No differences.</p>"}`);
  console.log(`${differ.length} differ, ${onlyA.length} only in ${a}, ${onlyB.length} only in ${b}`);
  for (const f of differ) console.log(`  differs: ${f}`);
  for (const f of onlyA) console.log(`  only in ${a}: ${f}`);
  for (const f of onlyB) console.log(`  only in ${b}: ${f}`);
  console.log(`report: ${report}`);
}

const [cmd, x, y] = process.argv.slice(2);
if (cmd === "capture" && x) await capture(x);
else if (cmd === "compare" && x && y && existsSync(join(out, x)) && existsSync(join(out, y))) compare(x, y);
else { console.error("usage: capture <run> | compare <earlier> <later>"); process.exit(2); }
