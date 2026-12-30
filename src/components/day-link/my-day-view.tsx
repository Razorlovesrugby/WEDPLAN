"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  claimOpenTask,
  markAnnouncementsSeen,
  markTaskSeen,
  recordOpened,
  removePushSubscription,
  savePushSubscription,
} from "@/server/actions/day-link-taps";
import {
  CUE_POLL_MS,
  POLL_MS,
  arrangeMyDay,
  countdown,
  cueState,
  dayPhase,
  isChanged,
  pollInterval,
  type MyDayTask,
} from "@/lib/day-links/my-day";
import { activeModules, tabBar } from "@/lib/day-links/modules";
import {
  afterFlush,
  enqueue,
  flushQueue,
  parseQueue,
  serialiseQueue,
  waitingLabel,
  type QueuedOp,
} from "@/lib/day-links/offline-queue";
import { nextState } from "@/lib/day-links/state";
import { initialsOf } from "@/lib/day-links/initials";
import type { DayTask, MyDayData } from "@/server/day-links/my-day";
import { sendOp } from "./dispatch";
import { fmtDay, fmtRange, fmtTime, otherDay, personInitials } from "./format";
import { Badge, Icon, Tick, type IconName } from "./icon";
import { MODULE_SCREENS } from "./modules";
import { NavBar } from "./nav-bar";
import { PhotoViewer, SheetView, type Sheet } from "./sheets";
import { TaskCard } from "./task-card";

type Wedding = { name: string; timeZone: string; date: string | null };
type Toast = { text: string; undo?: () => void } | null;

/** How long a sheet takes to slide away (day-link.css). */
const SHEET_OUT_MS = 220;

const TAB_ICON: Record<string, IconName> = { my_day: "sun", shot_now: "camera", shot_all: "list", shot_faces: "people" };

function buzz(pattern: number | number[]) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* haptics are a nicety */
  }
}

function deviceId(): string {
  try {
    const key = "dl-device";
    let id = localStorage.getItem(key);
    if (!id) {
      id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
      localStorage.setItem(key, id);
    }
    return id;
  } catch {
    return "no-storage-device";
  }
}

function toTask(t: DayTask): MyDayTask {
  return { id: t.id, title: t.title, startsAt: t.startsAt, endsAt: t.endsAt, state: t.state, updatedAt: t.updatedAt, seenAt: t.seenAt, lateMinutes: t.lateMinutes };
}

/** What the screen shows while taps wait to send: the loaded tasks with the queue replayed over them. */
function withQueued(tasks: DayTask[], queue: readonly QueuedOp[]): DayTask[] {
  const out = tasks.map((t) => ({ ...t, steps: t.steps.map((s) => ({ ...s })) }));
  const byId = new Map(out.map((t) => [t.id, t]));
  for (const op of queue) {
    if (op.name === "setTaskState") {
      const [itemId, action, tappedAt] = op.args as [string, "start" | "done" | "undo", string];
      const task = byId.get(itemId);
      const target = task ? nextState({ state: task.state, startedAt: task.startedAt }, action) : null;
      if (task && target) {
        task.state = target;
        if (action === "start") task.startedAt = tappedAt;
        if (action === "done") task.doneAt = tappedAt;
        if (action === "undo") task.doneAt = null;
      }
    } else if (op.name === "handBack") {
      const task = byId.get(op.args[0] as string);
      if (task) task.state = "handed_back";
    } else if (op.name === "reportLate") {
      const task = byId.get(op.args[0] as string);
      if (task) task.lateMinutes = op.args[1] as number;
    } else if (op.name === "tickStep") {
      const [stepId, ticked] = op.args as [string, boolean];
      for (const task of out) for (const step of task.steps) if (step.id === stepId) step.ticked = ticked;
    } else if (op.name === "confirmTasks") {
      for (const id of op.args[0] as string[]) {
        const task = byId.get(id);
        if (task) task.confirmedAt = op.tappedAt;
      }
    }
  }
  return out;
}

