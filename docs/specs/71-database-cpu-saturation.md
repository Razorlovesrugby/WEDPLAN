# Feature spec: Database CPU saturation on the live project

**Status: proposed. Nothing built. No migration. Open questions are in §6, each with a recommendation.**

**Depends on:** nothing. Touches the Day master and Shots screens (§3) only if the diagnosis in §2 points there.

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

## 2. F0: find the cause before changing code

The code alone cannot settle this, and the app has never been measured against the live project. No
session queries the database (CLAUDE.md), so the planner supplies the evidence:

1. **Idle test.** Close every WEDPLAN tab on every device, wait 15 minutes, and read the CPU graph.
   - CPU falls: the cause is a client holding a tab open (§3).
   - CPU stays at 100%: the cause is on the server side or inside Supabase (step 3 and §4).
2. **Query Performance** (Observability, Query Performance): the top 5 rows by total time, with calls and mean time.
3. **Other consumers.** Anything else on the same Supabase project (another app, a scheduled job in the
   dashboard, a migration or test run left looping) and the Auth and Realtime report pages for unusual request counts.

Decision table, filled in once the evidence is in:

| Evidence | Cause | Fix |
| --- | --- | --- |
| CPU falls when tabs close | Polling (§3) | F1 |
| One or two statements dominate total time | An expensive query or missing index | F2 |
| Hundreds of thousands of calls of a trivial statement | A loop or a per-row call | Find the caller, then F2 |
| Nothing from the app, high calls from Auth, Realtime or internal roles | Supabase internals or another client | Out of scope here; upgrade compute (§5) |

## 3. F1: polling screens (candidate, not confirmed)

Two screens call `router.refresh()` on a timer while their tab is visible. Each refresh re-runs every
server query for that page:

| Screen | File | Interval |
| --- | --- | --- |
| Day master | `src/components/day-master/day-master.tsx` (`POLL_MS`) | 10 s |
| Shots | `src/components/shots/shots-screen.tsx` | 15 s |

A tab left open on either one, on any device, queries the database 4 to 6 times a minute for as long as
it stays visible. That is steady load with no one at the screen. Whether it is enough to saturate a Free
instance depends on the cost of `getMasterData` and the shots queries, which F0 step 2 measures.

Proposed behaviour, if F0 points here:

- Polling runs only while the user is plausibly present: the tab is visible and there was input (pointer, key, touch) in the last 2 minutes. After that the interval stops and one refresh runs on the next input or when the tab becomes visible again.
- The wedding day itself is the exception the polling exists for (live progress, spec 5.2 and §8 of the Day spec): keep the 10 s and 15 s intervals on the wedding date in the wedding's timezone, and use the idle rule on every other day.
- The interval logic is a pure function in `src/lib/` (is-present, next interval), with unit tests. The two components call it and stay thin.

Rejected: removing polling entirely. It is the only way two phones see each other's updates on the day.

## 4. F2: expensive queries (only if F0 shows one)

Written once Query Performance has numbers. Candidates to check when it does: a read that joins many
tables per page load under RLS, a policy that calls `auth.uid()` per row instead of `(select auth.uid())`,
and a missing index on `wedding_id` or on a foreign key. Every change is a numbered migration and is
tested against the SQL suite (`./scripts/verify-migrations.sh`).

## 5. Out of scope, but flagged

- **Grace period is over.** This is a Supabase organization state (a usage quota exceeded on the Free plan,
  or billing), not CPU. The dashboard says the project can stop serving requests, which would take the
  live app down for couples and guests. The planner checks Organization, Billing, Usage and resolves it first.
- **Upgrade compute.** The fastest relief and the only fix if the cause is Supabase internals. It does not
  remove the cause, so F0 still runs.
- **Connections.** A flat 12 to 17 connections with no use suggests serverless instances each holding their
  own. Whether the app uses the pooler is not checked here; add to F0 if the idle test leaves CPU high.

## 6. Open questions

| # | Question | Recommendation |
| --- | --- | --- |
| Q1 | Run F0 first, before any build? | Yes. Building F1 or F2 without evidence may fix nothing. |
| Q2 | Idle threshold for polling (§3)? | 2 minutes of no input. |
| Q3 | Keep full-speed polling on the wedding date only? | Yes. |
| Q4 | Upgrade compute now while F0 runs? | Planner's call. It is a billing decision and not needed to run F0. |

## Build status

Not built. F0 needs the planner's evidence. Verification when built: typecheck, unit tests for the
presence function, `npm run build`, and an idle-time browser check per CLAUDE.md (a planner screen is not
done until a real browser has let it sit idle). Whether CPU actually drops can only be read from the live
Supabase graph, which no session can see.
