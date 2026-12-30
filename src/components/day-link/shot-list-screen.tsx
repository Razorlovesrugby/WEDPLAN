"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { loadShotModule, type ShotModuleData, type ShotModuleSection } from "@/server/actions/shot-module";
import { callUp, canGo, type OrderShot } from "@/lib/shots/order";
import { behindSchedule, counts, missedShots, nextShot } from "@/lib/shots/progress";
import { parseQueue, enqueue, serialiseQueue, type QueuedOp } from "@/lib/day-links/offline-queue";
import type { ShotItem } from "@/lib/shots/model";
import { sendOp } from "./dispatch";
import { fmtTime, personInitials } from "./format";
import { Badge, Icon, Tick } from "./icon";
import type { ModuleScreenProps } from "./modules";
import { PhotoViewer } from "./sheets";

type Status = ShotItem["status"];
type Override = { status: Status; at: string };

/**
 * What each link last showed, kept while the page is open: coming back from My
 * day is instant, and taps made with no signal are still there.
 */
const kept = new Map<string, { data: ShotModuleData; overrides: Record<string, Override> }>();

/** Everyone in a list this long has to be searched for, not scrolled to. */
const FACES_TO_SEARCH = 8;

/**
 * The Shot list module (spec 52 §5): Now, All shots and Faces. The status a
 * tap sets is sent at once or, with no signal, kept in the same device queue
 * as the rest of the link and sent in order. The latest tap wins on the server.
 */
