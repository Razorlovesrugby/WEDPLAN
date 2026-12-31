import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ link: null as Record<string, unknown> | null, throttled: false, recorded: 0 }));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      const query = {
        select: () => query,
        eq: () => query,
        maybeSingle: async () => ({ data: table === "day_links" ? state.link : { id: "w", name: "W", timezone: "UTC", wedding_date: null } }),
      };
      return query;
    },
  }),
}));
vi.mock("@/lib/env", () => ({ serverEnv: () => ({ INVITE_TOKEN_PEPPER: "test" }) }));
vi.mock("@/server/rsvp/resolve", () => ({
  clientIpHash: async () => "ip",
  isThrottled: async () => state.throttled,
  recordAttempt: async () => void state.recorded++,
}));

import { resolveDayLink } from "./resolve";

const token = "a".repeat(43);
const live = { id: "l", wedding_id: "w", vendor_id: "v", guest_id: null, person_id: null, revoked_at: null, expires_at: "2999-01-01T00:00:00Z" };

describe("resolveDayLink", () => {
  beforeEach(() => Object.assign(state, { link: null, throttled: false, recorded: 0 }));

  it("opens a good link even when its Wi-Fi has used up its failed tries", async () => {
    Object.assign(state, { link: live, throttled: true });
    expect((await resolveDayLink(token)).ok).toBe(true);
    expect(state.recorded).toBe(0);
  });

  it("counts a miss, then refuses misses once the limit is reached", async () => {
    expect(await resolveDayLink(token)).toEqual({ ok: false, reason: "not_found" });
    expect(state.recorded).toBe(1);
    state.throttled = true;
    expect(await resolveDayLink(token)).toEqual({ ok: false, reason: "throttled" });
    expect(state.recorded).toBe(1);
  });

  it("still refuses a link that is off or has expired", async () => {
    state.link = { ...live, revoked_at: "2027-01-01T00:00:00Z" };
    expect(await resolveDayLink(token)).toEqual({ ok: false, reason: "off" });
    state.link = { ...live, expires_at: "2020-01-01T00:00:00Z" };
    expect(await resolveDayLink(token)).toEqual({ ok: false, reason: "expired" });
  });
});
