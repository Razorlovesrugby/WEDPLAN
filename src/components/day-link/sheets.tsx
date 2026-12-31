"use client";

import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { HELP_REASONS, LATE_CHOICES } from "@/lib/day-links/state";
import { PHOTO_MAX_BYTES, isPhotoType, shrinkToJpeg } from "@/lib/day-links/photo";
import type { DayTask } from "@/server/day-links/my-day";
import { Badge, Icon } from "./icon";
import { putPhoto } from "./photo-store";

export type Sheet =
  | { kind: "late"; task: DayTask }
  | { kind: "help"; task: DayTask | null }
  | { kind: "handback"; task: DayTask }
  | { kind: "note"; task: DayTask | null }
  | { kind: "done"; task: DayTask }
  | { kind: "more"; task: DayTask };

/** While something covers the page: Esc closes it, the page behind stays put, and focus comes back after. */
function useOverlay(onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    ref.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close.current();
      if (e.key !== "Tab") return;
      const all = [...(ref.current?.querySelectorAll<HTMLElement>("button:not(:disabled), a[href], input, select, textarea") ?? [])];
      const [first, last] = [all[0], all.at(-1)];
      const at = document.activeElement;
      if (e.shiftKey && (at === first || at === ref.current)) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && at === last) {
        e.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      before?.focus?.({ preventScroll: true });
    };
  }, []);
  return ref;
}

const TITLE: Record<Sheet["kind"], string> = {
  late: "How late?",
  help: "What do you need?",
  handback: "Can’t do it",
  note: "Add a note",
  done: "Show it’s done",
  more: "More",
};

function BottomSheet({ title, closing, onClose, children }: { title: string; closing: boolean; onClose: () => void; children: ReactNode }) {
  const ref = useOverlay(onClose);
  const from = useRef<{ y: number; t: number } | null>(null);

  // The sheet follows a finger on its top edge; past a third, or a flick, it closes from where it is.
  const drag = {
    onPointerDown(e: PointerEvent<HTMLDivElement>) {
      if (e.pointerType === "mouse" || (e.target as HTMLElement).closest("button")) return;
      from.current = { y: e.clientY, t: e.timeStamp };
      e.currentTarget.setPointerCapture?.(e.pointerId);
    },
    onPointerMove(e: PointerEvent) {
      if (!from.current || !ref.current) return;
      ref.current.style.transition = "none";
      ref.current.style.transform = `translateY(${Math.max(0, e.clientY - from.current.y)}px)`;
    },
    onPointerUp(e: PointerEvent) {
      if (!from.current || !ref.current) return;
      const dy = e.clientY - from.current.y;
      const speed = dy / Math.max(1, e.timeStamp - from.current.t);
      from.current = null;
      if (dy > ref.current.offsetHeight / 3 || (dy > 40 && speed > 0.6)) return onClose();
      ref.current.style.transition = "transform 300ms var(--dl-spring)";
      ref.current.style.transform = "";
    },
    onPointerCancel() {
      from.current = null;
      if (ref.current) ref.current.style.transform = "";
    },
  };

  return (
    <div className={closing ? "dl-sheet-backdrop closing" : "dl-sheet-backdrop"} onClick={onClose}>
      <div ref={ref} tabIndex={-1} className="dl-sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="dl-sheet-top" {...drag}>
          <div className="dl-grabber" />
          <div>
            <h2 className="dl-title3">{title}</h2>
            <button className="dl-x" aria-label="Close" onClick={onClose}><span><Icon name="close" size={18} /></span></button>
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}

/** A photo from the camera or library, shrunk and kept on the device until sent. */
function PhotoField({ label, onKey }: { label: string; onKey: (key: string | null) => void }) {
  const [preview, setPreview] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);
  return (
    <div>
      {preview ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={preview} alt="Your photo" className="dl-shot" style={{ marginBottom: 8 }} />
      ) : null}
      <label className="dl-btn small grey">
        <Icon name="camera" size={20} />
        {preview ? "Change the photo" : label}
        <input
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            setProblem(null);
            if (!isPhotoType(file.type) && !file.type.startsWith("image/")) return setProblem("That isn't a photo.");
            if (file.size > PHOTO_MAX_BYTES) return setProblem("That photo is too big. Anything under 10 MB is fine.");
            const blob = await shrinkToJpeg(file);
            if (!blob) return setProblem("This phone can't read that photo.");
            try {
              onKey(await putPhoto(blob));
              setPreview(URL.createObjectURL(blob));
            } catch {
              setProblem("This phone couldn't keep the photo.");
            }
          }}
        />
      </label>
      {problem ? <p className="dl-error" role="alert">{problem}</p> : null}
    </div>
  );
}

