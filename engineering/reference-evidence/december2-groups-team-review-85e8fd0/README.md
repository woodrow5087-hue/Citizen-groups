# December2 Groups / Team experience assessment

**Assessment only — experience direction awaits owner approval. No application changes.**

Adaptive Today design and tested runtime **85e8fd0e2b99d950d240c43dce3c35c60b4a2b77** are owner-accepted and frozen. [Accepted immutable experience](https://6b0b4b40d084eddf86b44bd6--citizen-connect-test.netlify.app/foundation2/). This review compares the current Groups and Team in that exact runtime, using existing synthetic member/volunteer/leader/visitor contexts.390×844, DPR1, December2 08:00 America/Denver, reduced motion; existing app controls and actual saved local responses only. No concept mockups or implementation are included.

## Assessment

The existing palette, photography, portrait controls, explicit response buttons and four-tab navigation already establish Rally identity. The meaningful gap is composition: Groups and Team distribute related information among large successive panels; answered states remain visually heavy. Today combines that information more tightly and makes room for connection after a response.

| Experience | Current evidence | Recommended direction, subject to approval |
|---|---|---|
| **Groups: gathering and belonging** | Separate identity/photo and gathering panels occupy316px including their gap. The photo is a small crop. People are present, but the conversation widget ends at804px, below navigation beginning768px. | Combine group identity, existing photograph, next gathering/date/location and RSVP into one compact editorial composition. Make the photograph a deliberate angled part of the widget. Keep the four known contact portraits prominent; pair a compact conversation preview/direct action with optional care instead of another sequence of full-width panels. |
| **Team: availability and coordination** | Assignment276px, a separate photography/message panel138px, then a277px coordination panel before the huddle. Team Room starts at758px, leaving its action mostly below the first fold. | Integrate the existing campus photograph/date badge with the assignment and availability controls. Bring one clear Team Room entry next to this primary context; group the existing huddle information with it. Surface request/withdraw coverage beside a genuinely declined assignment; keep inactive explanations in contextual detail. |
| **Saved states** | A Going RSVP increases Groups main height from1164px to1266px: receipt plus an extra response row. Confirmed Team still shows the full assignment/actions and inactive coverage explanation. | Use compact saved-status rows with existing response/change/clear options available through contextual disclosure. Preserve truthful saved feedback, reversibility and every existing action. This should release space for people/conversation, following accepted Today's response-driven lightening. |
| **Shared application feel** | Groups/Team use a60px charcoal header and large repeated serif headings; Today uses a44px ivory header and more compact functional type. | Align header/utility-control scale, functional typography, selective display serif, matte surfaces, red cuts and confirmation treatment with Today. Preserve varied widget proportions,44px targets, four tabs/Connect access, natural enlarged-text scrolling and named focus return. |

**Priority:** first combine identity/event/response content; then elevate conversation/people and make saved states compact; harmonize the shared presentation as part of those same compositions. Do not add widgets merely to fill a grid or duplicate every Today module.

Groups already has permission-backed fictional contacts and profile/message paths: preserve them and align their approved portrait treatment. Team's current view model has no authoritative team-roster field; protected Room People contains illustrative sample members. Reuse campus photography and the existing authorized Room/People access; do not turn Group contacts or illustrative Room faces into an invented team roster, presence or attendance claim. No new photographs/data/features/state owners are needed for this direction.

## Current screenshots

| Context | First viewport | Full scrolling screen |
|---|---|---|
| Accepted Today baseline | [Today](screens/today-connected.png) | [Full](screens/today-connected-full.png) |
| Group member, RSVP open | [Groups](screens/groups-member.png) | [Full](screens/groups-member-full.png) |
| Group member, Going saved | [Saved RSVP](screens/groups-member--going.png) | [Full](screens/groups-member--going-full.png) |
| Authorized group leader | [Leader Groups](screens/groups-leader.png) | [Full](screens/groups-leader-full.png) |
| Volunteer, response needed | [Team](screens/team-volunteer.png) | [Full](screens/team-volunteer-full.png) |
| Volunteer, Confirmed | [Confirmed](screens/team-volunteer--confirmed.png) | [Full](screens/team-volunteer--confirmed-full.png) |
| Volunteer, declined / coverage saved | [Declined](screens/team-volunteer--declined.png) · [Coverage](screens/team-volunteer--coverage-requested.png) | [Declined full](screens/team-volunteer--declined-full.png) · [Coverage full](screens/team-volunteer--coverage-requested-full.png) |
| Authorized team leader | [Leader Team](screens/team-leader.png) | [Full](screens/team-leader-full.png) |
| Visitor, no membership | [Groups](screens/groups-visitor.png) · [Team](screens/team-visitor.png) | [Groups full](screens/groups-visitor-full.png) · [Team full](screens/team-visitor-full.png) |

[Capture provenance / observed geometry / action inventory](capture-provenance.json) · [Confirmed-state provenance](team-confirmed-provenance.json). Captures contain existing synthetic data only; local saves were confined to fresh isolated browser contexts. No page errors were observed. These are review images, not replacement validation references or physical acceptance evidence.

For December2, retain the existing four-role member RSVP/conversation, volunteer availability/coverage/Room, authorized leader care/attendance and visitor discovery journeys in `engineering/rally-signature-s4-demo.md`. Proposed presentation must make those journeys easier to read without changing their behavior or permissions.

## Freeze and boundaries

Owner approval is needed **before implementing any Groups/Team experience changes**. Today/runtime85e8 remain frozen. The historical Connect1321-pixel discrepancy and earlier protected failures remain unresolved promotion blockers; preserve all evidence/references/requirements, despite later documentation-head CI passes. No reopening the rendering investigation/issue153, broad refactor, new development program/infrastructure, new feature/owner/permission, live data/outreach, canonical merge/default cutover or production.
