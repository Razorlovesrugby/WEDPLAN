# Feature spec: Database CPU saturation on the live project

**Status: investigating. Nothing built. No migration. The cause is not yet known; §2 holds what is established and what is ruled out.**

**Depends on:** nothing. Touches code (§3, §4) only once §2 names a cause.

## 1. What was observed

Supabase's observability page for the live project (Free plan, Primary Database), last 3 hours:

| Measure | Value |
| --- | --- |
| Average CPU | 100%, flat |
| Average RAM | 61%, swap in use |
| Average disk | 17% |
| Peak connections | 17 (limit 60), 12 to 17 all day |
| Disk throughput | about 372 KB/s of 125 MB/s |

Supabase also emailed that CPU is above 80%, and the dashboard shows "Grace period is over. Your projects
will not be able to serve requests" (a billing or quota state, separate from CPU, see §5).

The planner is the only user and opens the app about once a day. A load that is flat at 100% for hours
is not explained by one person using the app once. Something is hitting the database continuously.

A 10-minute view of the same project adds:

| Measure | Value |
| --- | --- |
| CPU | 95.95%: user 79%, system 15%, iowait 0.03%, idle 0.06% |
| Memory committed | 1.52 GB, above the 1.4 GB commitment capacity and the 90% threshold |
| Network out / in | about 585 KB/s (peaks near 1.1 MB/s) out, 8.5 KB/s in |
| Data API traffic, 60 minutes | about 700 requests, about 12 a minute |

## 2. F0: what is established, what is ruled out

No session queries the database (CLAUDE.md), so the planner supplies the evidence.

**Ruled out**

- Open tabs and polling as the main cause: CPU stayed at 100% with every WEDPLAN tab closed.
- Disk: iowait is near zero and throughput is a fraction of the ceiling. The load is computation on cached data.
- Anonymous visitors as the source of the `weddings` reads: middleware sends signed-out visitors to `/login`, and `/start` and `/registry` check the session first.
- The in-database `pg_cron` day-links job: its route would make about 60 `day_links` reads an hour, and none appear in the Data API's top requests (it may simply not be scheduled).

**Established**

- Active statements at one instant were all Data API (`authenticator`) RPC calls named `p_eve...`, four at once, plus one `idle in transaction (aborted)`. Probably `budget_guest_counts` (arguments are listed alphabetically), not confirmed.
- About 280 of 300 hourly `weddings` reads fall through to `v_wedding_basics`, so they come from a signed-in account that is not a couple of a wedding (a planner-access login or an account with no wedding), about one every 12 seconds. This is cheap and is a side finding.
- `budget_guest_counts` runs `budget_head_count` three times, each running `budget_guest_population`, which calls `guest_excluded_from_counts()` and joins `v_guest_event_invites` per guest. Cost grows with guests times events. The budget page makes one call per event.
- **Network out is about 585 KB/s against 8.5 KB/s in.** Twelve small API requests a minute cannot send about 35 MB a minute, which is about 3 MB per request. Either a few requests return very large results, or a client outside the Data API (a direct or pooler connection) is reading data continuously. Sustained, this is about 2 GB an hour, which would also explain the "Grace period is over" quota state if it counts as billed egress (unverified).

**Evidence still needed from the planner**

1. Query Performance: the top 5 statements by total time, with calls and mean time.
2. Who is connected, by role and client (read only, SQL editor):
   `select usename, application_name, client_addr, state, count(*) from pg_stat_activity group by 1,2,3,4 order by 5 desc;`
3. Organization, Billing, Usage: which quota is over (egress is the likely one).
4. Whether a second login, another device, a database GUI, a backup run or any other tool is connected to this project.

Decision table, filled in as the evidence arrives:

