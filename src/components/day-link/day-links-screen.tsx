"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import {
  answerHelp,
  deleteDayContact,
  deleteInfoSection,
  getDayLinkUrl,
  makeDayLink,
  revokeDayLink,
  saveDayContact,
  saveInfoSection,
  setAssigneeContact,
  setDayLinkExpiry,
} from "@/server/actions/day-links";
import {
  callCue,
  deleteAnnouncement,
  deleteGroup,
  moveInfoSection,
  resetCue,
  saveGroup,
  sendAnnouncement,
  setLinkModules,
} from "@/server/actions/day-planning";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { RowMenu, type RowMenuItem } from "@/components/ui/row-menu";
import { useToast } from "@/components/ui/toast";
import { offeredModules } from "@/lib/day-links/modules";
import type { DayLinksOverview, DayLinkPerson } from "@/server/queries/day-links";
import { personInitials } from "./format";

const INFO_STARTERS = ["Venue and parking", "Wet-weather plan", "First aid and toilets", "Wifi"];
const WEEK_MS = 7 * 86_400_000;
const ROW = "flex items-center gap-3 px-4 py-3";
const HEADER_ACTION = "-mr-3 inline-flex min-h-11 items-center rounded-lg px-3 font-medium text-app-primary hover:underline active:opacity-50";
const OPEN_ROW = `${ROW} min-h-14 w-full text-left transition-colors hover:bg-app-fill/40 active:bg-app-fill`;

type Result = { ok: boolean; error?: string };
type Run = (work: () => Promise<Result>, done?: string, then?: () => void) => void;
type Group = DayLinksOverview["groups"][number];
type Editing =
  | { kind: "person"; person: DayLinkPerson }
  | { kind: "contact"; contact: DayLinksOverview["contacts"][number] | null }
  | { kind: "info"; section: DayLinksOverview["info"][number] | null }
  | { kind: "group"; group: Group | null };

