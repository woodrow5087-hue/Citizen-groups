// Operator-only provider reader. No route, credentials, sessions or import-time network.
import { boundedBody } from "../src/primitives.mjs";
export const PROFILE = Object.freeze({
  organizationId: "550330",
  groupId: "3297653",
  eventId: "58587646",
  personId: null,
  profileIdentifier: "AC206307507",
  timeZone: "America/Denver",
  startsAt: "2026-12-03T01:30:00.000Z",
  endsAt: "2026-12-03T03:00:00.000Z",
});
export const ORIGIN = "https://api.planningcenteronline.com";
export const CALLBACK = "https://127.0.0.1:8743/oauth/callback";
const decimal = (v) => typeof v === "string" && /^[1-9]\d{0,19}$/.test(v);
const text = (v) =>
  typeof v === "string" &&
  v.length > 0 &&
  v.length <= 100 &&
  !/[<>\x00-\x1f\x7f]/.test(v);
const rel = (v, key, type, id) =>
  v?.relationships?.[key]?.data?.type === type &&
  v.relationships[key].data.id === id;
const check = (v) => {
  if (!v) throw Error("Rejected");
};
export function createOperatorReader({
  fetch,
  clientId,
  personId = null,
  now = Date.now,
  deadlineMs = 5000,
}) {
  if (
    typeof fetch !== "function" ||
    !text(clientId) ||
    (personId !== null && !decimal(personId)) ||
    !Number.isSafeInteger(deadlineMs) ||
    deadlineMs < 1 ||
    deadlineMs > 5000
  )
    throw TypeError("Explicit operator transport/config required");
  return async function read({ claims, accessToken, signal }) {
    let stop;
    const controller = new AbortController();
    const combined = AbortSignal.any([
      controller.signal,
      ...(signal ? [signal] : []),
    ]);
    const started = now();
    const verify = () =>
      check(
        claims?.iss === ORIGIN &&
          claims.aud === clientId &&
          claims.organization_id === 550330 &&
          text(claims.sub) &&
          Number.isSafeInteger(claims.exp) &&
          claims.exp * 1000 > now() &&
          now() >= started,
      );
    const work = async () => {
      verify();
      check(
        typeof accessToken === "string" &&
          accessToken.length > 0 &&
          accessToken.length <= 8192 &&
          !/[\r\n]/.test(accessToken),
      );
      async function get(path, optional = false) {
        combined.throwIfAborted();
        const r = await fetch(ORIGIN + path, {
          method: "GET",
          redirect: "error",
          signal: combined,
          headers: {
            Authorization: "Bearer " + accessToken,
            Accept: "application/json",
            "X-PCO-API-Version": "2026-11-10",
            "User-Agent":
              "RallyOneStaging (https://rally-one-staging.netlify.app)",
          },
        });
        if (optional && [403, 404].includes(r.status)) {
          await r.body?.cancel();
          return { denied: r.status };
        }
        check(
          r.status === 200 && /json/i.test(r.headers.get("content-type") || ""),
        );
        const body = JSON.parse(await boundedBody(r.body, 65536));
        combined.throwIfAborted();
        return body;
      }
      const org = (await get("/groups/v2")).data;
      check(
        org?.type === "Organization" &&
          org.id === PROFILE.organizationId &&
          ["America/Denver", "Mountain Time (US & Canada)"].includes(
            org.attributes?.time_zone,
          ),
      );
      const me = (await get("/groups/v2/me")).data;
      check(
        me?.type === "Person" &&
          decimal(me.id) &&
          (!personId || me.id === personId) &&
          me.attributes?.permissions === "member",
      );
      const p = me.id,
        g = PROFILE.groupId,
        e = PROFILE.eventId;
      function membership(body) {
        const m = body.data;
        check(
          m?.type === "Membership" &&
            decimal(m.id) &&
            m.attributes?.role === "member" &&
            rel(m, "person", "Person", p) &&
            rel(m, "group", "Group", g),
        );
        return m.id;
      }
      const m = membership(
        await get("/groups/v2/groups/" + g + "/my_membership"),
      );
      const group = (await get("/groups/v2/groups/" + g)).data;
      check(
        group?.type === "Group" &&
          group.id === g &&
          text(group.attributes?.name) &&
          group.attributes.archived_at == null &&
          group.attributes.archived !== true,
      );
      const event = (await get("/groups/v2/events/" + e)).data,
        a = event?.attributes;
      check(
        event?.type === "Event" &&
          event.id === e &&
          rel(event, "group", "Group", g) &&
          text(a?.name) &&
          a.canceled === false &&
          a.canceled_at == null &&
          a.rsvps_enabled === true &&
          new Date(a.starts_at).toISOString() === PROFILE.startsAt &&
          new Date(a.ends_at).toISOString() === PROFILE.endsAt,
      );
      const roster = await get(
        "/groups/v2/events/" + e + "/rsvps?per_page=25&offset=0",
        true,
      );
      let rsvp;
      if (roster.denied)
        rsvp = { state: "not_exposed", httpStatus: roster.denied };
      else {
        // Owner explicitly reports ONE fictional roster member: no roster crawl.
        check(
          Array.isArray(roster.data) &&
            roster.data.length <= 1 &&
            roster.links?.next == null,
        );
        if (roster.meta?.total_count !== undefined)
          check(roster.meta.total_count === roster.data.length);
        if (roster.data.length === 0) rsvp = { state: "not_returned" };
        else {
          const row = roster.data[0];
          check(
            row.type === "RSVP" &&
              decimal(row.id) &&
              rel(row, "person", "Person", p) &&
              rel(row, "group", "Group", g) &&
              rel(row, "event", "Event", e) &&
              ["yes", "no", "maybe", "awaiting_response", "not_sent"].includes(
                row.attributes?.response,
              ),
          );
          rsvp = { state: "observed", response: row.attributes.response };
        }
      }
      check(
        membership(await get("/groups/v2/groups/" + g + "/my_membership")) ===
          m,
      );
      verify();
      combined.throwIfAborted();
      return {
        state: "verified_read",
        organizationId: PROFILE.organizationId,
        verifiedSubject: claims.sub,
        canonicalPersonId: p,
        profileIdentifierIsNotCanonicalId: PROFILE.profileIdentifier,
        membershipId: m,
        membershipRole: "member",
        group: { id: g, name: group.attributes.name },
        event: {
          id: e,
          title: a.name,
          startsAt: PROFILE.startsAt,
          endsAt: PROFILE.endsAt,
          timeZone: PROFILE.timeZone,
        },
        rsvp,
        checkedAt: new Date(now()).toISOString(),
        sessionIssued: false,
      };
    };
    let timer;
    try {
      return await Promise.race([
        work(),
        new Promise((_, reject) => {
          stop = () => reject(Error("Stopped"));
          combined.addEventListener("abort", stop, { once: true });
          if (combined.aborted) stop();
          timer = setTimeout(() => controller.abort(), deadlineMs);
        }),
      ]);
    } catch {
      return { state: "unavailable_or_restricted", sessionIssued: false };
    } finally {
      clearTimeout(timer);
      if (stop) combined.removeEventListener("abort", stop);
      controller.abort();
    }
  };
}