| Evidence | Cause | Fix |
| --- | --- | --- |
| One or two statements dominate total time | An expensive query or missing index | F2 |
| A role or client other than `authenticator` holds busy connections | An outside client or tool | Stop it; nothing to build |
| A few large Data API responses | An over-wide read (`select=*`, a big view) | F2 |
| Nothing from the app, high calls from Auth, Realtime or internal roles | Supabase internals or another client | Upgrade compute (§5) |

## 3. F1: polling screens (demoted: not the main cause)

Several screens call `router.refresh()` on a timer while their tab is visible. Each refresh re-runs every
server query for that page. Closing the planner's tabs did not lower CPU, so this is a contributor at most (for example a
day link or a planner login open on someone else's device), not the cause:

| Screen | File | Interval |
| --- | --- | --- |
| Day master | `src/components/day-master/day-master.tsx` (`POLL_MS`) | 10 s |
| Shots | `src/components/shots/shots-screen.tsx` | 15 s |
| Seating (planner) | `src/components/seating/seating-state.tsx` | 15 s |
| Day links: seating, shot list, my day | `src/components/day-link/*` | 15 s, down to 1 s on cues |

A tab left open on any of them, on any device, queries the database several times a minute for as long as
it stays visible.

Proposed behaviour, if the evidence in §2 points here:

- Polling runs only while the user is plausibly present: the tab is visible and there was input (pointer, key, touch) in the last 2 minutes. After that the interval stops and one refresh runs on the next input or when the tab becomes visible again.
- The wedding day itself is the exception the polling exists for (live progress, spec 5.2 and §8 of the Day spec): keep the 10 s and 15 s intervals on the wedding date in the wedding's timezone, and use the idle rule on every other day.
- The interval logic is a pure function in `src/lib/` (is-present, next interval), with unit tests. The two components call it and stay thin.

Rejected: removing polling entirely. It is the only way two phones see each other's updates on the day.

## 4. F2: expensive queries (only if F0 shows one)

Written once Query Performance has numbers. Candidates to check when it does: `budget_guest_counts` and
`budget_guest_population` (§2: per-guest subqueries, evaluated three times per call, once per event), a read that joins many
tables per page load under RLS, a policy that calls `auth.uid()` per row instead of `(select auth.uid())`,
and a missing index on `wedding_id` or on a foreign key. Every change is a numbered migration and is
tested against the SQL suite (`./scripts/verify-migrations.sh`).

## 5. Out of scope, but flagged

- **Grace period is over.** This is a Supabase organization state (a usage quota exceeded on the Free plan,
  or billing), not CPU. The dashboard says the project can stop serving requests, which would take the
  live app down for couples and guests. The planner checks Organization, Billing, Usage and resolves it first.
- **Upgrade compute.** The fastest relief and the only fix if the cause is Supabase internals. It does not
  remove the cause, so F0 still runs.
- **Connections.** A flat 12 to 17 connections with no use is unexplained. The app reaches the database through the Data API only;
  `.github/workflows/backup.yml` (manual runs only) and `scripts/ensure-day-cron.mjs` use direct connections, and the second one
  schedules an every-minute `pg_cron` job when run.
- **Memory.** Committed memory is above the instance's capacity and swap is in use, which adds CPU on its own. Compute size is the fix for that part.

## 6. Open questions

| # | Question | Recommendation |
| --- | --- | --- |
| Q1 | Gather the §2 evidence before any build? | Yes. Building F1 or F2 without it may fix nothing. |
| Q2 | Idle threshold for polling (§3), if it is built? | 2 minutes of no input. |
| Q3 | Keep full-speed polling on the wedding date only? | Yes. |
| Q4 | Upgrade compute now while F0 runs? | Planner's call. It is a billing decision and not needed to run F0. |

## Build status

Not built. §2 needs the planner's evidence. Verification when built: typecheck, unit tests for the
presence function, `npm run build`, and an idle-time browser check per CLAUDE.md (a planner screen is not
done until a real browser has let it sit idle). Whether CPU actually drops can only be read from the live
Supabase graph, which no session can see.