export function ShotListScreen({ token, tab }: ModuleScreenProps) {
  const queueKey = `dl-queue-${token.slice(0, 12)}`;
  const [data, setData] = useState<ShotModuleData | null>(() => kept.get(token)?.data ?? null);
  const [error, setError] = useState<string | null>(null);
  const [overrides, setOverrides] = useState<Record<string, Override>>(() => kept.get(token)?.overrides ?? {});
  const [viewing, setViewing] = useState<{ url: string; caption: string } | null>(null);
  const [find, setFind] = useState("");
  /** A shot picked out of order from Up next. Any tap on it goes back to the list's order. */
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [sectionId, setSectionId] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "left" | "must" | "missed">("all");
  const [now, setNow] = useState(() => new Date());
  const lastTap = useRef<{ shotId: string; previous: Status } | null>(null);
  const [canUndo, setCanUndo] = useState(false);

  useEffect(() => {
    if (data) kept.set(token, { data, overrides });
  }, [token, data, overrides]);

  const refresh = useCallback(async () => {
    try {
      const result = await loadShotModule(token);
      if (result.ok) {
        setData(result.data);
        setError(null);
      } else setError(result.error);
    } catch {
      // Offline: keep showing what we have, and say so if that is nothing.
      if (!kept.has(token)) setError("No signal. It opens as soon as you’re back online.");
    }
  }, [token]);

  useEffect(() => {
    void refresh();
    const poll = setInterval(() => {
      if (document.visibilityState === "visible" && navigator.onLine) void refresh();
    }, 15_000);
    const online = () => void refresh();
    window.addEventListener("online", online);
    const clock = setInterval(() => setNow(new Date()), 15_000);
    return () => {
      clearInterval(poll);
      clearInterval(clock);
      window.removeEventListener("online", online);
    };
  }, [refresh]);

  const sections: ShotModuleSection[] = useMemo(
    () =>
      (data?.sections ?? []).map((sec) => ({
        ...sec,
        shots: sec.shots.map((s) => {
          const o = overrides[s.id];
          return o && (!s.statusAt || Date.parse(o.at) > Date.parse(s.statusAt)) ? { ...s, status: o.status, statusAt: o.at } : s;
        }),
      })),
    [data, overrides],
  );

  const current =
    sections.find((s) => s.id === sectionId) ??
    sections.find((s) => s.startsAt && s.endsAt && now >= new Date(s.startsAt) && now < new Date(s.endsAt) && nextShot(s.shots)) ??
    sections.find((s) => nextShot(s.shots)) ??
    sections[0] ??
    null;

  const chosen = current?.shots.find((s) => s.id === chosenId && (s.status === "todo" || s.status === "later"));
  const next = current ? (chosen ?? nextShot(current.shots)) : null;
  const upcoming = current && next ? current.shots.filter((s) => s.id !== next.id && (s.status === "todo" || s.status === "later")).slice(0, 3) : [];
  // The next reference photo is fetched early, so Taken moves straight to it.
  const nextPhoto = upcoming.find((s) => s.referenceUrl)?.referenceUrl ?? null;
  useEffect(() => {
    if (nextPhoto) new Image().src = nextPhoto;
  }, [nextPhoto]);
  const faceById = useMemo(() => new Map((data?.faces ?? []).map((f) => [`guest:${f.id}`, f])), [data]);

  /** Sets a status: sent now, or kept on the phone until the signal returns. */
  const setStatus = useCallback(
    async (shot: ShotItem, status: Status) => {
      const at = new Date().toISOString();
      lastTap.current = { shotId: shot.id, previous: shot.status };
      setCanUndo(status !== "todo");
      setChosenId(null);
      setOverrides((o) => ({ ...o, [shot.id]: { status, at } }));
      const op: QueuedOp = { id: crypto.randomUUID(), name: "setShotStatus", args: [shot.id, status, at], tappedAt: at, label: `${shot.title}: ${status}` };
      let waiting: QueuedOp[] = [];
      try {
        waiting = parseQueue(localStorage.getItem(queueKey));
      } catch {
        /* no storage: send directly */
      }
      if (waiting.length === 0 && navigator.onLine) {
        const outcome = await sendOp(token, op);
        if (outcome.kind === "sent") {
          if (status === "taken") navigator.vibrate?.([20, 60, 20]);
          void refresh();
          return;
        }
        if (outcome.kind === "rejected") {
          setError(outcome.error);
          setOverrides((o) => {
            const { [shot.id]: _drop, ...rest } = o;
            return rest;
          });
          return;
        }
      }
      try {
        localStorage.setItem(queueKey, serialiseQueue(enqueue(parseQueue(localStorage.getItem(queueKey)), op)));
        window.dispatchEvent(new Event("dl-queue"));
      } catch {
        setError("Couldn't keep that tap on this phone. Try again.");
      }
    },
    [queueKey, refresh, token],
  );

  /** Back to what the last tap replaced. Looks in every section: taking a section's last shot moves on to the next. */
  function undo() {
    const last = lastTap.current;
    const shot = last ? sections.flatMap((s) => s.shots).find((s) => s.id === last.shotId) : undefined;
    if (last && shot) void setStatus(shot, last.previous).then(() => setCanUndo(false));
  }

  if (!data && error) return <div className="dl-card dl-empty"><Badge name="camera" tone="grey" /><div className="dl-title3">Can&rsquo;t open the shot list</div><div className="dl-meta">{error}</div></div>;
  if (!data) return <div role="status" aria-label="Loading the shot list"><div className="dl-skel" style={{ height: 40, width: "45%", borderRadius: 12, marginTop: 4 }} /><div className="dl-skel" style={{ height: 300 }} /><div className="dl-skel" style={{ height: 140 }} /></div>;
  if (sections.length === 0) return <div className="dl-card dl-empty"><Badge name="camera" /><div className="dl-title3">No shots yet</div><div className="dl-meta">They&rsquo;ll show up here when the couple adds them.</div></div>;

  const couple = new Set(sections.flatMap((s) => s.shots.flatMap((sh) => sh.people.filter((p) => p.kind === "person").map((p) => p.key))));
  const viewerEl = viewing ? <PhotoViewer files={[{ id: "photo", url: viewing.url, mime: "image/*", caption: viewing.caption }]} index={0} onClose={() => setViewing(null)} /> : null;
  const errorEl = error ? <p className="dl-error" role="alert">{error}</p> : null;

  if (tab === "shot_faces") {
    const wanted = find.trim().toLowerCase();
    const faces = data.faces.filter((f) => `${f.name} ${f.relationship ?? ""}`.toLowerCase().includes(wanted));
    return (
      <>
        <h1 className="dl-large">Faces</h1>
        <p className="dl-sub">Who&rsquo;s who in the photos</p>
        {data.faces.length > FACES_TO_SEARCH ? (
          <label className="dl-search">
            <Icon name="search" size={18} />
            <input type="search" className="dl-field" aria-label="Search faces" placeholder="Search" value={find} onChange={(e) => setFind(e.target.value)} />
          </label>
        ) : null}
        {data.faces.length === 0 ? (
          <div className="dl-card dl-empty"><Badge name="people" /><div className="dl-title3">No faces yet</div><div className="dl-meta">Guests with a photo or a relationship show up here.</div></div>
        ) : faces.length === 0 ? (
          <div className="dl-card dl-empty"><div className="dl-title3">No one by that name</div></div>
        ) : (
          <div className="dl-group" style={{ marginTop: 16, ["--dl-inset" as string]: "92px" }}>
            {faces.map((f) => (
              <div key={f.id} className="dl-row" style={{ alignItems: "flex-start" }}>
                {f.photoUrl ? (
                  <button type="button" className="dl-face" aria-label={`See ${f.name} full screen`} onClick={() => setViewing({ url: f.photoUrl!, caption: f.name })}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={f.photoUrl} alt="" loading="lazy" decoding="async" className="dl-avatar big" />
                  </button>
                ) : (
                  <span aria-hidden className="dl-avatar big">{personInitials(f.name)}</span>
                )}
                <div className="dl-grow">
                  <div className="dl-headline">{f.name}</div>
                  {f.relationship ? <div className="dl-meta">{f.relationship}</div> : null}
                  {f.vendorNote ? <div style={{ color: "var(--dl-orange-ink)", fontSize: "0.9375rem", fontWeight: 500 }}>{f.vendorNote}</div> : null}
                  {f.shots.length ? <div className="dl-meta">In {f.shots.length} {f.shots.length === 1 ? "shot" : "shots"}: {f.shots.join(", ")}</div> : null}
                </div>
              </div>
            ))}
          </div>
        )}
        {viewerEl}
      </>
    );
  }

  if (tab === "shot_all") {
    const groups = sections.flatMap((sec) => {
      const missed = new Set(missedShots(sec.shots, sec.endsAt, now).map((s) => s.id));
      const shown = sec.shots.filter((s) =>
        filter === "left" ? s.status === "todo" || s.status === "later" : filter === "must" ? s.mustHave : filter === "missed" ? missed.has(s.id) : true,
      );
      return shown.length ? [{ sec, shown }] : [];
    });
    return (
      <>
        <h1 className="dl-large">All shots</h1>
        <div className="dl-segment" role="group" aria-label="Show">
          {(["all", "left", "must", "missed"] as const).map((f) => (
            <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>
              {f === "all" ? "All" : f === "left" ? "Left" : f === "must" ? "Must-have" : "Missed"}
            </button>
          ))}
        </div>
        {errorEl}
        {groups.length === 0 ? (
          <div className="dl-card dl-empty"><Badge name="check" tone="green" /><div className="dl-title3">{filter === "missed" ? "Nothing missed" : filter === "left" ? "All taken" : "No must-haves"}</div></div>
        ) : null}
        {groups.map(({ sec, shown }) => (
          <section key={sec.id}>
            <h2 className="dl-foot">{sec.name}<span className="dl-meta">{counts(sec.shots).taken} of {sec.shots.length}</span></h2>
            <div className="dl-group" style={{ ["--dl-inset" as string]: "52px" }}>
              {shown.map((s) => (
                <button key={s.id} className="dl-row" style={{ alignItems: "flex-start" }} aria-pressed={s.status === "taken"} onClick={() => void setStatus(s, s.status === "taken" ? "todo" : "taken")}>
                  <Tick on={s.status === "taken"} />
                  <span className="dl-grow">
                    <span className={s.status === "taken" ? "dl-headline dl-struck" : "dl-headline"}>{s.title}</span>
                    <span className="dl-meta" style={{ display: "block" }}>{s.people.map((p) => p.name).join(", ") || "Nobody listed"}</span>
                    {s.mustHave || s.status === "skipped" || s.status === "later" ? (
                      <span className="dl-chips" style={{ marginTop: 6 }}>
                        {s.mustHave ? <span className="dl-capsule"><Icon name="star" size={12} />Must-have</span> : null}
                        {s.status === "later" ? <span className="dl-capsule late">Later</span> : s.status === "skipped" ? <span className="dl-capsule">Skipped</span> : null}
                      </span>
                    ) : null}
                  </span>
                </button>
              ))}
            </div>
          </section>
        ))}
      </>
    );
  }

  // Now
  if (!current) return null;
  const order: OrderShot[] = current.shots.map((s) => ({ id: s.id, people: s.people.map((p) => p.key) }));
  const index = next ? current.shots.findIndex((s) => s.id === next.id) : -1;
  const byKey = new Map(current.shots.flatMap((s) => s.people).map((p) => [p.key, p.name]));
  const names = (keys: string[]) => keys.map((k) => byKey.get(k) ?? k).join(", ");
  const up = next ? callUp(order, index, couple) : [];
  const free = index > 0 ? canGo(order, index, couple) : [];
  const progress = counts(current.shots);
  const known = next ? next.people.filter((p) => faceById.get(p.key)?.photoUrl) : [];
  const behind = behindSchedule(current.shots, current.startsAt, current.endsAt, now);
  return (
    <>
      <h1 className="dl-large">Now</h1>
      {sections.length > 1 ? (
        <label className="dl-picker">
          <select className="dl-field" aria-label="Section" value={current.id} onChange={(e) => { setSectionId(e.target.value); setChosenId(null); }}>
            {sections.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
          <Icon name="chevron" size={18} />
        </label>
      ) : (
        <p className="dl-headline">{current.name}</p>
      )}
      <div className="dl-meter" aria-hidden><span style={{ transform: `scaleX(${progress.total ? progress.taken / progress.total : 0})` }} /></div>
      <div className="dl-now" style={{ margin: "8px 2px 0", fontWeight: 500 }}>
        <span>{progress.taken} of {progress.total} taken{current.startsAt && current.endsAt ? ` · ${fmtTime(current.startsAt, data.timeZone)} – ${fmtTime(current.endsAt, data.timeZone)}` : ""}</span>
        {current.startsAt ? <span role="status" className={behind ? "dl-capsule late" : "dl-capsule done"}>{behind ? "Behind" : "On time"}</span> : null}
      </div>
      {errorEl}
      {!next ? (
        <div className="dl-card dl-empty dl-appear">
          <Badge name="check" tone="green" />
          <div className="dl-title3">All done here</div>
          <div className="dl-meta">{progress.taken} taken{progress.skipped ? ` · ${progress.skipped} skipped` : ""}</div>
        </div>
      ) : (
        <section key={next.id} className="dl-card dl-appear" aria-label={next.title}>
          {next.mustHave ? <span className="dl-capsule" style={{ marginBottom: 8 }}><Icon name="star" size={12} />Must-have</span> : null}
          <h2 className="dl-title1">{next.title}</h2>
          <div className="dl-meta" style={{ marginTop: 4 }}>{next.people.map((p) => p.name).join(", ") || "Nobody listed"}</div>
          {known.length > 0 ? (
            <div className="dl-faces" role="group" aria-label="Faces to look for">
              {known.map((p) => {
                const url = faceById.get(p.key)!.photoUrl!;
                return (
                  <button key={p.key} type="button" className="dl-face" aria-label={`See ${p.name} full screen`} onClick={() => setViewing({ url, caption: p.name })}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url} alt="" decoding="async" className="dl-avatar big" />
                    <span>{p.name.split(" ")[0]}</span>
                  </button>
                );
              })}
            </div>
          ) : null}
          {next.note ? <p className="dl-caution"><Icon name="note" size={20} />{next.note}</p> : null}
          {next.referenceUrl ? (
            <button type="button" className="dl-refbtn" aria-label="See the reference photo full screen" onClick={() => setViewing({ url: next.referenceUrl!, caption: next.title })}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={next.referenceUrl} alt="Reference" decoding="async" className="dl-ref" />
            </button>
          ) : null}
          {up.length > 0 || free.length > 0 ? (
            <div className="dl-facts">
              {up.length > 0 ? <div className="dl-row"><Badge name="megaphone" /><span className="dl-grow"><span className="dl-meta" style={{ display: "block" }}>Call up</span><span className="dl-headline">{names(up)}</span></span></div> : null}
              {free.length > 0 ? <div className="dl-row"><Badge name="check" tone="grey" /><span className="dl-grow"><span className="dl-meta" style={{ display: "block" }}>Can go</span>{names(free)}</span></div> : null}
            </div>
          ) : null}
          <div className="dl-cta">
            <button className="dl-btn" style={{ minHeight: 64, fontSize: "1.25rem" }} onClick={() => void setStatus(next, "taken")}><Icon name="check" />Taken</button>
          </div>
          <div className="dl-actions">
            <button className="dl-btn grey" disabled={!canUndo} onClick={undo}><Icon name="handback" />Undo</button>
            <button className="dl-btn grey" onClick={() => void setStatus(next, "later")}><Icon name="clock" />Later</button>
            <button className="dl-btn grey" onClick={() => void setStatus(next, "skipped")}><Icon name="close" />Skip</button>
          </div>
        </section>
      )}
      {upcoming.length > 0 ? (
        <>
          <h2 className="dl-foot">Up next</h2>
          <div className="dl-group">
            {upcoming.map((s) => (
              <button key={s.id} type="button" className="dl-row" aria-label={`Do ${s.title} now`} onClick={() => { setChosenId(s.id); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
                <span className="dl-grow">
                  <span className="dl-headline" style={{ display: "block" }}>{s.title}</span>
                  <span className="dl-meta" style={{ display: "block" }}>{s.people.map((p) => p.name).join(", ")}</span>
                </span>
                {s.status === "later" ? <span className="dl-capsule late">Later</span> : null}
                <Icon name="chevron" size={16} className="dl-chev" />
              </button>
            ))}
          </div>
        </>
      ) : null}
      {viewerEl}
    </>
  );
}
