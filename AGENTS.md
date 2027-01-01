# AGENTS.md — SprintProof

<!--
  This is the shared rules file for every AI coding tool on this project
  (Antigravity, Claude Code, Cursor, Copilot...). Tool-specific notes live in
  CLAUDE.md, .cursor/, .agents/ — never duplicate these rules there.
  Both partners maintain this file. Every change gets a line in the
  Changelog at the bottom so we can show how the rules evolved.
-->

## 0. How to use this file

- Read this whole file before writing code. When something here conflicts with your defaults, this file wins.
- Every task maps to exactly one GitHub Issue. Read the issue's acceptance criteria first; if there's no issue number, ask for one.
- If a rule here seems wrong or missing for the task at hand, say so and suggest an edit to this file instead of silently working around it.

---

## 1. Project context

### What we're building

SprintProof is an async Scrum log and contribution tracker for student software teams. Teams record standups, sprint planning and retros in the app; GitHub activity (commits, PRs, reviews) flows in through webhooks; a live dashboard shows each member's progress against the course requirements; TAs get a read-only summary and Markdown export.

**Non-goal:** SprintProof is not a task board. Tasks stay in GitHub Issues. Never build task/Kanban features.

### Product principle (applies to all features)

Show facts, not judgments. The app displays counts and whether requirements are met. It never ranks people, never computes a "contribution score", and never labels anyone as a low contributor. UI copy stays neutral: "1 standup to go", not "You're behind".

### Tech stack

<!-- Keep in sync with package.json. Update this table whenever we upgrade a major version. -->

