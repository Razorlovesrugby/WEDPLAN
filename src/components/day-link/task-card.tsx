import { buttonsWork, countdown, cueState, isChanged, timingPhrase } from "@/lib/day-links/my-day";
import type { DayTask } from "@/server/day-links/my-day";
import { fmtRange, fmtTime } from "./format";
import { Badge, Icon, Tick } from "./icon";
import type { Sheet } from "./sheets";

/** One job in full (spec 54 §6.2, §6.3): the Now card on My day, and the job's own screen. */
export function TaskCard({
  task,
  now,
  timeZone,
  busy,
  heading,
  modules,
  onAct,
  onSheet,
  onOpen,
  onTick,
  onPhoto,
  onOpenModule,
}: {
  task: DayTask;
  now: Date;
  timeZone: string;
  busy: boolean;
  heading?: string;
  modules: { key: string; label: string }[];
  onAct: (task: DayTask, action: "start" | "done" | "undo", label: string) => void;
  onSheet: (sheet: Sheet) => void;
  onOpen?: () => void;
  onTick: (stepId: string, ticked: boolean) => void;
  onPhoto: (index: number) => void;
  onOpenModule: (key: string) => void;
}) {
  const works = buttonsWork({ startsAt: task.startsAt }, now, timeZone);
  const open = task.state === "todo" || task.state === "started";
  const cue = cueState(task, now);
  const start = Date.parse(task.startsAt);
  const through = (now.getTime() - start) / Math.max(1, Date.parse(task.endsAt) - start);
  const opens = modules.find((m) => m.key === task.opensModule);
  const chips = isChanged(task) || task.critical || task.lateMinutes;
  const title = <span className="dl-title1" style={{ flex: 1 }}>{task.title}</span>;

  return (
    <section className="dl-card" aria-label={task.title}>
      {cue.kind === "standby" ? (
        <div className="dl-cue standby"><span className="dl-grow"><strong>Standby</strong>Wait for Go</span><span className="n">{countdown(cue.secondsToStart)}</span></div>
      ) : cue.kind === "go" ? (
        <div className="dl-cue go"><span className="dl-grow"><strong>Go now</strong>Started {countdown(cue.secondsSince)} ago</span></div>
      ) : null}
      {heading || open ? (
        <div className="dl-now">
          <span className={heading === "Now" || task.state === "started" ? "live" : undefined}>{task.state === "started" ? "On it" : (heading ?? "To do")}</span>
          {open ? <span>{timingPhrase(task, now)}</span> : null}
        </div>
      ) : null}
      {onOpen ? (
        <button className="dl-open" onClick={onOpen}>{title}<Icon name="chevron" size={20} className="dl-chev" /></button>
      ) : (
        <h2 style={{ display: "flex" }}>{title}</h2>
      )}
      <div className="dl-meta" style={{ marginTop: 4 }}>{fmtRange(task, timeZone)}</div>
      {open && through > 0 ? (
        <div className={through >= 1 ? "dl-meter over" : "dl-meter"} aria-hidden><span style={{ transform: `scaleX(${Math.min(1, through)})` }} /></div>
      ) : null}
      {chips ? (
        <div className="dl-chips">
          {isChanged(task) ? <span className="dl-capsule changed">Changed</span> : null}
          {task.critical ? <span className="dl-capsule">Must not slip</span> : null}
          {task.lateMinutes ? <span className="dl-capsule late">Running late +{task.lateMinutes} min</span> : null}
        </div>
      ) : null}

      {task.location || task.others.length > 0 || task.isLead || task.contact ? (
        <div className="dl-facts">
          {task.location ? (
            <a className="dl-row" href={`https://maps.google.com/?q=${encodeURIComponent(task.address || task.location)}`} target="_blank" rel="noreferrer">
              <Badge name="pin" />
              <span className="dl-grow">
                {task.location}
                {task.address ? <span className="dl-meta" style={{ display: "block" }}>{task.address}</span> : null}
              </span>
              <span className="dl-link">Map</span>
            </a>
          ) : null}
          {task.isLead || task.others.length > 0 ? (
            <div className="dl-row">
              <Badge name="people" tone="grey" />
              <span className="dl-grow">
                {task.isLead ? "You’re leading this" : task.leadName ? `${task.leadName} is leading` : `With ${task.others.join(", ")}`}
                {task.others.length > 0 && (task.isLead || task.leadName) ? <span className="dl-meta" style={{ display: "block" }}>With {task.others.join(", ")}</span> : null}
              </span>
            </div>
          ) : null}
          {task.contact ? (
            <a className="dl-row" href={`tel:${task.contact.phone}`}>
              <Badge name="phone" tone="green" />
              <span className="dl-grow">
                {task.contact.label}
                <span className="dl-meta" style={{ display: "block" }}>Ask if anything&rsquo;s wrong</span>
              </span>
              <span className="dl-link">Call</span>
            </a>
          ) : null}
        </div>
      ) : null}

      {task.instructions ? <p className="dl-body">{task.instructions}</p> : null}

      {task.files.length > 0 ? (
        <div className="dl-thumbs">
          {task.files.map((f, i) =>
            f.mime.startsWith("image/") ? (
              <button key={f.id} onClick={() => onPhoto(i)} aria-label={`Open photo: ${f.caption ?? "Reference photo"}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={f.url} alt="" />
              </button>
            ) : (
              <a key={f.id} href={f.url} target="_blank" rel="noreferrer"><Icon name="file" />{f.caption ?? "Open the file"}</a>
            ),
          )}
        </div>
      ) : null}

      {task.steps.length > 0 ? (
        <>
          <h3 className="dl-h">Steps <span>{task.steps.filter((s) => s.ticked).length} of {task.steps.length}</span></h3>
          {task.steps.map((s) => (
            <label key={s.id} className="dl-step">
              <input type="checkbox" checked={s.ticked} disabled={busy || !works} onChange={(e) => onTick(s.id, e.target.checked)} />
              <Tick on={s.ticked} />
              <span className={s.ticked ? "dl-struck line" : undefined}>{s.text}</span>
            </label>
          ))}
        </>
      ) : null}
      {task.bring.length > 0 && task.state !== "done" ? (
        <>
          <h3 className="dl-h">What to bring</h3>
          <ul className="dl-ul">{task.bring.map((b, i) => <li key={i}><Icon name="bag" size={20} />{b}</li>)}</ul>
        </>
      ) : null}
      {opens ? (
        <button className="dl-btn small soft" style={{ marginTop: 14 }} onClick={() => onOpenModule(opens.key)}>Open the {opens.label.toLowerCase()}</button>
      ) : null}

      {open ? (
        <>
          <div className="dl-cta">
            {task.state === "todo" ? (
              <button className="dl-btn" disabled={busy || !works} onClick={() => onAct(task, "start", "Started")}>
                {works ? <><Icon name="play" size={18} />Start</> : "You can start on the day"}
              </button>
            ) : (
              <button className="dl-btn" disabled={busy || !works} onClick={() => (task.photoOnDone ? onSheet({ kind: "done", task }) : onAct(task, "done", "Done"))}>
                <Icon name={task.photoOnDone ? "camera" : "check"} size={20} />
                {task.photoOnDone ? "Done, add a photo" : "Done"}
              </button>
            )}
          </div>
          <div className="dl-actions">
            <button className="dl-btn grey" disabled={busy || !works} onClick={() => onSheet({ kind: "late", task })}><Icon name="clock" />Running late</button>
            <button className="dl-btn grey" disabled={busy} onClick={() => onSheet({ kind: "help", task })}><Icon name="help" />Need help</button>
            <button className="dl-btn grey" disabled={busy} onClick={() => onSheet({ kind: "more", task })}><Icon name="more" />More</button>
          </div>
          {task.state === "started" && task.startedAt ? <div className="dl-meta" style={{ textAlign: "center", marginTop: 12 }}>Started {fmtTime(task.startedAt, timeZone)}</div> : null}
        </>
      ) : (
        <div style={{ marginTop: 18 }}>
          <button className={`dl-btn ${task.state === "done" ? "green" : "grey"}`} disabled>
            <Icon name={task.state === "done" ? "check" : "handback"} size={20} />
            {task.state === "done" ? `Done ${task.doneAt ? fmtTime(task.doneAt, timeZone) : ""}` : "You handed this back"}
          </button>
          <div className="dl-center" style={{ marginTop: 4 }}>
            <button className="dl-link" style={{ minHeight: 44, padding: "0 16px" }} disabled={busy} onClick={() => onAct(task, "undo", "Undone")}>Undo</button>
          </div>
        </div>
      )}
    </section>
  );
}