export function MyDayView({
  token,
  helperName,
  wedding,
  initial,
  vapidKey,
  readOnly = false,
}: {
  token: string;
  helperName: string;
  wedding: Wedding;
  initial: MyDayData;
  vapidKey: string | null;
  /** "See what they see": nothing is recorded and no tap is sent. */
  readOnly?: boolean;
}) {
  const router = useRouter();
  const queueKey = `dl-queue-${token.slice(0, 12)}`;
  const [now, setNow] = useState(() => new Date());
  const [sheet, setSheetNow] = useState<Sheet | null>(null);
  const [closing, setClosing] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [toast, setToast] = useState<Toast>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [welcomed, setWelcomed] = useState(true);
  const [queue, setQueue] = useState<QueuedOp[]>([]);
  const [online, setOnline] = useState(true);
  const [allSent, setAllSent] = useState(false);
  const [tab, setTab] = useState("my_day");
  const [viewer, setViewer] = useState<{ files: DayTask["files"]; index: number } | null>(null);
  const [pushOn, setPushOn] = useState(false);
  const flushing = useRef(false);
  const seenAnnouncements = useRef(new Set<string>());
  const data = initial;

  // A tap shows at once (§4.3): it is replayed over the loaded tasks until the page has reloaded past it.
  const [inFlight, setInFlight] = useState<QueuedOp[]>([]);
  const settled = useRef(new Set<string>());
  useEffect(() => {
    if (settled.current.size === 0) return;
    const gone = settled.current;
    settled.current = new Set();
    setInFlight((was) => was.filter((op) => !gone.has(op.id)));
  }, [data]);

  const tasks = useMemo(() => withQueued(data.tasks, [...queue, ...inFlight]), [data.tasks, queue, inFlight]);

  const setSheet = useCallback((next: Sheet | null) => {
    clearTimeout(closeTimer.current);
    if (next) {
      setClosing(false);
      return setSheetNow(next);
    }
    setClosing(true);
    closeTimer.current = setTimeout(() => {
      setSheetNow(null);
      setClosing(false);
    }, SHEET_OUT_MS);
  }, []);
  useEffect(() => () => clearTimeout(closeTimer.current), []);
  const modules = useMemo(() => activeModules(data.modules), [data.modules]);
  const tabs = useMemo(() => tabBar(modules), [modules]);

  // First open on this device (§6.1), the "opened" row, the saved queue and the service worker.
  useEffect(() => {
    try {
      setWelcomed(localStorage.getItem(`dl-welcomed-${token.slice(0, 12)}`) === "1");
      setQueue(parseQueue(localStorage.getItem(queueKey)));
    } catch {
      setWelcomed(false);
    }
    setOnline(navigator.onLine);
    if (!readOnly) {
      void recordOpened(token, deviceId()).catch(() => undefined);
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker
          .register("/day-sw.js", { scope: "/d/" })
          .then((reg) => reg.pushManager?.getSubscription())
          .then((sub) => setPushOn(Boolean(sub)))
          .catch(() => undefined);
      }
    }
  }, [token, queueKey, readOnly]);

  useEffect(() => {
    const reload = () => {
      try {
        setQueue(parseQueue(localStorage.getItem(queueKey)));
      } catch {
        /* nothing to reload */
      }
    };
    window.addEventListener("dl-queue", reload);
    return () => window.removeEventListener("dl-queue", reload);
  }, [queueKey]);

  const saveQueue = useCallback(
    (next: QueuedOp[]) => {
      setQueue(next);
      try {
        localStorage.setItem(queueKey, serialiseQueue(next));
      } catch {
        /* a full or blocked store only loses persistence across a restart */
      }
    },
    [queueKey],
  );

  // Send what is waiting, in order, when the connection returns (§6.8).
  const flush = useCallback(async () => {
    if (flushing.current || readOnly) return;
    let current: QueuedOp[] = [];
    try {
      current = parseQueue(localStorage.getItem(queueKey));
    } catch {
      return;
    }
    if (current.length === 0) return;
    flushing.current = true;
    try {
      const result = await flushQueue(current, (op) => sendOp(token, op));
      let stored: QueuedOp[] = [];
      try {
        stored = parseQueue(localStorage.getItem(queueKey));
      } catch {
        stored = current;
      }
      saveQueue(afterFlush(stored, current, result.remaining));
      if (result.rejected.length > 0) setError(result.rejected[0]!.error);
      if (result.sent > 0 && result.remaining.length === 0) {
        setAllSent(true);
        setTimeout(() => setAllSent(false), 3000);
      }
      if (result.sent > 0 || result.rejected.length > 0) router.refresh();
    } finally {
      flushing.current = false;
    }
  }, [queueKey, readOnly, router, saveQueue, token]);

  useEffect(() => {
    const goOnline = () => {
      setOnline(true);
      void flush();
    };
    const goOffline = () => setOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    const retry = setInterval(() => void flush(), 10_000);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
      clearInterval(retry);
    };
  }, [flush]);

  // The clock and the poll: 15 seconds, or 3 while a cue is live (§6.9, §6.16).
  // A cue nobody called must not keep a phone polling after the day is over.
  const phase = dayPhase(tasks, now, wedding.timeZone);
  const interval = pollInterval(
    (phase === "day" ? tasks : []).map((t) => ({ startsAt: t.startsAt, isCue: t.isCue, cueCalledAt: t.cueCalledAt, state: t.state })),
    now,
  );
  useEffect(() => {
    const tick = setInterval(() => setNow(new Date()), interval === CUE_POLL_MS ? 1000 : POLL_MS);
    const poll = setInterval(() => {
      if (document.visibilityState === "visible" && navigator.onLine) router.refresh();
    }, interval);
    const visible = () => {
      if (document.visibilityState === "visible") {
        setNow(new Date());
        if (navigator.onLine) router.refresh();
      }
    };
    document.addEventListener("visibilitychange", visible);
    return () => {
      clearInterval(tick);
      clearInterval(poll);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [router, interval]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(id);
  }, [toast]);

  // Opening the page marks announcements seen (§6.13).
  useEffect(() => {
    if (readOnly) return;
    const fresh = data.announcements.filter((a) => !seenAnnouncements.current.has(a.id)).map((a) => a.id);
    if (fresh.length === 0) return;
    fresh.forEach((id) => seenAnnouncements.current.add(id));
    void markAnnouncementsSeen(token, fresh).catch(() => undefined);
  }, [data.announcements, readOnly, token]);

  const arranged = useMemo(() => arrangeMyDay(tasks.map(toTask), now), [tasks, now]);
  const byId = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);
  const openTask = openId ? (byId.get(openId) ?? null) : null;
  const nowTask = arranged.now ? (byId.get(arranged.now.id) ?? null) : null;
  // A job opens at its top; Back returns to where the list was.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (openId) window.scrollTo(0, 0);
    else if (wasOpen.current) window.scrollTo(0, listScroll.current);
    wasOpen.current = Boolean(openId);
  }, [openId]);
  const openHelp = data.help.find((h) => !h.answeredAt);
  const answeredHelp = data.help.find((h) => h.answeredAt && h.answer);
  const unconfirmed = tasks.filter((t) => !t.confirmedAt && t.state === "todo" && phase !== "after");

  // A cue turning to Go buzzes the phone (§6.16).
  const goIds = tasks.filter((t) => cueState(t, now).kind === "go").map((t) => t.id).join(",");
  const lastGo = useRef("");
  useEffect(() => {
    if (goIds && goIds !== lastGo.current) buzz([300, 100, 300]);
    lastGo.current = goIds;
  }, [goIds]);

  /**
   * One tap: sent at once when there is a signal, kept on the device when
   * there isn't (§6.8). Resolves true when it was sent or kept.
   */
  const tap = useCallback(
    async (name: string, args: unknown[], label: string, done: string, undo?: () => void, haptic?: number | number[]): Promise<boolean> => {
      if (readOnly) {
        setToast({ text: "Preview only. Nothing was sent." });
        return false;
      }
      setError(null);
      if (haptic) buzz(haptic);
      const op: QueuedOp = { id: crypto.randomUUID(), name, args, tappedAt: new Date().toISOString(), label };
      const waiting = parseQueue(localStorage.getItem(queueKey));
      if (waiting.length > 0 || !navigator.onLine) {
        saveQueue(enqueue(waiting, op));
        setToast({ text: `${done} · saved, will send when you're back online`, undo });
        return true;
      }
      setBusy(true);
      setInFlight((was) => [...was, op]);
      const drop = () => setInFlight((was) => was.filter((x) => x.id !== op.id));
      try {
        const outcome = await sendOp(token, op);
        if (outcome.kind === "sent") {
          settled.current.add(op.id);
          setToast({ text: `${done} · sent to the planner`, undo });
          router.refresh();
          return true;
        }
        drop();
        if (outcome.kind === "rejected") {
          setError(outcome.error);
          return false;
        }
        // Re-read: a flush may have changed the stored queue while we waited on the network.
        saveQueue(enqueue(parseQueue(localStorage.getItem(queueKey)), op));
        setToast({ text: `${done} · saved, will send when you're back online`, undo });
        return true;
      } finally {
        setBusy(false);
      }
    },
    [queueKey, readOnly, router, saveQueue, token],
  );

  function act(task: DayTask, action: "start" | "done" | "undo", label: string, photoKey: string | null = null) {
    const haptic = action === "start" ? 10 : action === "done" ? [20, 60, 20] : undefined;
    const args: unknown[] = [task.id, action, new Date().toISOString()];
    if (photoKey) args.push(photoKey);
    void tap("setTaskState", args, `${label} ${task.title}`, label, action === "undo" ? undefined : () => act(task, "undo", "Undone"), haptic);
  }

  const listScroll = useRef(0);
  function open(task: DayTask) {
    listScroll.current = window.scrollY;
    setOpenId(task.id);
    if (!readOnly) void markTaskSeen(token, task.id).catch(() => undefined);
  }

  async function claim(taskId: string) {
    if (readOnly) return setToast({ text: "Preview only. Nothing was sent." });
    setBusy(true);
    setError(null);
    try {
      const result = await claimOpenTask(token, taskId, new Date().toISOString());
      if (!result.ok) setError(result.error);
      else {
        setToast({ text: "You're on it · sent to the planner" });
        router.refresh();
      }
    } catch {
      setError("No signal. Try again when you're back online.");
    } finally {
      setBusy(false);
    }
  }

  async function togglePush() {
    if (!vapidKey || readOnly) return;
    try {
      const reg = await navigator.serviceWorker.register("/day-sw.js", { scope: "/d/" });
      const existing = await reg.pushManager.getSubscription();
      if (pushOn && existing) {
        await removePushSubscription(token, existing.endpoint);
        await existing.unsubscribe();
        setPushOn(false);
        return;
      }
      const permission = await Notification.requestPermission();
      if (permission !== "granted") return setError("Notifications are blocked for this page. Allow them in your phone's settings.");
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToBytes(vapidKey) });
      const json = sub.toJSON();
      const result = await savePushSubscription(token, {
        endpoint: json.endpoint!,
        p256dh: json.keys?.p256dh ?? "",
        auth: json.keys?.auth ?? "",
      });
      if (!result.ok) return setError(result.error);
      setPushOn(true);
    } catch {
      setError("Reminders aren't available on this phone. On an iPhone, add this page to your home screen first.");
    }
  }

  if (!welcomed && !readOnly) {
    return (
      <div className="dl-wrap dl-welcome">
        <div className="dl-mono" aria-hidden>{initialsOf(wedding.name)}</div>
        <h1 className="dl-large">Hi {helperName}.</h1>
        <p style={{ marginTop: 8 }}>
          You&rsquo;re helping at {wedding.name}
          {wedding.date ? ` on ${fmtDay(`${wedding.date}T12:00:00Z`, "UTC")}` : ""}. You have{" "}
          {tasks.length === 1 ? "1 job" : `${tasks.length} jobs`}.
        </p>
        <div className="dl-points">
          <div><Icon name="play" size={28} /><span><span className="dl-headline">Tap as you go</span><span className="dl-meta" style={{ display: "block" }}>Start when you begin, Done when you finish. The planner sees it straight away.</span></span></div>
          <div><Icon name="help" size={28} /><span><span className="dl-headline">Stuck? Ask</span><span className="dl-meta" style={{ display: "block" }}>One tap tells the planner you need a hand.</span></span></div>
          <div><Icon name="share" size={28} /><span><span className="dl-headline">Keep it handy</span><span className="dl-meta" style={{ display: "block" }}>Add this page to your home screen so it opens like an app. On an iPhone, tap Share, then Add to Home Screen.</span></span></div>
        </div>
        <button
          className="dl-btn"
          style={{ marginTop: "auto" }}
          onClick={() => {
            try {
              localStorage.setItem(`dl-welcomed-${token.slice(0, 12)}`, "1");
            } catch {
              /* shown again next time */
            }
            setWelcomed(true);
          }}
        >
          See my jobs
        </button>
      </div>
    );
  }

  const tickStepOp = (stepId: string, ticked: boolean) =>
    void tap("tickStep", [stepId, ticked, new Date().toISOString()], ticked ? "Step done" : "Step undone", ticked ? "Step done" : "Step undone");

  const strip =
    queue.length > 0 || !online ? (
      <div className="dl-strip" role="status">{queue.length > 0 ? waitingLabel(queue.length) : "Offline"}</div>
    ) : allSent ? (
      <div className="dl-strip ok" role="status"><Icon name="check" size={14} />All sent</div>
    ) : null;

  const moduleTab = tab !== "my_day" ? tabs.find((t) => t.key === tab) : null;
  const moduleOf = moduleTab ? modules.find((m) => m.tabs.some((t) => t.key === moduleTab.key)) : null;
  const Screen = moduleOf ? MODULE_SCREENS[moduleOf.key] : undefined;

  const tabBarEl =
    tabs.length > 0 ? (
      <nav className="dl-tabs" aria-label="Sections">
        <div>
          {tabs.map((t) => (
            <button
              key={t.key}
              className={t.key === tab ? "on" : undefined}
              aria-current={t.key === tab ? "page" : undefined}
              onClick={() => {
                setTab(t.key);
                setOpenId(null);
                listScroll.current = 0;
                window.scrollTo(0, 0);
              }}
            >
              <Icon name={TAB_ICON[t.key] ?? "list"} />
              {t.label}
            </button>
          ))}
        </div>
      </nav>
    ) : null;

  if (Screen && moduleTab) {
    return (
      <>
        <NavBar key={moduleTab.key} title={moduleTab.label} strip={strip} />
        <div className="dl-wrap">
          <Screen token={token} tab={moduleTab.key} config={{}} />
          {error ? <p className="dl-error" role="alert">{error}</p> : null}
        </div>
        {renderOverlays()}
        {tabBarEl}
      </>
    );
  }

  const taskCard = (task: DayTask, heading?: string, full?: boolean) => (
    <TaskCard
      task={task}
      now={now}
      timeZone={wedding.timeZone}
      busy={busy}
      heading={heading}
      modules={modules}
      onAct={act}
      onSheet={setSheet}
      onOpen={full ? undefined : () => open(task)}
      onTick={tickStepOp}
      onPhoto={(i) => setViewer({ files: task.files, index: i })}
      onOpenModule={(key) => {
        const m = modules.find((x) => x.key === key);
        if (m?.tabs[0]) setTab(m.tabs[0].key);
      }}
    />
  );
  const errorEl = error && !sheet ? <p className="dl-error" role="alert">{error}</p> : null;

  if (openTask) {
    return (
      <>
        <NavBar
          key={openTask.id}
          title={openTask.title}
          strip={strip}
          back={<button className="dl-back" onClick={() => setOpenId(null)}><Icon name="back" />My day</button>}
        />
        <div className={busy ? "dl-wrap dl-push dl-busy" : "dl-wrap dl-push"}>
          {taskCard(openTask, undefined, true)}
          {errorEl}
        </div>
        {renderOverlays()}
        {tabBarEl}
      </>
    );
  }

  const pinned = data.announcements.filter((a) => a.important && !a.acknowledged);
  const rest = data.announcements.filter((a) => !(a.important && !a.acknowledged)).slice(0, 3);
  const mine = tasks.filter((t) => t.state !== "handed_back");
  const doneCount = mine.filter((t) => t.state === "done").length;
  const nowIso = now.toISOString();
  const heading = !nowTask
    ? ""
    : now.getTime() < Date.parse(nowTask.startsAt)
      ? nowTask.state === "started" ? "Now" : "Next"
      : now.getTime() < Date.parse(nowTask.endsAt) || nowTask.state === "started" ? "Now" : "Still to do";
  const shownDay = nowTask?.startsAt ?? tasks.at(-1)?.startsAt;

  return (
    <>
      <NavBar key="my_day" title="My day" strip={strip} />
      <div className={busy ? "dl-wrap dl-busy" : "dl-wrap"}>
        <header className="dl-head">
          <div>
            <p className="dl-over">{phase === "day" ? fmtDay(nowIso, wedding.timeZone) : shownDay ? fmtDay(shownDay, wedding.timeZone) : "Your jobs"}</p>
            <h1 className="dl-large">My day</h1>
            <p className="dl-sub">{wedding.name}{phase === "day" ? ` · ${fmtTime(nowIso, wedding.timeZone)}` : ""}</p>
          </div>
          {mine.length > 0 && phase !== "before" ? <ProgressRing done={doneCount} total={mine.length} /> : null}
        </header>

        {phase === "before" && tasks[0] ? (
          <div className="dl-notice">
            <Badge name="clock" />
            <div className="dl-grow">
              <div className="dl-headline">{tasks.length === 1 ? "Your job is ready" : `Your ${tasks.length} jobs are ready`}</div>
              <div className="dl-meta">You can start on {fmtDay(tasks[0].startsAt, wedding.timeZone)}. Can&rsquo;t make one? Tell us now under More.</div>
            </div>
          </div>
        ) : null}
        {phase === "after" ? (
          <div className="dl-notice">
            <Badge name="heart" />
            <div className="dl-grow">
              <div className="dl-headline">Thanks for helping</div>
              <div className="dl-meta">This link stops working a week after the wedding.</div>
            </div>
          </div>
        ) : null}

        {tasks
          .filter((t) => phase === "day" && t.id !== nowTask?.id && cueState(t, now).kind !== "none")
          .map((t) => {
            const cue = cueState(t, now);
            return (
              <button key={t.id} className={`dl-cue ${cue.kind}`} onClick={() => open(t)}>
                <span className="dl-grow"><strong>{cue.kind === "go" ? "Go now" : "Standby"}</strong>{t.title}</span>
                {cue.kind === "standby" ? <span className="n">{countdown(cue.secondsToStart)}</span> : null}
              </button>
            );
          })}

        {pinned.map((a) => (
          <div key={a.id} className="dl-notice orange">
            <Badge name="megaphone" tone="orange" />
            <div className="dl-grow">
              <div className="dl-headline">{a.text}</div>
              <div className="dl-meta">{fmtTime(a.sentAt, wedding.timeZone)}</div>
              <button
                className="dl-btn pill"
                style={{ marginTop: 10 }}
                disabled={busy}
                onClick={() => void tap("acknowledgeAnnouncement", [a.id, new Date().toISOString()], "OK", "Got it")}
              >
                OK, got it
              </button>
            </div>
          </div>
        ))}

        {openHelp ? (
          <div className="dl-notice red" role="status">
            <Badge name="help" tone="red" />
            <div className="dl-grow">
              <div className="dl-headline">Help requested</div>
              <div className="dl-meta">{openHelp.reason} · asked {fmtTime(openHelp.tappedAt, wedding.timeZone)} · waiting for a reply</div>
            </div>
          </div>
        ) : answeredHelp ? (
          <div className="dl-notice" role="status">
            <Badge name="message" tone="green" />
            <div className="dl-grow">
              <div className="dl-headline">{answeredHelp.answer}</div>
              <div className="dl-meta">About: {answeredHelp.reason}</div>
            </div>
          </div>
        ) : null}

        {phase === "day" && !data.arrivedAt ? (
          <div className="dl-notice mid">
            <Badge name="pin" />
            <div className="dl-grow">
              <div className="dl-headline">At the venue?</div>
              <div className="dl-meta">Tap when you arrive.</div>
            </div>
            <button className="dl-btn pill" disabled={busy} onClick={() => void tap("markArrived", [new Date().toISOString()], "I'm here", "Arrived")}>
              I&rsquo;m here
            </button>
          </div>
        ) : null}

        {unconfirmed.length > 0 ? (
          <div className="dl-notice mid">
            <Badge name="bell" />
            <div className="dl-grow">
              <div className="dl-headline">
                {unconfirmed.length} {unconfirmed.some((t) => t.seenAt) ? "new or changed" : "new"} {unconfirmed.length === 1 ? "job" : "jobs"}
              </div>
              <div className="dl-meta">Let the planner know you&rsquo;ve seen {unconfirmed.length === 1 ? "it" : "them"}.</div>
            </div>
            <button className="dl-btn pill soft" disabled={busy} onClick={() => void tap("confirmTasks", [unconfirmed.map((t) => t.id)], "Got it", "Got it")}>
              Got it
            </button>
          </div>
        ) : null}

        {nowTask ? (
          taskCard(nowTask, heading)
        ) : tasks.length > 0 ? (
          <div className="dl-card dl-empty dl-appear">
            <Badge name="check" tone="green" />
            <div className="dl-title3">That&rsquo;s everything</div>
            <div className="dl-meta">You have nothing left to do. Thank you.</div>
          </div>
        ) : (
          <div className="dl-card dl-empty">
            <Badge name="sun" />
            <div className="dl-title3">No jobs yet</div>
            <div className="dl-meta">They&rsquo;ll show up here when the couple adds them.</div>
          </div>
        )}
        {errorEl}

        {arranged.next.length > 0 ? (
          <>
            <h2 className="dl-foot">Next up</h2>
            <div className="dl-group timed">
              {arranged.next.map((t) => {
                const task = byId.get(t.id)!;
                const day = otherDay(task.startsAt, nowTask?.startsAt ?? nowIso, wedding.timeZone);
                return (
                  <button key={t.id} className="dl-row" onClick={() => open(task)}>
                    <span className="dl-when">{fmtTime(task.startsAt, wedding.timeZone)}<small>{day ?? `to ${fmtTime(task.endsAt, wedding.timeZone).replace(/ [ap]m$/i, "")}`}</small></span>
                    <span className="dl-grow">
                      <span className="dl-headline">{task.title}</span>
                      {task.location ? <span className="dl-meta" style={{ display: "block" }}>{task.location}</span> : null}
                      {isChanged(toTask(task)) ? <span className="dl-capsule changed" style={{ marginTop: 4 }}>Changed</span> : null}
                    </span>
                    <Icon name="chevron" size={18} className="dl-chev" />
                  </button>
                );
              })}
            </div>
          </>
        ) : null}

        {data.openTasks.length > 0 ? (
          <>
            <h2 className="dl-foot">Can you help?</h2>
            <div className="dl-group">
              {data.openTasks.map((t) => (
                <div key={t.id} className="dl-row">
                  <span className="dl-grow">
                    <span className="dl-headline">{t.title}</span>
                    <span className="dl-meta" style={{ display: "block" }}>{fmtRange(t, wedding.timeZone)}</span>
                    <span className="dl-meta" style={{ display: "block" }}>{t.groupName} · {t.places} {t.places === 1 ? "place" : "places"} left</span>
                  </span>
                  <button className="dl-btn pill soft" disabled={busy} onClick={() => void claim(t.id)}>I&rsquo;ll do it</button>
                </div>
              ))}
            </div>
          </>
        ) : null}

        {arranged.earlier.length > 0 ? (
          <details className="dl-details">
            <summary className="dl-foot">Earlier<Icon name="chevron" size={20} /></summary>
            <div className="dl-group" style={{ ["--dl-inset" as string]: "52px" }}>
              {arranged.earlier.map((t) => {
                const task = byId.get(t.id)!;
                return (
                  <button key={t.id} className="dl-row" onClick={() => open(task)}>
                    <Tick on={task.state === "done"} />
                    <span className="dl-grow">
                      <span className={task.state === "handed_back" ? "dl-headline dl-struck line" : "dl-headline"}>{task.title}</span>
                      <span className="dl-meta" style={{ display: "block" }}>
                        {task.state === "done" ? `Done${task.doneAt ? ` ${fmtTime(task.doneAt, wedding.timeZone)}` : ""}` : "You handed this back"}
                      </span>
                    </span>
                    <Icon name="chevron" size={18} className="dl-chev" />
                  </button>
                );
              })}
            </div>
          </details>
        ) : null}

        {rest.length > 0 ? (
          <>
            <h2 className="dl-foot">Messages</h2>
            <div className="dl-group badged">
              {rest.map((a) => (
                <div key={a.id} className="dl-row">
                  <Badge name="megaphone" tone="grey" />
                  <span className="dl-grow">{a.text}<span className="dl-meta" style={{ display: "block" }}>{fmtTime(a.sentAt, wedding.timeZone)}</span></span>
                </div>
              ))}
            </div>
          </>
        ) : null}

        <h2 className="dl-foot">Who to ask</h2>
        <div className="dl-group badged">
          {data.contacts.map((c) => (
            <div key={c.id} className="dl-row">
              <span aria-hidden className="dl-avatar">{personInitials(c.label)}</span>
              <span className="dl-grow">{c.label}</span>
              <a className="dl-btn pill tight soft" href={`sms:${c.phone}`} aria-label={`Text ${c.label}`}><Icon name="message" size={18} />Text</a>
              <a className="dl-btn pill tight soft" href={`tel:${c.phone}`} aria-label={`Call ${c.label}`}><Icon name="phone" size={18} />Call</a>
            </div>
          ))}
          <button className="dl-row" onClick={() => setSheet({ kind: "help", task: null })}>
            <Badge name="help" tone="red" />
            <span className="dl-grow">Ask the planner for help</span>
            <Icon name="chevron" size={18} className="dl-chev" />
          </button>
        </div>

        {data.info.some((s) => s.body.trim()) ? (
          <>
            <h2 className="dl-foot">Good to know</h2>
            <div className="dl-group">
              {data.info
                .filter((s) => s.body.trim())
                .map((s) => (
                  <div key={s.id} className="dl-row">
                    <div className="dl-grow">
                      <div className="dl-headline">{s.heading}</div>
                      <div className="dl-meta" style={{ whiteSpace: "pre-wrap", marginTop: 2 }}>{s.body}</div>
                    </div>
                  </div>
                ))}
            </div>
          </>
        ) : null}

        {vapidKey && !readOnly ? (
          <div className="dl-group" style={{ marginTop: 32 }}>
            <label className="dl-row" style={{ cursor: "pointer" }}>
              <Badge name="bell" />
              <span className="dl-grow">
                Remind me
                <span className="dl-meta" style={{ display: "block" }}>10 minutes before each job. On an iPhone, add this page to your home screen first.</span>
              </span>
              <span className="dl-switch"><input type="checkbox" role="switch" checked={pushOn} onChange={() => void togglePush()} /><span /></span>
            </label>
          </div>
        ) : null}
      </div>
      {renderOverlays()}
      {tabBarEl}
    </>
  );

  function renderOverlays() {
    return (
      <>
        {sheet ? (
          <SheetView
            key={sheet.kind}
            sheet={sheet}
            closing={closing}
            busy={busy}
            groupMates={data.groupMates}
            onClose={() => setSheet(null)}
            onLate={(task, minutes) => void tap("reportLate", [task.id, minutes, new Date().toISOString()], `Running late +${minutes}`, `Running late +${minutes}`).then((ok) => ok && setSheet(null))}
            onHelp={(task, reason, text, photo) =>
              void tap("requestHelp", [task?.id ?? null, reason, text, new Date().toISOString(), photo], "Help", "Help requested", undefined, [30, 60, 30]).then((ok) => ok && setSheet(null))
            }
            onHandBack={(task, reason, suggestion) =>
              void tap("handBack", [task.id, reason, new Date().toISOString(), suggestion || undefined], `Hand back ${task.title}`, "Handed back", () => act(task, "undo", "Undone")).then((ok) => ok && setSheet(null))
            }
            onNote={(task, text, photo) =>
              void tap("addDayNote", [task?.id ?? null, text, new Date().toISOString(), photo], "Note", "Note sent").then((ok) => ok && setSheet(null))
            }
            onDone={(task, photo) => {
              act(task, "done", "Done", photo);
              setSheet(null);
            }}
            onMore={setSheet}
            error={error}
          />
        ) : null}
        {viewer ? <PhotoViewer files={viewer.files} index={viewer.index} onClose={() => setViewer(null)} /> : null}
        {toast ? (
          <div key={toast.text} className="dl-toast" role="status">
            {readOnly ? null : <Icon name="check" size={20} />}
            <span>{toast.text}</span>
            {toast.undo ? (
              <button onClick={() => { toast.undo?.(); setToast(null); }}>Undo</button>
            ) : null}
          </div>
        ) : null}
      </>
    );
  }
}

function urlBase64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=").replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** Jobs done out of all of theirs, filling as they go (§5.5). */
function ProgressRing({ done, total }: { done: number; total: number }) {
  const length = 2 * Math.PI * 23;
  return (
    <div className={done === total ? "dl-ring full" : "dl-ring"} role="img" aria-label={`${done} of ${total} jobs done`}>
      <svg viewBox="0 0 52 52" aria-hidden>
        <circle cx="26" cy="26" r="23" />
        {done > 0 ? <circle cx="26" cy="26" r="23" strokeDasharray={length} strokeDashoffset={length * (1 - done / total)} /> : null}
      </svg>
      {done}/{total}
    </div>
  );
}