| Area | Choice | Version |
| --- | --- | --- |
| Runtime | Node.js | 20 LTS or later |
| Framework | Next.js, App Router | 16.5 |
| UI | React | 19.3 |
| Language | TypeScript, `strict: true` | 5.9 |
| Styling | Tailwind CSS (tokens from `DESIGN.md`) | 4.3 |
| Database | PostgreSQL | 16+ |
| ORM | Prisma | 7.10.1 |
| Auth | Auth.js (`next-auth`) with GitHub provider, JWT session strategy | 5.0.0-beta.32 |
| Validation | Zod | 4.6.7 |
| Real-time | Pusher Channels (`pusher` server, `pusher-js` client); Soketi (Pusher-compatible) locally and in E2E | 5.3.4 (`pusher`), 8.6.0 (`pusher-js`), Soketi image `1.6-16-debian` |
| GitHub API | Octokit (`@octokit/rest`) | pinned when added (#11) |
| Unit / integration tests | Vitest | 5.0 |
| E2E tests | Playwright + `@axe-core/playwright` | 1.64 (Playwright); 4.14.0 (`@axe-core/playwright`) |
| CI/CD | GitHub Actions, Vercel | — |

### Architecture

```
src/
├── app/                          # Next.js routes ONLY: pages, layouts, route handlers
│   ├── page.tsx                  # "Your teams": the signed-in user's teams
│   ├── (public)/signin/
│   ├── (app)/teams/new/          # create a team (the creator becomes LEAD)
│   ├── (app)/invite/[token]/     # join a team through an invite link
│   ├── (app)/teams/[teamId]/
│   │   ├── dashboard/            # live contribution dashboard
│   │   ├── standups/             # check-in form + history
│   │   ├── retro/                # the Retro link before any sprint has started; otherwise opens the newest started sprint's retro
│   │   ├── sprints/[sprintId]/   # planning notes, retro/ (the sprint's retro board)
│   │   └── settings/             # repo connection, requirements, members, API tokens
│   ├── review/[teamId]/          # instructor/TA read-only view
│   ├── api-docs/                 # public Swagger UI for docs/api/openapi.yaml; openapi.yaml/ serves the raw file
│   └── api/
│       ├── auth/[...nextauth]/
│       ├── health/               # GET /api/health: SELECT 1 and the deployed commit. Public, outside v1, so not in openapi.yaml
│       ├── webhooks/github/      # GitHub webhook receiver: finds the verified team by repository, verifies with its secret; a ping signed by a pending team's secret verifies that team
│       └── v1/                   # public, documented REST API (docs/api/openapi.yaml)
│           ├── teams/            # list your teams and create one (route.ts); [teamId]/route.ts reads one team and its members; [teamId]/invites/ create and revoke links; [teamId]/webhook-secret/ rotate the webhook secret (lead, session only); [teamId]/sprints/ (route.ts and [sprintId]/route.ts, [sprintId]/summary/, [sprintId]/standups/, [sprintId]/retro/: open, read and close the retro, items/, items/[itemId]/vote/, action-items/[actionItemId]/; [sprintId]/peer-feedback/: instructors list it, [recipientId]/ saves the author's own entry); [teamId]/standups/ post or update today's standup
│           ├── memberships/      # join a team with an invite token
│           └── tokens/           # create a personal API token (shown once); [tokenId]/ revoke it. Session only
├── components/
│   ├── ui/                       # generic primitives (Button, Card, Badge, Toast, ConfirmDialog...)
│   ├── layout/                   # AppHeader (the shared top bar), TeamNav, SprintSelector, PageHeader, PageLoading
│   ├── realtime/                 # TeamLiveProvider (Pusher subscription, refetch on events), LiveIndicator, LiveCount
│   └── <feature>/                # feature components: auth/, teams/, sprints/, dashboard/, standups/, api-tokens/, api-docs/, review/, retro/...
├── lib/                          # PURE business logic — no I/O
│   ├── auth/                     # sign-in redirects, team role checks, test sign-in input, course staff logins (COURSE_STAFF_GITHUB_LOGINS)
│   ├── teams/                    # create-team input (name, owner/name repo, timezone), team navigation pages and their paths
│   ├── invites/                  # invite link expiry and validity, who manages which link (getManageableInviteRoles)
│   ├── api/                      # list pagination: ?limit= and ?cursor= schema, rows → { data, nextCursor }
│   ├── api-tokens/               # API token name input, SHA-256 hash, masked display (spk_live_••••last4), Bearer header parsing
│   ├── checks/                   # requirement checks (standups, reviews per person)
│   ├── stats/                    # contribution counts per member per sprint (commits, opened PRs), activity → member attribution, sprint summary for the API
│   ├── dashboard/                # activity feed: standups, PRs, reviews, commits grouped per member per day
│   ├── sprints/                  # sprint date math, timezone boundaries, days left, sprint selection (validate-sprint.ts, day-start.ts, sprint-dates.ts, sprint-body.ts, sprint-selection.ts)
│   ├── standups/                 # standup input, standup date in the team timezone, history grouped by day, the form's day and unsent text across a day change
│   ├── retro/                    # vote tallying, votes left, action item selection, the next sprint, retro inputs (retro-votes.ts, next-sprint.ts, retro-input.ts)
│   ├── peer-feedback/            # feedback input, teammates and author/teammate pairs (peer-feedback-input.ts, peer-feedback-pairs.ts)
│   ├── github/                   # GitHub login and profile rules, webhook payload → Activity mapping, commit key (author, author date, message), webhook signature and which secret signed it (team or server-wide), which pending team's secret signed a ping (findSigningTeamId), secret last 4
│   ├── realtime/                 # team channel name (team-{teamId}) and the events it carries
│   ├── validation/               # shared text rules: noNul for user text, databaseTextSchema for ids from the URL
│   ├── database/                 # node-postgres pool options: TLS verified against DATABASE_CA_CERT when it's set
│   └── export/                   # sprint summary → Markdown, team or instructor export, sprint-N-summary.md file name
├── server/                       # everything with side effects
│   ├── db.ts                     # single Prisma client; pool options from lib/database/
│   ├── repositories/             # all database reads/writes (sprints.ts, standups.ts, activities.ts, api-tokens.ts, retros.ts, peer-feedback.ts, ...)
│   ├── auth.ts                   # requireTeamRole(); requireApiTeamRole() and requireApiUser() for the read-only endpoints that take an API token; requireInviteAccess() for invite links
│   ├── course-staff.ts           # isCourseStaff(): the user's GitHub login is in COURSE_STAFF_GITHUB_LOGINS
│   ├── auth-config.ts            # Auth.js config: GitHub provider, test sign-in
│   ├── auth-session.ts           # getSession(), getSessionUserId(); tests mock this
│   ├── auth-proxy.ts             # cookie-only Auth.js instance for src/proxy.ts
│   ├── current-user.ts           # getCurrentUser() for pages
│   ├── api-response.ts           # errorResponse(), parseJsonBody(), accessDeniedResponse(), inviteRoleForbiddenResponse(), parsePaginationQuery(), catchUnexpectedErrors()
│   ├── api-tokens.ts             # createPersonalApiToken(): random token, stores only its hash
│   ├── webhook-secrets.ts        # generateWebhookSecret(): crypto.randomBytes for a new or rotated team webhook secret
│   ├── openapi-spec.ts           # reads docs/api/openapi.yaml for /api-docs
│   ├── health.ts                 # checkHealth({ database }): the /api/health response; tests pass a client that can't connect
│   ├── prisma-errors.ts          # isUniqueViolation()
│   ├── retro-response.ts         # the retro API's JSON shapes and retroErrorResponse()
│   ├── peer-feedback-response.ts # the peer feedback API's JSON shape and peerFeedbackErrorResponse()
│   ├── write-locks.ts            # lockForWrite(): a transaction-scoped advisory lock, one constant per kind of write
│   ├── request-origin.ts         # origin for absolute links (invite URLs)
│   ├── github-client.ts          # Octokit wrapper
│   └── realtime.ts               # Pusher trigger wrapper: triggerTeamEvent(); tests mock this
├── proxy.ts                      # sends signed-out visitors to /signin (not access control)
└── types/
prisma/schema.prisma
tests/unit/                       # mirrors src/lib/
tests/integration/                # API route handlers against a test database; migrations/ reruns a migration on stored rows
tests/factories/                  # test data builders
e2e/                              # Playwright specs
```

### Key patterns

<!-- Why: keeping logic pure in src/lib is what makes red-green TDD fast and reviewable. -->

- **Layering is one-way:** `app/` → `server/` → `lib/`. Route handlers validate input with Zod, check authorization, call `server/` for data, call `lib/` for logic, and return a response. Nothing more.
- **`src/lib/` is pure.** It must not import from `next`, `@prisma/client`, `src/server/`, `fetch`, or read `process.env`. Inputs in, outputs out. Pass the current time in as an argument (`now: Date`); never call `new Date()` inside `lib/`.
- **Server Components by default.** Add `"use client"` only for components that need state, effects or event handlers. Load page data on the server through `server/repositories/`, not with `useEffect` + `fetch`.
- **Pages own the sign-in redirect.** A team page that gets a 401 from `requireTeamRole()` redirects to sign-in with its own path as the callback. The team layout doesn't redirect: it renders the page without the top bar. A layout can't read the path, and Next.js renders it in parallel with the page, so a redirect there could name the wrong page (#93).
- **All mutations go through route handlers** in `app/api/`. Do not use Server Actions; one mutation pattern keeps integration tests uniform.
- **Real-time flow:** webhook or mutation → write to DB → `server/realtime.ts` triggers `team-{teamId}` channel with a small event (`activity.created`, `standup.created`) → client refetches the affected section. Never push full records through Pusher.
- **API response shape:** success returns the resource or `{ data, nextCursor }` for lists. Errors always return `{ "error": { "code": "SNAKE_CASE_CODE", "message": "Human readable" } }` with the right HTTP status.
- **Route handler helpers** live in `server/api-response.ts`: parse request bodies with `parseJsonBody({ request, schema })` (400 `VALIDATION_ERROR` with the first Zod message), parse `?limit=` and `?cursor=` with `parsePaginationQuery({ request })`, turn a denied `requireTeamRole()`, `requireApiTeamRole()`, `requireApiUser()` or `requireInviteAccess()` result into a 401 or 403 with `accessDeniedResponse()`, answer an invite link role the caller can't manage with `inviteRoleForbiddenResponse()`, and build every other error with `errorResponse()`. Don't write error JSON by hand. Every exported handler under `app/api/v1/` runs its body through `catchUnexpectedErrors({ route, handler })`, so an unexpected error returns 500 `INTERNAL_ERROR` in the same shape and the log names only the route and the error's code or name; `tests/integration/api/unexpected-errors.test.ts` fails when a handler isn't covered.
- **API tokens only read.** Only `GET /teams`, `GET /teams/{teamId}`, `GET /teams/{teamId}/sprints`, `.../sprints/{sprintId}/summary` and `.../sprints/{sprintId}/standups` take a token. `GET /teams` calls `requireApiUser()` and the others call `requireApiTeamRole()`; both take `Authorization: Bearer` or the session. Every other route keeps `requireTeamRole()` or, for invite links, `requireInviteAccess()` (both session only), so a leaked token can't change data or create tokens.
- **The OpenAPI spec is part of the API.** A new or changed route under `app/api/v1/` updates `docs/api/openapi.yaml` in the same PR; `tests/unit/docs/openapi-coverage.test.ts` fails when a route and the spec disagree.
- **Check-then-write goes behind a lock.** A write that reads before it writes (no overlapping sprints, one active invite link per role, one team per repo, at most 3 votes per member in an open retro) starts its transaction with `lockForWrite({ tx, kind, id })` from `server/write-locks.ts`. A new kind of write gets its own constant there, so two kinds never share a lock. A unique index backs the rule where the database can express it, and the repository turns that index's unique violation into the same answer as the check.

### Domain model and counting rules

<!-- Why: these rules are where AI-generated code most often guesses wrong. They are the spec for src/lib/. -->

Main Prisma models: `User`, `Team`, `Membership` (role: `LEAD` | `MEMBER` | `INSTRUCTOR`), `Sprint` (start/end dates, `standupsPerPerson`, `reviewsPerPerson`), `Standup`, `Activity` (type: `COMMIT` | `PR_OPENED` | `PR_MERGED` | `REVIEW`; `reviewState` for reviews: `APPROVED` | `CHANGES_REQUESTED` | `COMMENTED`, or null), `Retro`, `RetroItem`, `RetroVote`, `ActionItem`, `PeerFeedback`, `ApiToken`.

- **Timezone:** each team has a timezone (default `America/Los_Angeles`). Store timestamps in UTC; compute sprint boundaries in the team timezone. A sprint runs from 00:00 on its start date through 23:59:59.999 on its end date, inclusive. The end is computed as the start of the next day minus 1 ms, so it stays right in timezones where a DST change skips midnight.
- **Standups:** at most one counts per person per calendar day (team timezone). A standup counts on its stored day (`date`), never by when it was saved (`createdAt`). Editing the same day's standup updates it; it does not add a second one. A form opened on an earlier day doesn't file under today: when the request's `formDate` isn't today, nothing is saved (409 `STANDUP_DAY_CHANGED`). A standup counts in the sprint whose dates contain its day, so it moves with its day when sprint dates change; one on a day outside every sprint is kept but not counted.
- **Reviews:** a review counts when a member submits a review (approved, changes requested, or commented) on a PR authored by someone else. Count distinct PRs per reviewer: three review submissions on the same PR count as one. Reviews on your own PR never count.
- **Commits:** count commits from `push` events on any branch, so commits on a feature branch are recorded before a merge or squash can hide them (decision 001). Deduplicate by SHA, and count a commit once per author, author date and full message, so the copy a rebase, an amend or a force-push makes under a new SHA doesn't count again; the copy stored first is kept. Commits GitHub itself makes on the repository's default branch (committer `web-flow`: merge commits and the copies "Rebase and merge" and "Squash and merge" make) don't count; one GitHub makes on another branch, such as "Update branch" on a PR, counts (decision 004). Both rules apply when commits are stored, so counts read stored rows. Attribute to the commit author's GitHub account (see Attribution), never the committer or the pusher; skip commits whose author isn't linked to a GitHub account. Commits from fork PRs and commits pushed before the webhook was connected aren't counted.
- **Attribution:** activity of every type counts for the team member whose GitHub account did it, matched by GitHub's numeric user id, so it stays theirs after they rename their account and never moves to whoever takes the old login. Only activity stored without an id is matched by login, ignoring case: a commit someone other than its author pushed first (a push names a commit's author by login only), and activity from before ids were stored (decision 009).
- **Bots:** ignore activity of every type (commits, opened and merged PRs, reviews) from logins ending in `[bot]`.
- **Repository connection:** a team's repository is pending until GitHub delivers a `ping` signed with the team's own webhook secret; that ping verifies the team (`repoVerifiedAt`) and stores the repository id. Only a verified team's deliveries count. Pending claims don't block anyone; at most one team is verified per repository, ignoring case, and the database enforces it (decision 007). Repository names match ignoring case only: never as a LIKE pattern, where `_` and `%` would match other names.
- **Requirement status** for each member and requirement, computed in `lib/checks/`:
  - `MET`: count ≥ required
  - `ON_TRACK`: not met, sprint still running, more than 2 days left
  - `AT_RISK`: not met, sprint still running, 2 or fewer days left
  - `MISSED`: not met, sprint has ended
  - No status before the sprint starts: the sprint summary API returns `null` for an upcoming sprint.
  - Days left = the sprint's end date minus today's date, both in the team timezone, plus 1 (today counts). With a Nov 4 end: Nov 2 has 3 days left (`ON_TRACK`), Nov 3 has 2 (`AT_RISK`), Nov 4 has 1 (`AT_RISK`).
- **Retro votes:** each member gets 3 votes per retro, max 1 per item. The top 3 items in "To improve" by vote count (ties broken by earliest created) become `ActionItem`s for the next sprint.
- **Peer feedback** is visible only to users with the `INSTRUCTOR` role. Never return it to `LEAD` or `MEMBER`, in any page, API response or export. The one exception is the author's own entries: the retro form shows an author what they wrote, so they can edit it, and saving returns that entry. No `LEAD` or `MEMBER` ever reads an entry they didn't write. Each `LEAD` and `MEMBER` writes one entry per teammate (another `LEAD` or `MEMBER`) per sprint, while that sprint's retro is open; the write takes `SPRINT_RETRO_LOCK`, so closing the retro and saving feedback never interleave. The instructor list answers 404 to everyone else, the same as a sprint without feedback.
- **Invite links** (decision 006): the `LEAD` creates and revokes member links. Instructor links come only from course staff (the GitHub logins in `COURSE_STAFF_GITHUB_LOGINS`, comma-separated, case-insensitive; empty means nobody), who don't have to be on the team, and from the team's `INSTRUCTOR`s; they revoke them too. Everyone else gets 403, a `LEAD` included, so a lead can't join their own team as an instructor with a second account. Session only, through `requireInviteAccess()`.

### Naming conventions

| Thing | Convention | Example |
| --- | --- | --- |
| Files and folders | kebab-case | `requirement-check.tsx`, `standup-quota.ts` |
| React components | PascalCase, named export | `export function RequirementCheck()` |
| Functions, variables | camelCase, verb-first for functions | `countDistinctReviews()`, `sprintEnd` |
| Booleans | `is` / `has` / `can` prefix | `isSprintActive`, `hasSubmittedToday` |
| Constants, env vars | UPPER_SNAKE_CASE | `MAX_VOTES_PER_RETRO`, `DATABASE_URL` |
| Types, interfaces | PascalCase, no `I` prefix | `RequirementStatus`, `SprintSummary` |
| Zod schemas | camelCase + `Schema` | `createStandupSchema` |
| Prisma models | PascalCase singular; tables mapped to snake_case plural with `@@map` | `model RetroVote` → `retro_votes` |
| API routes | plural nouns, kebab-case, versioned | `/api/v1/teams/{teamId}/sprints` |
| Unit/integration tests | `<name>.test.ts`, mirroring source path | `tests/unit/checks/standup-quota.test.ts` |
| E2E tests | `<flow>.spec.ts` | `e2e/daily-standup.spec.ts` |

### Coding standards

- TypeScript strict. No `any`; use `unknown` and narrow. No `@ts-ignore`. Non-null assertions (`!`) only in tests.
- **One input shape per function.** Each exported function in `src/lib/` takes one options object (for #10: `{ sprint, members, standups, activities, now }`), typed from the domain model. No positional overloads. No second name for the same value, in the input or the result. No fallback chains across alternative field names. No defaults for fields the model requires (timezone, `standupsPerPerson`, `reviewsPerPerson`). Return plain arrays and objects; never attach properties to an array. If a field isn't named anywhere yet, pick one name, put it in the type, and list it under "Assumptions" in your summary.
- **Calendar dates in `src/lib/`:** new code in `src/lib/` takes calendar dates as `'YYYY-MM-DD'` strings, with `src/lib/checks/requirement-status.ts` as the known exception. Sprint dates are `@db.Date` in the database; map them to `'YYYY-MM-DD'` strings in the server layer.
- **Host time zone:** date math in `src/lib/` gives the same result on any machine. Turn a calendar date into an instant with `getDayStart()` or `getSprintWindow()` from `lib/sprints/`, which read offsets from `Intl`; `TZDate`'s date constructor and `startOfDay()` read the host's offset near DST changes. Each rule has one implementation, so reuse it: `getSprintWindow()`, `getSprintState()`, `getDaysLeft()` and `attributeActivities()` (GitHub account → member, bots ignored).
- Named exports everywhere, except where Next.js requires a default export (`page.tsx`, `layout.tsx`, etc.).
- Small functions with early returns. If a function needs a comment to explain *what* it does, split it; comments explain *why*.
- No `console.log` in committed code.
- Format with Prettier and lint with ESLint (Next.js config). Never disable a lint rule without a comment explaining why.

### Testing strategy

<!-- Why: TDD must be visible in git history — the P2 rubric checks for failing-test commits before implementation. -->

- **TDD is mandatory for `src/lib/` and API routes.** Red → green → refactor, as separate commits (see section 3).
- **Red checkpoint (AI tools).**
  1. Write failing tests for every acceptance criterion.
  2. Run them and show the failing output.
  3. End your turn. Don't write implementation code until the developer replies. The failing tests get their own `test(...)` commit: the developer makes it, or explicitly asks you to (as in §3 Commit messages and CLAUDE.md step 3).

  An acceptance criterion such as "failing tests committed before implementation" is met by that commit; it isn't a request for you to commit. Tests you add later go in their own `test(...)` commit, not the `feat` commit.
- **Unit tests (Vitest)** for every function in `src/lib/`. Coverage goal: ≥ 90% lines for `src/lib/`, ≥ 80% overall. CI runs the unit tests with `--coverage` and fails below 90% lines, statements and functions or 85% branches in `src/lib/` (thresholds in `vitest.config.mts`).
- **Integration tests (Vitest)** call route handlers directly against a real PostgreSQL test database (reset between test files). Mock only external services at their wrappers: `server/github-client.ts` and `server/realtime.ts`, plus `server/auth-session.ts` to set the signed-in user. To test a database outage, pass a Prisma client that can't connect instead of mocking (`tests/integration/api/health.test.ts`).
- **E2E tests (Playwright)** cover the user flows in section 2. Each flow includes an `@axe-core/playwright` accessibility check with no serious or critical violations.
- E2E sign-in uses a test-only credentials provider that is enabled **only** when `E2E_TEST_AUTH=true`. It must never be enabled in production; `.github/workflows/production-guard.yml` checks production after every push to `main` and daily. CI runs the E2E suite with one worker because the specs share one database.
- Test structure: Arrange / Act / Assert. One behavior per test. Names describe behavior: `it("counts three reviews on the same PR as one")`.
- Build test data with `tests/factories/`, not inline object literals repeated across files.
- Every acceptance criterion in the issue maps to at least one test. Edge cases to always consider: empty sprint, sprint boundary at midnight, member with no GitHub login, bot activity, duplicate webhook delivery.
- Date tests run under several host time zones: wrap the code under test in `withHostTimeZone()` from `tests/unit/sprints/time-zone-cases.ts` (it sets `process.env.TZ` and restores it) and compare with the day starts `Intl` reports.
- Never weaken, skip, or delete a test to make it pass.

---

## 2. PRD and design references

<!-- Why: the AI should build from our PRD and mockups, not invent its own UI. Update this section whenever the mockups change. -->

- **PRD:** [`docs/PRD.md`](docs/PRD.md) — problem, user stories, acceptance criteria, out-of-scope list.
- **Design system:** [`DESIGN.md`](DESIGN.md) — colors, type scale, spacing, component rules. Use only its tokens.
- **Mockups:** [`docs/design/`](docs/design/) — screenshots of the interactive prototype built in Claude Artifacts (link in `docs/design/README.md`). When implementing a screen, open its mockup first and match the layout, hierarchy and copy. The control bar above the app in the prototype (Pretend today, View as, Theme, Simulate GitHub review, Reset demo) is a demo tool, not part of the product: don't build it.

### Screens

Every signed-in page shares one top bar: the team mark, the team name with the repo (`owner/name`) under it, a sprint selector (`Sprint 1 · Oct 29 – Nov 4 · Current`; past sprints say `Ended`, future sprints aren't listed), the `LiveIndicator`, and a user menu (avatar, name, `@login`, role pill, "Sign out"). Each page opens with a page title and a muted meta line.

1. **Sign-in** (`/signin`, `01-signin.png`): one centered card with the app mark, "Sign in to SprintProof", a one-line pitch, a full-width "Sign in with GitHub" button, and one sentence on which GitHub fields we use. A signed-out visitor sent here from a team page also sees "Sign in to continue to <page>."
2. **Team dashboard** (`/teams/[teamId]/dashboard`, `02-dashboard.png`, `02-dashboard-mobile.png`): the title is the sprint name; the meta line has the dates, days left (or "Ended Nov 4") and the sprint's requirements ("3 standups and 5 PR reviews per person"). Below it come a `RequirementSummary` for the signed-in member, one `MemberCard` per member (two columns, signed-in member first), and the `ActivityFeed` on the right. Below `lg` the feed stacks under the cards; at 390 px everything is one column. Instructors see the same page with a "Read-only" pill and no summary.
3. **Standups** (`/teams/[teamId]/standups`, `03-standup.png`): the meta line says "One standup per person per day" and "Days follow <team timezone>". The left column holds the `StandupForm`. The right, two columns wide, holds "History" for the selected sprint: grouped by day, newest first; each day heading shows the weekday, date and count; each entry shows avatar, name, time ("edited" if changed) and Yesterday / Today / Blockers side by side ("None" when empty). Instructors see only the history, full width.
4. **Retro** (`/teams/[teamId]/sprints/[sprintId]/retro`, `04-retro.png`): the title is "Sprint N retro"; the meta line has an Open or Closed pill and "3 votes each, 1 per item"; on the right sit the votes-remaining pill ("2 of 3 votes left") and the lead's "Close retro" button. Below, top to bottom: the action items panel, the two `RetroColumn`s side by side ("Went well", "To improve"), and the `PeerFeedbackForm` (#14). "Retro" is in the team navigation for every role. Before the lead opens the retro, the lead sees "Open retro" and everyone else "The lead hasn't opened the Sprint N retro yet." in place of the columns. Closing needs a sprint that starts after this one; without one the lead gets a link to add it in Settings instead of "Close retro". Instructors see the retro read-only: no "Add item", no `VoteButton`, no votes-left pill, no checkboxes, and no `PeerFeedbackForm` (they read feedback on the review page).
5. **Review** (`/review/[teamId]`, `05-instructor.png`): the title is "Sprint N review"; the meta line has the dates, days left, requirements and a "Read-only" pill; the `ExportButton` sits on the right. Cards: "Requirements" (a table with one row per member: standups and PR reviews as count plus `StatusLabel`, commits, PRs, and "Counts as of <date>"), "Standups" by day, "Retro" (both columns with vote counts, and the action items for the next sprint or "Set when the lead closes the retro"), and, for `INSTRUCTOR` only, "Peer feedback" with one entry per author and teammate ("Ziqi (Odie) Yang about Yunhong Huang", or "Not submitted yet"). No edit controls are rendered at all. A `LEAD` can open this page too: it shows the same summary without the peer feedback card, plus a note that peer feedback is left out of the page and of the export. The page sits outside the team layout and renders the same top bar; "Review" is in the team navigation for `LEAD` and `INSTRUCTOR` only. The "Retro" card says "The lead hasn't opened the Sprint N retro yet." until there is one. Each "Peer feedback" entry shows the text and "Updated Oct 31"; a team with one member gets "The team has one member, so there's no partner feedback." (#14).
6. **Settings** (`/teams/[teamId]/settings`, `06-settings.png`), two columns on desktop:
   - **Repository:** the team's repo marked "Waiting for GitHub's ping" (with one line on what the ping does) until a ping signed with the team's secret verifies it, then "Connected" (decision 007), each with an icon; a team timezone select ("Sprint days and standup dates use this timezone."); the webhook URL with "Copy"; the subscribed events; the last delivery marked "Verified"; the team's webhook secret, masked to its last 4 characters (`••••••••3f9a`), with "Copy" (the full value, to paste into GitHub) and "Rotate secret" (through `ConfirmDialog`; focus returns to the trigger), plus a note while the team still accepts the server-wide secret, shown only once the repository is connected (decision 005); collapsible "Webhook setup steps", which say to paste the team's secret and, as the last step, to redeliver the ping if the status doesn't change; and "Unmapped activity", which lists GitHub logins that aren't on the team (stored, not counted) and bots (ignored).
   - **Members and invites:** members with role pills; the invite links the user can manage, each with its expiry date, "Copy link" and "Revoke", or "Create link" when none is active: the member link for the lead, the instructor link for course staff and the team's instructors. Without the instructor link, the lead sees "Instructor invite links come from course staff." Course staff who aren't on the team use the API from `/api-docs` (decision 006).
   - **Sprints and requirements** (full width): a table of sprints (dates, standups per person, PR reviews per person, Ended / Current / Upcoming, "Edit"). "Add sprint" opens an inline form (name, start date, end date, standups per person defaulting to 3, PR reviews per person defaulting to 5) with field errors for an end date before the start date, an overlap (naming the other sprint), and numbers outside 1–20.
   - **API tokens** (full width): the user's tokens (name, `spk_live_••••` plus the last 4 characters, created and last used dates, "Revoke"), then a "New token name" field with "Create token". A new token appears once, in a highlighted box with "Copy token" and "Copy your new token now. You won't see it again."
   - Lead-only controls (timezone, webhook URL and secret, setup steps, the member invite link, adding and editing sprints) aren't rendered for anyone else. The instructor invite link is rendered only for course staff and the team's instructors.

### Key components and expected behavior

- **`RequirementSummary`:** one line for the signed-in member: a `StatusLabel` for their least favorable open requirement and a plain sentence ("You've met 1 of 2 requirements. 3 PR reviews to go."; after the sprint, "Sprint 1 has ended. You met 1 of 2 requirements.").
- **`RequirementChecklist`:** one row per requirement: status icon, label, count ("Standups 2 / 3"), status label, and "1 to go" while the requirement is open and the sprint is running. Status always pairs an icon with a text label (`Met`, `On track`, `At risk`, `Missed`), never color alone. Screen readers hear "2 of 3".
- **`MemberCard`:** avatar, name ("(you)" for the signed-in member), `@login` and role pill; commits, PRs, reviews and standups as four tiles in a 2×2 grid; the `RequirementChecklist` below a divider. Counts only: no percentages of the team, no ranking, no comparison arrows.
- **`ActivityFeed`:** "Activity", "From GitHub and standups, newest first": the 20 most recent items in the selected sprint. Items are standups, PRs opened, reviews ("approved", "requested changes on" or "commented on" #N, from GitHub's `review.state`; "reviewed #N" for a review stored without a state, which still counts) and commits grouped per member per day ("pushed 3 commits" with the latest message). Each row has an icon, the actor's name, the PR title or standup text, and the time.
- **`LiveIndicator`:** a dot and "Live" when the Pusher connection is up, "Reconnecting…" otherwise. When an update arrives, the affected section refetches, the changed count gets the highlight from `DESIGN.md` §8, and the change is announced through the page's `aria-live="polite"` region ("Ziqi (Odie) Yang approved #105. PR reviews 3 of 5, at risk.").
- **`StandupForm`:** "Today's standup", with the date and the sprint it files under. Yesterday and Today required, Blockers optional, 1000 characters each with a counter; errors appear under the field ("Add what you worked on yesterday."). It always files under the current sprint, even when the selector shows another one. If the user already posted today, it opens prefilled with "Posted at 9:05 AM. Saving again updates it." and the button says "Update today's standup". If today isn't inside any sprint, it explains that in place of the form. When the day changes while it's open, it keeps the unsent text and its old date, says "The day has changed. Load today's form before saving.", and saves nothing until "Load today's form" shows the new date (#91).
- **`RetroColumn`:** title, item count, items sorted by votes (ties: earliest first) with the author's name and a `VoteButton`, and an "Add item" field with an "Add" button at the bottom.
- **`VoteButton`:** `ThumbsUp` and the vote count; toggles the user's vote (`aria-pressed`) and is filled when the user has voted. With no votes left it is `aria-disabled` and shows the tooltip "No votes left".
- **Action items panel:** "Carried into Sprint N" (the previous retro's top 3 "To improve" items, each with a done checkbox for leads and members until this sprint's retro closes) and "For Sprint N+1". While the retro is open, the second list previews what closing it now would produce; once it's closed, it lists the action items closing made.
- **Close retro:** the lead's button opens a confirmation dialog ("Close the Sprint N retro?") listing the items that will become action items. After closing, items, votes and partner feedback are read-only, and focus moves to the action items panel. A retro can't be reopened.
- **`PeerFeedbackForm`:** a "Partner feedback" card with a lock icon and "Visible to instructors only. You can edit it until the retro closes."; one textarea per teammate ("Feedback for Yunhong Huang"), 1000 characters with a counter, "Save feedback", and "Not saved yet" or the saved date ("Saved Nov 3"). It opens with the author's own saved text, never a teammate's. Errors appear under the field ("Write your feedback first."), and a failed save keeps the text. Once the retro closes, it shows the saved text read-only ("The retro is closed, so it can't be edited."). Shown for leads and members once the retro is open; a team of one sees "Partner feedback opens once a teammate joins the team."
- **`ExportButton`:** "Export Markdown" opens a dialog titled with the file name (`sprint-N-summary.md`). It says whether peer feedback is included ("Instructor export. Includes peer feedback." or "Team export. Peer feedback is left out."), shows a Markdown preview, and offers "Copy Markdown" and "Download". The format matches the files in `docs/sprints/`: after the standups, a "Retro" section with both columns as Item / Votes tables and the action items for the next sprint as a checklist (`- [x]` once done), like `docs/sprints/sprint-1/retro.md`. N is the number in a sprint name that starts with "Sprint N" ("Sprint 2 – catch-up" gives `sprint-2-summary.md`); any other name uses the sprint's place among the team's sprints by start date. Last comes "Peer feedback": in an instructor's export, one `### <author> about <teammate>` entry per pair with `**Feedback:**` and `**Updated:**` lines, or "Not submitted yet."; in a team export only "Team exports leave out peer feedback." (#14).
- **Confirmations:** closing a retro and revoking a token go through a dialog; focus returns to the trigger when it closes.
- **Empty states:** every list has one, with a next step ("No standups in Sprint 1 yet." with "Post today's standup").

### User flows

1. **Onboarding:** sign in with GitHub → create a team (becomes `LEAD`) or open an invite link (becomes `MEMBER`) → in Settings the lead copies the webhook URL and the team's webhook secret into GitHub, following "Webhook setup steps" → GitHub's ping arrives and the repository shows "Connected" → the lead adds Sprint 1 under "Sprints and requirements" → dashboard.
2. **Daily standup:** standups page → fill in "Today's standup" → "Post standup" → the entry appears at the top of History, and teammates' dashboards update the standup count live. Posting again the same day updates that entry ("Update today's standup").
3. **GitHub activity:** a member opens or reviews a PR on GitHub → the webhook hits `/api/webhooks/github` → signature verified → `Activity` stored (idempotent) → Pusher event → within seconds the item appears in the activity feed and the changed count is highlighted; Settings shows it as the last verified delivery.
4. **End of sprint:** the lead opens the retro → members add items to "Went well" and "To improve" and vote (3 each, max 1 per item) → each member saves partner feedback → the lead clicks "Close retro" and confirms → the top 3 "To improve" items become action items, listed as "Carried into" on the next sprint's retro → the lead exports the team summary from the review page, without peer feedback.
5. **Instructor:** course staff create an instructor invite link through the API (`/api-docs`), or an instructor already on the team copies it from Settings → the instructor opens it → `INSTRUCTOR` membership → read-only review page with peer feedback → "Export Markdown" includes the peer feedback.

---

## 3. Scrum and workflow

### GitHub Issues and the board

- Board columns: Backlog → Sprint Todo → In Progress → In Review → Done.
- Move the issue to **In Progress** when its branch is created and to **In Review** when the PR opens. Merging with `Closes #N` moves it to Done.
- Milestones: "Sprint 1" (Oct 29 – Nov 4, 2026), "Sprint 2" (Nov 5 – Nov 11, 2026).

### Branch naming

`<type>/<issue-number>-<short-kebab-description>`

Types: `feature`, `fix`, `chore`, `docs`, `test`, `refactor`.
Examples: `feature/12-standup-form`, `fix/31-duplicate-webhook-delivery`.

One branch per issue. Branch from the latest `main`.

### Commit messages

[Conventional Commits](https://www.conventionalcommits.org/), always ending with the issue number:

```
<type>(<scope>): <imperative summary> (#<issue>)
```

Scopes: `auth`, `teams`, `sprints`, `standups`, `github`, `checks`, `dashboard`, `retro`, `export`, `api`, `ui`, `db`, `ci`, `docs`.

**TDD commit sequence (required for logic and API work):**

```
test(checks): add failing tests for review quota (#7)      ← tests fail here
feat(checks): count distinct reviewed PRs per member (#7)   ← tests pass
refactor(checks): extract sprint window helper (#7)         ← optional
```

The `test(...)` commit must contain only tests (and factories/fixtures). AI tools: follow the red checkpoint in §1 Testing strategy. AI tools commit or push only when the developer explicitly asks, under the developer's own git identity.

### Pull requests

- Title uses the commit format. Body follows `.github/pull_request_template.md` and includes `Closes #N`.
- Requirements to merge: CI green, Vercel preview working, **at least one approving review from your partner**. Never merge your own PR without that approval.
- Merge with **"Create a merge commit" or "Rebase and merge" — never "Squash and merge"**. Squashing collapses the test-first commits and erases the TDD evidence.
- Keep PRs small: one issue, ideally under ~400 changed lines.
- Reviewers leave at least one substantive comment (a question, a suggestion, or what was verified), not just "LGTM".

### Referencing issues in code

- TODOs must carry an issue number: `// TODO(#23): handle force-pushed commits`. No bare TODOs.
- When code implements a non-obvious rule from section 1, cite it: `// Counting rule: reviews on own PR never count (AGENTS.md §1)`.
- Big technical choices get a decision record in `docs/decisions/NNN-title.md` and are linked from the PR.

### Sprint records

Standups, planning notes and retros for our own team are recorded in SprintProof and exported into `docs/sprints/sprint-N/`: `planning.md`, `retro.md`, and one standup file per person in `standups/`, named after them (`standups/ziqi.md`, `standups/yunhong.md`). Until the app can export, add entries to those files by hand on the day they happen.

---

## 4. Do's and don'ts

### Do

- Validate every external input with Zod: request bodies, query params, route params, webhook payloads. User text uses the shared `noNul` check from `lib/validation/text.ts`, because PostgreSQL can't store a NUL character. Webhook text (commit messages, PR titles) has NUL removed instead: a redelivery carries the same payload, so rejecting it would drop the event for good. An id from the URL that can't be valid is treated as unknown (the same 403 or 404), never a 500.
- Call `requireTeamRole(teamId, roles)` at the top of every route handler and server page that touches team data (`requireApiTeamRole(request, teamId, roles)` in the token endpoints that read one team, `requireInviteAccess(teamId)` in the invite link routes, which course staff may call without being on the team).
- Put logic in `src/lib/` as pure functions and test it first.
- Use design tokens from `DESIGN.md` through Tailwind classes.
- Write UI copy that is short, neutral and specific.
- Handle loading, empty and error states for every data view.

### Don't

- Don't put business logic in components or route handlers.
- Don't fetch server data with `useEffect` when a Server Component can load it.
- Don't use inline styles, arbitrary hex colors (`text-[#3b82f6]`), or one-off spacing values.
- Don't add task-management features, rankings or contribution scores.
- Don't store tokens in `localStorage` or expose secrets to the client (only `NEXT_PUBLIC_*` vars reach the browser).
- Don't use snapshot tests as the only test for a component.
- Don't add a dependency without asking first and stating why.

### Preferred libraries

| Need | Use | Avoid |
| --- | --- | --- |
| HTTP requests | native `fetch` | axios |
| Dates and timezones | `date-fns` + `@date-fns/tz` | moment, dayjs |
| Validation | Zod | yup, hand-rolled checks |
| Utilities | native JS | lodash |
| Class names | `clsx` + `tailwind-merge` (`cn()` helper) | string concatenation |
| Icons | `lucide-react` | icon fonts, other icon sets |
| UI primitives | shadcn/ui components copied into `components/ui/` | other component libraries |
| Global client state | not needed; Server Components + refetch on Pusher events | Redux |
| Webhook signature | Node `crypto` (`createHmac`, `timingSafeEqual`) | custom string compare |

### Security requirements

- Server secrets come only from environment variables; each team's webhook secret lives in the database (below). Never hardcode or log them. `.env.example` lists names only.
- **Webhooks:** each team has its own webhook secret, generated with `crypto.randomBytes` in `server/webhook-secrets.ts` when the team is created (decision 005). The route reads the repository from the raw body, finds the team verified for it (`findTeamByRepo()` only reads), and verifies `X-Hub-Signature-256` with that team's secret: HMAC-SHA256 over the raw request body using `timingSafeEqual`; reject with 401 on mismatch, for another team's secret, and for a repository no team has. When the verified team's secret doesn't match, every pending team's secret for that repository is tried the same way (`findPendingTeamsByRepo()`, `findSigningTeamId()`); only a `ping` signed with one verifies that team, and only while no other team is verified (decision 007). Nothing is stored or trusted before that check, the repo id included. The server-wide `GITHUB_WEBHOOK_SECRET` is only a transition fallback: it works for a team with `canUseServerWebhookSecret` (teams created before #115) until GitHub signs a delivery with the team's own secret, and for repositories no team is verified for. It never verifies a pending team. The secret is shown to the lead only, masked except in "Copy"; no API response or log contains it, and rotating it is a session-only, lead-only route. Deduplicate by `X-GitHub-Delivery` so redelivered events are stored once.
- **Authorization:** check team membership and role on the server for every request. Hiding a button is not access control.
- **Peer feedback:** enforced in repositories and route handlers, not just the UI. Integration tests must prove a `MEMBER` gets 403/404 for peer feedback. The repository in `server/repositories/peer-feedback.ts` is the only reader of the table: `listPeerFeedbackForInstructor()` returns null unless the caller is an `INSTRUCTOR` on the team, and `listOwnPeerFeedback()` filters by author. Saving feedback sends no Pusher event, so teammates' pages don't learn it was saved.
- **API tokens:** generate with `crypto.randomBytes`, show once, store only a SHA-256 hash. Public API endpoints require `Authorization: Bearer <token>`.
- **GitHub OAuth:** request the minimum scopes needed; the choice and reasoning live in `docs/decisions/`.
- **Database:** only Prisma queries or `$queryRaw` tagged templates. Never build SQL with string concatenation.
- **Database connection:** deployed environments connect over TLS and verify the server certificate against `DATABASE_CA_CERT`, the Supabase root CA ([decision 002](docs/decisions/002-database-hosting.md#connecting-over-tls)). Never turn verification off in code (`rejectUnauthorized: false`, `sslmode=no-verify`).
- **Dependencies and code scanning:** CI runs `npm audit --audit-level=high`, dependency review on PRs (fails on high or critical) and CodeQL. Don't add or upgrade to a package version with a high or critical advisory, and fix CodeQL alerts instead of dismissing them without a reason.
- Never log request bodies that may contain standup text, feedback, or tokens.

### Accessibility requirements

- Target WCAG 2.1 AA.
- Semantic HTML first: real `<button>`, `<nav>`, `<main>`, headings in order.
- Every input has a visible `<label>`. Errors are linked with `aria-describedby`.
- Everything works with the keyboard; focus is always visible.
- Status is never shown by color alone; pair it with an icon and text.
- Text contrast at least 4.5:1 (3:1 for large text).
- Live updates are announced politely (`aria-live="polite"`), never by stealing focus.

---

## Changelog

<!-- Required for HW3: record every meaningful change to these rules and why. -->

| Date | Author | Change | Why |
| --- | --- | --- | --- |
| 2026-10-28 | Ziqi (Odie) Yang, Yunhong Huang | v1: initial rules | Project kickoff |
| 2026-10-28 | Ziqi (Odie) Yang | AI tools may commit and push when the developer explicitly asks, under the developer's own git identity (§3) | Saves a hand-off step; authorship stays accurate because commits still use the developer's identity |
| 2026-10-28 | Ziqi (Odie) Yang | Peer feedback rule (§1) also covers exports | Issue #1 review by Yunhong: AGENTS.md left out exports, so it didn't match PRD rule R7 |
| 2026-10-28 | Yunhong Huang | Pinned tech stack versions from package.json | Issue #3 |
| 2026-10-28 | Ziqi (Odie) Yang | §2 rewritten to match prototype screenshots | Issue #2: rules must describe the real mockups |
| 2026-10-29 | Yunhong Huang | One input shape per function in `src/lib/` (§1 Coding standards) | HW3 experiment, issue #10: both rounds hedged the interface (several calling conventions, aliased result fields, fallback field names), and most uncovered branches in run2 were those fallbacks |
| 2026-10-29 | Yunhong Huang | Red checkpoint for AI tools (§1 Testing strategy; §3 points to it) | HW3 experiment, issue #10: run2 committed its failing tests itself and went on without stopping; 4 of the final 16 tests landed in the `feat` commit |
| 2026-10-29 | Yunhong Huang | Days left defined in §1 Requirement status, PRD R5 and README Counting Rules (same wording) | HW3 experiment, issue #10: the without round failed 2 reference tests by using end − today; run2 got it right only after finding the mockup |
| 2026-10-29 | Yunhong Huang | Lint: `@typescript-eslint/no-non-null-assertion` is an error in `src/` (`eslint.config.mjs`) | Tooling guardrail, not a wording change. HW3 experiment, issue #10: run2 put `nowArg!` in `src/` and lint passed, though §1 allows `!` only in tests |
| 2026-10-29 | Yunhong Huang | Bots are ignored for every activity type (§1, PRD R4, README Counting Rules) | Issue #1 review by Yunhong, deferred until R1–R5 were unfrozen. Not an experiment finding: both rounds already ignored bot reviews |
| 2026-10-29 | Yunhong Huang | Sprint records: one standup file per person under `docs/sprints/sprint-N/standups/` (§3, README) | Matches the repo's actual structure. Not an experiment finding |
| 2026-11-04 | Ziqi (Odie) Yang | Pinned Prisma 7.10.1 in tech stack table (#5) | Issue #5: initial database schema and connection |
| 2026-11-04 | Ziqi (Odie) Yang | Pinned `next-auth` 5.0.0-beta.32, Zod 4.6.7 and `@axe-core/playwright` 4.14.0 in the tech stack table; added `lucide-react` 1.60.0 (#6) | Issue #6: sign-in needs Auth.js, Zod for the test credentials input, icons for the sign-in page and user menu, and an axe check in its E2E spec. Zod and axe were planned for #7 and #17 |
| 2026-11-05 | Ziqi (Odie) Yang | Architecture tree lists the files added in #6 and #7; Key patterns adds the route handler helpers in `server/api-response.ts`; integration tests may mock `server/auth-session.ts` (#7) | Yunhong's review of PR #44: the rules should match the code |
| 2026-11-05 | Yunhong Huang | New code in `src/lib/` takes calendar dates as `'YYYY-MM-DD'` strings, with `src/lib/checks/requirement-status.ts` as the exception; sprint dates mapped to strings in server layer (#8) | Prevents timezone and UTC midnight offset bugs when passing `@db.Date` values into pure business logic |
| 2026-11-06 | Ziqi (Odie) Yang | Commits are counted from `push` events and attributed to the commit author only (§1, PRD R4, README Counting Rules) (#11) | Decision 001 asked #11 to reword R4: the `pull_request` payload has no commit list. PR #49 review: crediting the committer or the pusher gave people commits they didn't write |
| 2026-11-06 | Ziqi (Odie) Yang | Architecture tree lists the standups files added in #9: `lib/standups/`, `repositories/standups.ts` and the `[teamId]/standups/` API route (#9) | Yunhong's review of PR #44: the rules should match the code |
| 2026-11-07 | Yunhong Huang | §4 Security requirements: CI runs npm audit (high), dependency review and CodeQL; don't add packages with high or critical advisories (#17) | Issue #17: security scanning in CI |
| 2026-11-07 | Ziqi (Odie) Yang | Architecture tree lists the dashboard files added in #12: `lib/dashboard/`, the `lib/stats/` and `lib/sprints/` additions, `repositories/activities.ts`, and `TeamNav` and `SprintSelector` in `components/layout/` (#12) | Yunhong's review of PR #44: the rules should match the code |
| 2026-11-07 | Ziqi (Odie) Yang | Pinned `pusher` 5.3.4 and `pusher-js` 8.6.0; E2E runs live updates against a local Soketi container (#12) | Issue #12: live dashboard updates. Soketi speaks the Pusher protocol with fixed test credentials, so E2E needs no real keys or outside network |
| 2026-11-07 | Ziqi (Odie) Yang | Architecture tree lists the live update files added in #12: `lib/realtime/`, `components/realtime/` and `Toast` in `components/ui/` (#12) | Yunhong's review of PR #44: the rules should match the code |
| 2026-11-07 | Yunhong Huang | §1 Testing strategy names the production guard workflow and says CI runs E2E with one worker; CI uses PostgreSQL 17 to match Supabase (#17) | Issue #17: E2E stage in CI and the `E2E_TEST_AUTH` production check |
| 2026-11-08 | Ziqi (Odie) Yang | Architecture tree lists the API token files added in #16: `api/v1/tokens/`, `lib/api-tokens/`, `server/api-tokens.ts`, `repositories/api-tokens.ts`, `components/api-tokens/` and `ConfirmDialog` in `components/ui/` (#16) | Yunhong's review of PR #44: the rules should match the code |
| 2026-11-09 | Ziqi (Odie) Yang | Architecture tree lists the public API files added in #16 (`app/api-docs/`, the summary and standups routes, `lib/api/`, `server/openapi-spec.ts`, `components/api-docs/`); Key patterns: `requireApiTeamRole()` and `parsePaginationQuery()`, tokens only read, routes and `openapi.yaml` change together (#16) | Issue #16: public API v1. The rules should match the code |
| 2026-11-09 | Ziqi (Odie) Yang | Standups: a standup counts in the sprint whose dates contain its day and moves with it when sprint dates change (§1, PRD R2 and US-3, README Counting Rules) (#56) | Issue #56, from Yunhong's review of PR #51: editing sprint dates left standups outside their sprint and allowed two on one day. Standups now belong to a team and a day, not a stored sprint |
| 2026-11-09 | Ziqi (Odie) Yang | §4: user text rejects NUL through `lib/validation/text.ts`, and an invalid id from the URL is treated as unknown; architecture tree lists `lib/validation/`. PRD US-3: sprint names are trimmed and at most 100 characters, sprint dates fall in 2000–2100 (#74) | Issue #74, from the Nov 9 bug audit: a NUL character, a year like 0026 or a very long sprint name passed validation and then returned 500 |
| 2026-11-09 | Ziqi (Odie) Yang | Standups count on their stored day; a form opened on an earlier day is rejected with 409 `STANDUP_DAY_CHANGED`; a sprint ends at the start of the next day minus 1 ms; no requirement status before a sprint starts (§1, PRD R1, R2 and R5, README Counting Rules) (#73) | Issue #73, from the Nov 9 bug audit: a standup saved just after midnight was counted on the next day, a form left open overnight filed under the new day, a DST change at midnight moved sprint ends, and the summary API showed upcoming sprints as at risk |
| 2026-11-11 | Ziqi (Odie) Yang | §4: webhook text (commit messages, PR titles) has NUL removed instead of rejected (#90) | Issue #90, from Yunhong's review of PR #79: a NUL in a commit message or PR title returned 500 on every redelivery, so none of that delivery's activity was counted |
| 2026-11-11 | Ziqi (Odie) Yang | Architecture tree lists `app/api/health/` and `server/health.ts`; §1 Testing strategy: CI enforces unit test coverage for `src/lib/` (90% lines, statements and functions, 85% branches), and integration tests reach a database outage through a client that can't connect, not a mock (#98) | Issue #98, from the Nov 11 audit of main: migrations were applied by hand, nothing kept the Supabase databases awake, and CI never measured coverage |
| 2026-11-11 | Ziqi (Odie) Yang | Tokens also read `GET /teams` (through `requireApiUser()`) and `GET /teams/{teamId}`; every `/api/v1` handler runs through `catchUnexpectedErrors()`, which answers 500 `INTERNAL_ERROR` and logs only the route and error code (§1 Architecture and Key patterns, §4) (#97) | Issue #97, from the Nov 11 audit of main: tokens could read only 3 endpoints, and a route that threw returned Next's default 500 without the error shape |
| 2026-11-11 | Ziqi (Odie) Yang | Key patterns: pages own the sign-in redirect, and the team layout renders the page alone on a 401; architecture tree lists the team navigation pages in `lib/teams/` (#93) | Issue #93, from Yunhong's review of PR #80: the layout's redirect always named the dashboard |
| 2026-11-11 | Ziqi (Odie) Yang | Architecture tree lists `components/review/` and the `lib/export/` files; §2 Review and `ExportButton`: the page's top bar and Review link, the card and export text until #13 and #14, and how N in `sprint-N-summary.md` is chosen for names that aren't "Sprint N" (#15) | Issue #15: instructor view and Markdown export. The rules should match the code |
| 2026-11-11 | Ziqi (Odie) Yang | §2 `StandupForm`: when the day changes while it's open, it keeps the unsent text and its old date until "Load today's form" shows the new date; PRD US-4; architecture tree lists the form state in `lib/standups/` (#91) | Issue #91, from Yunhong's review of PR #81: "Load today's form" reloaded the page and a live refresh after midnight emptied the fields, so unsent text was lost |
| 2026-11-11 | Ziqi (Odie) Yang | §1 Coding standards: date math in `src/lib/` doesn't depend on the host time zone (`getDayStart()` in `lib/sprints/day-start.ts`), and the sprint window, days left and login attribution each have one implementation; Testing strategy: date tests run under several host time zones; architecture tree lists `day-start.ts` (#99) | Issue #99, from the Nov 11 audit of main: with `TZ=Europe/London` the Nuuk calendar test failed, because `TZDate` and `startOfDay()` read the host's offset near DST changes, and `requirement-status.ts` had its own copies of the window, days left and attribution |
| 2026-11-11 | Ziqi (Odie) Yang | Architecture tree lists `lib/database/`; §4 Security requirements: deployed database connections verify the Supabase certificate against `DATABASE_CA_CERT` (#53) | Issue #53: the `PGSSLMODE=no-verify` stopgap encrypted the connection without checking the certificate |
| 2026-11-11 | Ziqi (Odie) Yang | §1 Domain model: `Activity.reviewState` for reviews; §2 `ActivityFeed`: the review wording comes from GitHub's `review.state`, and a review stored without one says "reviewed #N" and still counts (#57) | Issue #57: the feed said "reviewed #N" for every review because the webhook didn't store the state. Reviews stored before the change, or with a state GitHub doesn't document, have none |
| 2026-11-11 | Ziqi (Odie) Yang | Key patterns: a check-then-write takes `lockForWrite()` with its own lock constant per kind of write, and a unique index backs the rule where it can; architecture tree lists `server/write-locks.ts` (#94) | Issue #94, from Yunhong's review of PR #83: all advisory locks shared one 32-bit hash space, nothing in the database kept repo names unique across letter case, and a duplicate that got past the check would have returned 500 |
| 2026-11-11 | Ziqi (Odie) Yang | §1 Domain model: invite links (the lead manages member links; course staff from `COURSE_STAFF_GITHUB_LOGINS` and the team's instructors manage instructor links); Key patterns and §4 name `requireInviteAccess()` and `inviteRoleForbiddenResponse()`; §2 Settings and the Instructor flow; architecture tree lists `server/course-staff.ts` and the `lib/auth/` and `lib/invites/` additions (#116) | Issue #116, decision 006 from #78: a lead could create an instructor link, join their own team as an instructor with a second GitHub account and read peer feedback (PRD R7) |
| 2026-11-11 | Ziqi (Odie) Yang | §2 Retro, Review, Action items panel, Close retro and `ExportButton`: Retro in the team navigation, the states before opening and without a next sprint, the instructor's read-only retro, done checkboxes for carried action items, and the review card and export showing the retro; Key patterns: retro writes take `SPRINT_RETRO_LOCK`; architecture tree lists the retro routes, `lib/retro/`, `repositories/retros.ts` and `server/retro-response.ts` (#13) | Issue #13: retros with voting and action items. The rules should match the code |
| 2026-11-11 | Ziqi (Odie) Yang | Commits count once per author, author date and full message, and commits GitHub makes on the default branch (committer `web-flow`) don't count (§1, PRD R4, README Counting Rules); architecture tree: `lib/github/` builds the commit key (#114) | Decision 004 from the Nov 9 audit (#78): a feature commit and its rebased copy on `main` counted twice, and 42 of Ziqi's Sprint 2 commits were merge commits GitHub's merge button made |
| 2026-11-11 | Ziqi (Odie) Yang | §4 Webhooks: each team has its own webhook secret; the route finds the team by repository before verifying with that team's secret; `GITHUB_WEBHOOK_SECRET` is only a transition fallback for teams created before #115; §2 Settings: the masked secret with "Copy" and "Rotate secret"; architecture tree lists `server/webhook-secrets.ts` and the `[teamId]/webhook-secret/` route (#115) | Issue #115, decision 005 from #78: anyone with the one server-wide secret could sign a delivery that named another team's repository, and rotating it broke every team's webhook at once |
| 2026-11-11 | Ziqi (Odie) Yang | §1 Peer feedback: one entry per author, teammate and sprint while the retro is open, under `SPRINT_RETRO_LOCK`; an author reads back only their own entries; the instructor list answers 404 to everyone else (PRD R7 and US-9, README). §4 Peer feedback: the repository is the only reader and sends no Pusher event. §2 Retro, Review, `PeerFeedbackForm` and `ExportButton`: the form's states, the review card's entries and the instructor export's feedback section. Architecture tree lists the peer feedback routes, `lib/peer-feedback/`, `repositories/peer-feedback.ts` and `server/peer-feedback-response.ts` (#14) | Issue #14: private peer feedback for instructors. The form says "You can edit it until the retro closes", which needs the author's own text, so R7 now names that one exception |
| 2026-11-11 | Ziqi (Odie) Yang | §1 Repository connection: a repository is pending until a `ping` signed with the team's own secret verifies the team, only a verified team's deliveries count, and names match ignoring case only, never as a LIKE pattern; §2 Settings: "Waiting for GitHub's ping", then "Connected"; §2 Onboarding flow and §4 Webhooks: pending teams' secrets are tried for a ping, the server-wide secret never verifies one; architecture tree: the webhook route, `lib/github/` (`findSigningTeamId`) and `tests/integration/migrations/` (#117) | Issue #117, decision 007 from #78: the first team to claim a repository got it, so another team could lock the real one out and receive its deliveries |
| 2026-12-14 | Ziqi (Odie) Yang | §1 Red checkpoint step 3: the developer makes the `test(...)` commit or explicitly asks the AI to, matching §3 and CLAUDE.md step 3 | HW3 report §5: §1 said "Don't run `git commit`" while §3 and CLAUDE.md let the developer ask, so the rules disagreed on AI commits |
| 2026-12-23 | Ziqi (Odie) Yang | Tech stack table: Next.js 16.4 → 16.5 (16.5.3, with `eslint-config-next`) | npm audit: `next` 16.4.3 had moderate advisories fixed in 16.5.3, and `next dev` stopped at start to report them |
| 2027-01-02 | Ziqi (Odie) Yang | §1 Domain model: Attribution, activity counts for the GitHub account that did it, by numeric id, and by login only when no id was stored (PRD R4, README Counting Rules, decision 009) | Activity was matched by login only: a member who renamed their GitHub account lost everything from before, and a teammate who took the old login got it |