export function SheetView({
  sheet,
  closing,
  busy,
  error,
  groupMates,
  onClose,
  onLate,
  onHelp,
  onHandBack,
  onNote,
  onDone,
  onMore,
}: {
  sheet: Sheet;
  /** Sliding away: it unmounts when the slide ends. */
  closing: boolean;
  busy: boolean;
  error: string | null;
  groupMates: string[];
  onClose: () => void;
  onLate: (task: DayTask, minutes: number) => void;
  onHelp: (task: DayTask | null, reason: string, text: string, photo: string | null) => void;
  onHandBack: (task: DayTask, reason: string, suggestion: string) => void;
  onNote: (task: DayTask | null, text: string, photo: string | null) => void;
  onDone: (task: DayTask, photo: string | null) => void;
  onMore: (sheet: Sheet) => void;
}) {
  const [text, setText] = useState("");
  const [reason, setReason] = useState<string>(HELP_REASONS[0]);
  const [suggestion, setSuggestion] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);

  return (
    <BottomSheet title={TITLE[sheet.kind]} closing={closing} onClose={onClose}>
      <div className={busy ? "dl-stack dl-busy" : "dl-stack"}>
        {sheet.kind === "late" ? (
          <>
            <div className="dl-actions" style={{ marginTop: 0 }}>
              {LATE_CHOICES.map((m) => (
                <button key={m} className="dl-btn grey big" disabled={busy} onClick={() => onLate(sheet.task, m)}>+{m}<small>min</small></button>
              ))}
            </div>
            <p className="dl-meta">This tells the planner. It doesn&rsquo;t move the schedule.</p>
          </>
        ) : null}
        {sheet.kind === "done" ? (
          <>
            <p className="dl-meta">A photo helps the couple see it. It&rsquo;s never required.</p>
            <PhotoField label="Take a photo" onKey={setPhoto} />
            <button className="dl-btn" disabled={busy} onClick={() => onDone(sheet.task, photo)}><Icon name="check" size={20} />{photo ? "Done" : "Done without a photo"}</button>
          </>
        ) : null}
        {sheet.kind === "help" ? (
          <>
            <div className="dl-group" role="radiogroup" aria-label="What do you need?">
              {HELP_REASONS.map((r) => (
                <button key={r} role="radio" aria-checked={reason === r} className="dl-row" onClick={() => setReason(r)}>
                  <span className="dl-grow">{r}</span>
                  {reason === r ? <Icon name="check" size={20} className="dl-chosen" /> : null}
                </button>
              ))}
            </div>
            <textarea className="dl-field" rows={2} aria-label="Anything to add?" placeholder="Anything to add? (optional)" value={text} onChange={(e) => setText(e.target.value)} maxLength={500} />
            <PhotoField label="Show what's wrong" onKey={setPhoto} />
            <button className="dl-btn" disabled={busy} onClick={() => onHelp(sheet.task, reason, text, photo)}>Ask for help</button>
          </>
        ) : null}
        {sheet.kind === "handback" ? (
          <>
            <p className="dl-meta">Say why, in a line. The planner will find someone else.</p>
            <input className="dl-field" aria-label="Why?" placeholder="Why?" value={text} onChange={(e) => setText(e.target.value)} maxLength={300} />
            {groupMates.length > 0 ? (
              <label className="dl-picker" style={{ marginTop: 0 }}>
                <select className="dl-field" style={{ background: "var(--dl-raised-card)", boxShadow: "none", fontWeight: 400 }} value={suggestion} onChange={(e) => setSuggestion(e.target.value)} aria-label="Who could take it?">
                  <option value="">Who could take it? (optional)</option>
                  {groupMates.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
                <Icon name="chevron" size={18} />
              </label>
            ) : null}
            <button className="dl-btn" disabled={busy || !text.trim()} onClick={() => onHandBack(sheet.task, text, suggestion)}>Hand it back</button>
          </>
        ) : null}
        {sheet.kind === "note" ? (
          <>
            <textarea className="dl-field" rows={3} aria-label="Your note" placeholder="Gate is locked, using the side entrance" value={text} onChange={(e) => setText(e.target.value)} maxLength={500} />
            <PhotoField label="Add a photo" onKey={setPhoto} />
            <button className="dl-btn" disabled={busy || !text.trim()} onClick={() => onNote(sheet.task, text, photo)}>Send</button>
          </>
        ) : null}
        {sheet.kind === "more" ? (
          <div className="dl-group badged">
            <button className="dl-row" onClick={() => onMore({ kind: "note", task: sheet.task })}>
              <Badge name="note" />
              <span className="dl-grow">Add a note<span className="dl-meta" style={{ display: "block" }}>Tell the planner something</span></span>
              <Icon name="chevron" size={18} className="dl-chev" />
            </button>
            <button className="dl-row" onClick={() => onMore({ kind: "handback", task: sheet.task })}>
              <Badge name="handback" tone="orange" />
              <span className="dl-grow">Can&rsquo;t do it<span className="dl-meta" style={{ display: "block" }}>Hand this job back</span></span>
              <Icon name="chevron" size={18} className="dl-chev" />
            </button>
          </div>
        ) : null}
      </div>
      {error ? <p className="dl-error" role="alert">{error}</p> : null}
    </BottomSheet>
  );
}

export function PhotoViewer({ files, index, onClose }: { files: DayTask["files"]; index: number; onClose: () => void }) {
  const images = files.filter((f) => f.mime.startsWith("image/"));
  const start = Math.max(0, images.findIndex((f) => f.id === files[index]?.id));
  const [at, setAt] = useState(start);
  const root = useOverlay(onClose);
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = strip.current;
    if (el) el.scrollLeft = start * el.clientWidth;
  }, [start]);
  return (
    <div ref={root} tabIndex={-1} className="dl-viewer" role="dialog" aria-modal="true" aria-label="Photos">
      <div className="dl-viewer-top">
        <span>{images.length > 1 ? `${at + 1} of ${images.length}` : ""}</span>
        <button className="dl-x" aria-label="Close" onClick={onClose}><span><Icon name="close" size={18} /></span></button>
      </div>
      <div className="dl-viewer-strip" ref={strip} onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / Math.max(1, e.currentTarget.clientWidth)))}>
        {images.map((f) => (
          <figure key={f.id}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={f.url} alt={f.caption ?? "Reference photo"} />
            {f.caption ? <figcaption>{f.caption}</figcaption> : null}
          </figure>
        ))}
      </div>
    </div>
  );
}