export function DayLinksScreen({ overview, timeZone }: { overview: DayLinksOverview; timeZone: string }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);

  const run: Run = (work, done, then) => {
    setError(null);
    startTransition(async () => {
      const result = await work();
      if (!result.ok) return setError(result.error ?? "That didn’t save");
      if (done) toast(done);
      then?.();
      router.refresh();
    });
  };
  const edit = (next: Editing) => {
    setError(null);
    setEditing(next);
  };
  const close = () => {
    setError(null);
    setEditing(null);
  };

  const when = (iso: string | null) =>
    iso ? new Intl.DateTimeFormat("en-NZ", { timeZone, day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso)) : null;

  const unlinked = overview.people.filter((p) => !p.link);
  const waiting = overview.help.filter((h) => !h.answeredAt);
  const answered = overview.help.filter((h) => h.answeredAt);
  const alert = error ? <p role="alert" className="text-sm text-red-700">{error}</p> : null;

  return (
    <div>
      <div className="space-y-5">
        {editing ? null : alert}

        {waiting.length + overview.needsSomeone.length > 0 ? (
          <Card>
            <CardHeader title="Needs you" count={waiting.length + overview.needsSomeone.length} dotClassName="bg-status-orange" />
            <div className="divide-y divide-app-line">
              {waiting.map((h) => (
                <HelpRow key={h.id} help={h} disabled={pending} when={when(h.tappedAt)} onAnswer={(text, then) => run(() => answerHelp(h.id, text), "Answer sent", then)} />
              ))}
              {overview.needsSomeone.map((n, i) => (
                <div key={`${n.itemId}:${i}`} className={ROW}>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{n.itemTitle} needs someone</p>
                    <p className="text-app-muted">
                      {n.who} handed it back{n.reason ? `: ${n.reason}` : ""}
                      {n.suggested ? `. Suggests ${n.suggested}` : ""}
                    </p>
                  </div>
                  <Link href="/run-sheet" className="btn shrink-0">Reassign</Link>
                </div>
              ))}
            </div>
          </Card>
        ) : null}

        {overview.cues.length > 0 ? (
          <Card>
            <CardHeader title="Cues" count={overview.cues.length} dotClassName="bg-status-green" />
            <div className="divide-y divide-app-line">
              {overview.cues.map((c) => (
                <div key={c.id} className={ROW}>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{c.title}</p>
                    <p className="text-app-muted">{c.calledAt ? `Go sent ${when(c.calledAt)}` : when(c.startsAt)}</p>
                  </div>
                  {c.calledAt ? (
                    <Button disabled={pending} onClick={() => run(() => resetCue(c.id))}>Reset</Button>
                  ) : (
                    <Button variant="primary" disabled={pending} aria-label={`Go: ${c.title}`} onClick={() => run(() => callCue(c.id), `Go sent for ${c.title}`)}>Go</Button>
                  )}
                </div>
              ))}
            </div>
          </Card>
        ) : null}

        <Card>
          <CardHeader
            title="People with jobs"
            count={overview.people.length}
            dotClassName="bg-status-blue"
            actions={overview.people.length > 0 ? <Link href="/run-sheet/links/print" className={HEADER_ACTION} prefetch={false}>Print sheet</Link> : null}
          />
          {overview.people.length === 0 ? (
            <EmptyState title="Nobody has a job yet" detail="Add a vendor, guest or helper to a run sheet item and they’ll appear here." action={<Link href="/run-sheet" className="btn btn-primary">Go to the run sheet</Link>} />
          ) : (
            <div className="divide-y divide-app-line">
              {unlinked.length > 1 ? (
                <div className={`${ROW} bg-app-panel`}>
                  <p className="min-w-0 flex-1 text-app-muted">{unlinked.length} people don&rsquo;t have a link yet.</p>
                  <Button
                    variant="primary"
                    disabled={pending}
                    onClick={() =>
                      run(async () => {
                        for (const p of unlinked) {
                          const r = await makeDayLink({ type: p.type, id: p.id });
                          if (!r.ok) return r;
                        }
                        return { ok: true };
                      }, `Made ${unlinked.length} links`)
                    }
                  >
                    Make {unlinked.length} links
                  </Button>
                </div>
              ) : null}
              {overview.people.map((p) => (
                <PersonRow key={`${p.type}:${p.id}`} person={p} disabled={pending} run={run} when={when} onError={setError} onEdit={() => edit({ kind: "person", person: p })} />
              ))}
            </div>
          )}
        </Card>

        <Card>
          <CardHeader title="Announcements" count={overview.announcements.length} dotClassName="bg-status-sky" />
          <AnnouncementForm groups={overview.groups} people={overview.people.filter((p) => p.link)} disabled={pending} onSend={(input, then) => run(() => sendAnnouncement(input), "Sent", then)} />
          <div className="divide-y divide-app-line border-t border-app-line empty:hidden">
            {overview.announcements.map((a) => (
              <div key={a.id} className={ROW}>
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{a.text}</p>
                  <p className="text-app-muted">
                    {a.important ? "Important · " : ""}To {a.to} &middot; {when(a.sentAt)} &middot; seen by {a.seen} of {a.reached}
                    {a.important ? ` · OK from ${a.acknowledged}` : ""}
                  </p>
                </div>
                <RowMenu
                  label={`Options for “${a.text}”`}
                  items={[{ label: "Delete", disabled: pending, onSelect: () => { if (window.confirm("Delete this announcement? It disappears from everyone’s page.")) run(() => deleteAnnouncement(a.id), "Deleted"); } }]}
                />
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <CardHeader title="Day contacts" count={overview.contacts.length} actions={<AddButton label="Add a day contact" onClick={() => edit({ kind: "contact", contact: null })} />} />
          <div className="divide-y divide-app-line">
            {overview.contacts.map((c) => (
              <button key={c.id} type="button" className={OPEN_ROW} onClick={() => edit({ kind: "contact", contact: c })}>
                <span className="min-w-0 flex-1 truncate font-medium">{c.label}</span>
                <span className="text-app-muted">{c.phone}</span>
                <Chevron />
              </button>
            ))}
            <p className="px-4 py-3 text-app-muted">Shown on every link, and offered as &ldquo;who to ask&rdquo; on a job.</p>
          </div>
        </Card>

        <Card>
          <CardHeader title="Good to know" count={overview.info.length} actions={<AddButton label="Add a section" onClick={() => edit({ kind: "info", section: null })} />} />
          {overview.info.length === 0 ? (
            <EmptyState
              title="Answer the questions everyone rings about"
              detail="Parking, wet weather, first aid, wifi. Empty sections aren’t shown."
              action={
                <Button
                  disabled={pending}
                  onClick={() =>
                    run(async () => {
                      for (const heading of INFO_STARTERS) {
                        const r = await saveInfoSection(null, { heading, body: "" });
                        if (!r.ok) return r;
                      }
                      return { ok: true };
                    })
                  }
                >
                  Start with the usual sections
                </Button>
              }
            />
          ) : (
            <div className="divide-y divide-app-line">
              {overview.info.map((s, i) => (
                <div key={s.id} className="flex items-center pr-2">
                  <button type="button" className={`${OPEN_ROW} min-w-0 flex-1`} onClick={() => edit({ kind: "info", section: s })}>
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{s.heading}</span>
                      <span className="block truncate text-app-muted">{s.body.trim() || "Empty, so not shown"}</span>
                    </span>
                  </button>
                  <RowMenu
                    label={`Options for ${s.heading}`}
                    items={[
                      { label: "Edit", onSelect: () => edit({ kind: "info", section: s }) },
                      { label: "Move up", disabled: pending || i === 0, onSelect: () => run(() => moveInfoSection(s.id, "up")) },
                      { label: "Move down", disabled: pending || i === overview.info.length - 1, onSelect: () => run(() => moveInfoSection(s.id, "down")) },
                    ]}
                  />
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <CardHeader title="Groups" count={overview.groups.length} actions={<AddButton label="Add a group" onClick={() => edit({ kind: "group", group: null })} />} />
          <div className="divide-y divide-app-line">
            {overview.groups.map((g) => (
              <button key={g.id} type="button" className={OPEN_ROW} onClick={() => edit({ kind: "group", group: g })}>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{g.name}</span>
                  <span className="block truncate text-app-muted">{g.members.map((m) => m.name).join(", ") || "Nobody yet"}</span>
                </span>
                <Chevron />
              </button>
            ))}
            <p className="px-4 py-3 text-app-muted">
              A saved set of helpers, like Ushers. Pick a group on a job to add each member, or open a job to a group so they can claim it.
              Changing a group later doesn&rsquo;t change jobs already assigned.
            </p>
          </div>
        </Card>

        {answered.length > 0 ? (
          <Card>
            <CardHeader title="Answered questions" count={answered.length} />
            <div className="divide-y divide-app-line">
              {answered.map((h) => (
                <div key={h.id} className="px-4 py-3">
                  <HelpText help={h} when={when(h.tappedAt)} />
                  <p className="mt-1">You said: {h.answer}</p>
                </div>
              ))}
            </div>
          </Card>
        ) : null}
      </div>

      {editing?.kind === "person" ? <PersonDialog person={editing.person} alert={alert} disabled={pending} run={run} onClose={close} /> : null}
      {editing?.kind === "contact" ? <ContactDialog contact={editing.contact} alert={alert} disabled={pending} run={run} onClose={close} /> : null}
      {editing?.kind === "info" ? <InfoDialog section={editing.section} alert={alert} disabled={pending} run={run} onClose={close} /> : null}
      {editing?.kind === "group" ? <GroupDialog group={editing.group} candidates={overview.candidates} alert={alert} disabled={pending} run={run} onClose={close} /> : null}
    </div>
  );
}

function Chevron() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 shrink-0 text-app-faint">
      <path d="m9 6 6 6-6 6" />
    </svg>
  );
}

function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return <button type="button" className={HEADER_ACTION} aria-label={label} onClick={onClick}>Add</button>;
}

function PersonRow({
  person: p,
  disabled,
  run,
  when,
  onError,
  onEdit,
}: {
  person: DayLinkPerson;
  disabled: boolean;
  run: Run;
  when: (iso: string | null) => string | null;
  onError: (message: string) => void;
  onEdit: () => void;
}) {
  const router = useRouter();
  const toast = useToast();
  const link = p.link;
  const modules = link ? offeredModules(p.type === "vendor" ? { type: "vendor", categoryName: null } : { type: p.type }) : [];

  async function copy() {
    if (!link) return;
    // Safari only allows a copy that starts inside the tap, so the address is
    // handed to the clipboard as a promise rather than fetched first.
    const address = getDayLinkUrl(link.id);
    const text = address.then((r) => {
      if (!r.ok) throw new Error(r.error);
      return new Blob([r.data.url], { type: "text/plain" });
    });
    text.catch(() => undefined);
    try {
      await navigator.clipboard.write([new ClipboardItem({ "text/plain": text })]);
      toast(`Copied ${p.name}’s link`);
    } catch {
      const result = await address.catch(() => null);
      if (!result) return onError("Couldn’t get the link. Check your connection and try again.");
      if (!result.ok) return onError(result.error);
      window.prompt("Copy this link", result.data.url);
    }
  }

  const menu: RowMenuItem[] = [
    ...(link ? [{ label: "See what they see", onSelect: () => router.push(`/run-sheet/links/preview/${link.id}`) }] : []),
    { label: p.phone || p.email ? "Edit phone and email" : "Add phone or email", onSelect: onEdit },
    ...(link
      ? [
          ...modules.map((m) => {
            const on = link.modules.includes(m.key);
            const name = m.label.toLowerCase();
            return {
              label: on ? `Hide the ${name}` : `Show the ${name}`,
              disabled,
              onSelect: () =>
                run(() => setLinkModules(link.id, on ? link.modules.filter((k) => k !== m.key) : [...link.modules, m.key]), on ? `${p.name} no longer sees the ${name}` : `${p.name} can see the ${name}`),
            };
          }),
          {
            label: "Extend by a week",
            disabled,
            onSelect: () => {
              const until = new Date(Date.parse(link.expiresAt) + WEEK_MS).toISOString();
              run(() => setDayLinkExpiry(link.id, until), `${p.name}’s link now works until ${when(until)}`);
            },
          },
          {
            label: "Replace the link",
            disabled,
            onSelect: () => {
              if (window.confirm(`Make a new link for ${p.name}? The one they have stops working.`))
                run(() => makeDayLink({ type: p.type, id: p.id }), `New link for ${p.name}. The old one no longer works.`);
            },
          },
          {
            label: "Turn off the link",
            disabled,
            onSelect: () => {
              if (window.confirm(`Turn off ${p.name}’s link?`)) run(() => revokeDayLink(link.id), "Turned off");
            },
          },
        ]
      : []),
  ];

  const status = !link
    ? { text: "No link", dot: "bg-status-grey" }
    : link.arrivedAt
      ? { text: "Here", dot: "bg-status-green" }
      : link.opened
        ? { text: `Opened ${when(link.lastSeenAt)}`, dot: "bg-status-blue" }
        : { text: "Not opened yet", dot: "bg-status-orange" };

  return (
    <div id={`link-${p.type}:${p.id}`} className={`${ROW} scroll-mt-20 flex-wrap pr-2 target:bg-app-fill/50`}>
      <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-app-fill text-[13px] font-semibold text-app-ink/70">
        {personInitials(p.name)}
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-medium [overflow-wrap:anywhere]">{p.name}</p>
        <p className="text-app-muted">
          {[
            p.type === "vendor" ? "Vendor" : p.type === "guest" ? "Guest" : "Helper",
            p.done > 0 ? `${p.done} of ${p.tasks} done` : p.tasks === 1 ? "1 job" : `${p.tasks} jobs`,
            p.handedBack > 0 ? `${p.handedBack} handed back` : null,
            ...modules.filter((m) => link!.modules.includes(m.key)).map((m) => m.label),
          ].filter(Boolean).join(" · ")}
        </p>
        <p className="flex items-center gap-1.5 text-app-muted">
          <span aria-hidden className={`h-1.5 w-1.5 shrink-0 rounded-full ${status.dot}`} />
          {status.text}
        </p>
      </div>
      <div className="max-md:order-last max-md:basis-full max-md:pl-[52px]">
        {link ? (
          <Button aria-label={`Copy ${p.name}’s link`} onClick={() => void copy()}>Copy link</Button>
        ) : (
          <Button disabled={disabled} aria-label={`Make a link for ${p.name}`} onClick={() => run(() => makeDayLink({ type: p.type, id: p.id }), `Made ${p.name}’s link`)}>Make link</Button>
        )}
      </div>
      <RowMenu label={`More for ${p.name}`} items={menu} />
    </div>
  );
}

function HelpText({ help, when }: { help: DayLinksOverview["help"][number]; when: string | null }) {
  return (
    <>
      <p className="font-medium">{help.who}: {help.reason}</p>
      <p className="text-app-muted">{[help.itemTitle, when].filter(Boolean).join(" · ")}</p>
      {help.text ? <p className="mt-1">&ldquo;{help.text}&rdquo;</p> : null}
    </>
  );
}

function HelpRow({ help, when, disabled, onAnswer }: { help: DayLinksOverview["help"][number]; when: string | null; disabled: boolean; onAnswer: (text: string, then: () => void) => void }) {
  const [text, setText] = useState("");
  return (
    <div className="px-4 py-3">
      <HelpText help={help} when={when} />
      <form
        className="mt-2 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim() && !disabled) onAnswer(text, () => setText(""));
        }}
      >
        <input className="field min-w-0 flex-1" aria-label={`Answer ${help.who}`} placeholder="Mere is on her way" value={text} onChange={(e) => setText(e.target.value)} maxLength={500} />
        <Button type="submit" variant="primary" disabled={disabled || !text.trim()}>Answer</Button>
      </form>
    </div>
  );
}

function AnnouncementForm({
  groups,
  people,
  disabled,
  onSend,
}: {
  groups: DayLinksOverview["groups"];
  people: DayLinkPerson[];
  disabled: boolean;
  onSend: (input: { audience: "everyone" | "group" | "link"; groupId?: string; linkId?: string; text: string; important: boolean }, then: () => void) => void;
}) {
  const [to, setTo] = useState("everyone");
  const [text, setText] = useState("");
  const [important, setImportant] = useState(false);
  return (
    <form
      className="space-y-3 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (disabled || !text.trim()) return;
        const [kind, id] = to.split(":");
        onSend(
          {
            audience: kind === "group" ? "group" : kind === "link" ? "link" : "everyone",
            groupId: kind === "group" ? id : undefined,
            linkId: kind === "link" ? id : undefined,
            text,
            important,
          },
          () => {
            setText("");
            setImportant(false);
          },
        );
      }}
    >
      <div className="flex flex-col gap-2 md:flex-row">
        <select className="field md:w-44" aria-label="To" value={to} onChange={(e) => setTo(e.target.value)}>
          <option value="everyone">Everyone</option>
          {groups.map((g) => (
            <option key={g.id} value={`group:${g.id}`}>{g.name}</option>
          ))}
          {people.map((p) => (
            <option key={p.link!.id} value={`link:${p.link!.id}`}>{p.name}</option>
          ))}
        </select>
        <input className="field min-w-0 md:flex-1" aria-label="Message" placeholder="Ceremony running 10 minutes late" value={text} onChange={(e) => setText(e.target.value)} maxLength={500} />
      </div>
      <div className="flex items-center justify-between gap-3">
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" className="h-4 w-4" checked={important} onChange={(e) => setImportant(e.target.checked)} />
          <span>Important: pinned until they tap OK</span>
        </label>
        <Button type="submit" variant="primary" disabled={disabled || !text.trim()}>Send</Button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// The small editors: a dialog on a desktop, a bottom sheet on a phone.
// ---------------------------------------------------------------------------

type EditorProps = { alert: ReactNode; disabled: boolean; run: Run; onClose: () => void };

function EditorDialog({
  title,
  subtitle,
  alert,
  saveLabel = "Save",
  canSave,
  onSave,
  onDelete,
  onClose,
  children,
}: {
  title: string;
  subtitle?: string;
  alert: ReactNode;
  saveLabel?: string;
  canSave: boolean;
  onSave: () => void;
  onDelete?: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Dialog
      open
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      width={460}
      footer={
        <>
          {onDelete ? <Button className="text-red-700" onClick={onDelete}>Delete</Button> : <Button onClick={onClose}>Cancel</Button>}
          <Button variant="primary" disabled={!canSave} onClick={onSave}>{saveLabel}</Button>
        </>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (canSave) onSave();
        }}
      >
        {alert}
        {children}
      </form>
    </Dialog>
  );
}

function Labelled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-[13px] font-medium text-app-muted">{label}</span>
      {children}
    </label>
  );
}

function PersonDialog({ person, alert, disabled, run, onClose }: EditorProps & { person: DayLinkPerson }) {
  const [phone, setPhone] = useState(person.phone ?? "");
  const [email, setEmail] = useState(person.email ?? "");
  return (
    <EditorDialog title={person.name} subtitle="How to reach them" alert={alert} canSave={!disabled} onClose={onClose}
      onSave={() => run(() => setAssigneeContact({ type: person.type, id: person.id }, { phone, email }), "Saved", onClose)}>
      <Labelled label="Phone"><input className="field" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></Labelled>
      <Labelled label="Email"><input className="field" type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Labelled>
      <button type="submit" hidden />
    </EditorDialog>
  );
}

function ContactDialog({ contact, alert, disabled, run, onClose }: EditorProps & { contact: DayLinksOverview["contacts"][number] | null }) {
  const [label, setLabel] = useState(contact?.label ?? "");
  const [phone, setPhone] = useState(contact?.phone ?? "");
  return (
    <EditorDialog title={contact ? "Edit contact" : "New day contact"} subtitle="Shown on every link" alert={alert} saveLabel={contact ? "Save" : "Add"} onClose={onClose}
      canSave={!disabled && !!label.trim() && phone.trim().length >= 3}
      onSave={() => run(() => saveDayContact(contact?.id ?? null, { label, phone }), contact ? "Saved" : "Contact added", onClose)}
      onDelete={contact ? () => { if (window.confirm(`Remove ${contact.label} from every link?`)) run(() => deleteDayContact(contact.id), "Removed", onClose); } : undefined}>
      <Labelled label="Name or role"><input className="field" placeholder="Planner, Venue coordinator" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={80} /></Labelled>
      <Labelled label="Phone"><input className="field" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={40} /></Labelled>
      <button type="submit" hidden />
    </EditorDialog>
  );
}

function InfoDialog({ section, alert, disabled, run, onClose }: EditorProps & { section: DayLinksOverview["info"][number] | null }) {
  const [heading, setHeading] = useState(section?.heading ?? "");
  const [body, setBody] = useState(section?.body ?? "");
  return (
    <EditorDialog title={section ? "Edit section" : "New section"} subtitle="Shown under Good to know on every link" alert={alert} saveLabel={section ? "Save" : "Add"} onClose={onClose}
      canSave={!disabled && !!heading.trim()}
      onSave={() => run(() => saveInfoSection(section?.id ?? null, { heading, body }), section ? "Saved" : "Section added", onClose)}
      onDelete={section ? () => { if (window.confirm(`Delete “${section.heading}”?`)) run(() => deleteInfoSection(section.id), "Deleted", onClose); } : undefined}>
      <Labelled label="Heading"><input className="field" value={heading} onChange={(e) => setHeading(e.target.value)} maxLength={80} /></Labelled>
      <Labelled label="Details"><textarea className="field" rows={5} value={body} onChange={(e) => setBody(e.target.value)} maxLength={2000} /></Labelled>
    </EditorDialog>
  );
}

function GroupDialog({ group, candidates, alert, disabled, run, onClose }: EditorProps & { group: Group | null; candidates: DayLinksOverview["candidates"] }) {
  const [name, setName] = useState(group?.name ?? "");
  const [members, setMembers] = useState(group?.members ?? []);
  const [search, setSearch] = useState("");
  const taken = new Set(members.map((m) => `${m.type}:${m.id}`));
  const find = search.trim().toLowerCase();
  const matches = find ? candidates.filter((c) => !taken.has(`${c.type}:${c.id}`) && c.name.toLowerCase().includes(find)).slice(0, 6) : [];
  return (
    <EditorDialog title={group ? "Edit group" : "New group"} alert={alert} saveLabel={group ? "Save" : "Add"} onClose={onClose}
      canSave={!disabled && !!name.trim()}
      onSave={() => run(() => saveGroup(group?.id ?? null, { name, members }), group ? "Saved" : "Group added", onClose)}
      onDelete={group ? () => { if (window.confirm(`Delete the group “${group.name}”?`)) run(() => deleteGroup(group.id), "Deleted", onClose); } : undefined}>
      <Labelled label="Name"><input className="field" placeholder="Ushers" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} /></Labelled>
      {members.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {members.map((m) => (
            <button key={`${m.type}:${m.id}`} type="button" aria-label={`Remove ${m.name}`} className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-app-fill px-3 text-[13px] font-medium" onClick={() => setMembers(members.filter((x) => !(x.type === m.type && x.id === m.id)))}>
              {m.name} <span aria-hidden className="text-app-muted">&times;</span>
            </button>
          ))}
        </div>
      ) : null}
      <Labelled label="Add someone"><input className="field" placeholder="Search by name" value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} /></Labelled>
      {matches.length > 0 ? (
        <div className="divide-y divide-app-line rounded-xl border border-app-line">
          {matches.map((c) => (
            <button key={`${c.type}:${c.id}`} type="button" className="flex min-h-11 w-full items-center justify-between gap-3 px-3 text-left" onClick={() => { setMembers([...members, c]); setSearch(""); }}>
              <span>{c.name}</span>
              <span className="text-app-muted">{c.type === "person" ? "Helper" : c.type === "guest" ? "Guest" : "Vendor"}</span>
            </button>
          ))}
        </div>
      ) : find ? <p className="text-app-muted">No one by that name.</p> : null}
    </EditorDialog>
  );
}
