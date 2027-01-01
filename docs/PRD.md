# SprintProof — Product Requirements Document

**Version:** 1.0 · **Date:** 2026-10-28 · **Authors:** Ziqi (Odie) Yang, Yunhong Huang
**Status:** Approved for Sprint 1 · **Tracking:** GitHub Issues #1–#17, milestones "Sprint 1" and "Sprint 2"

---

## 1. Summary

SprintProof is an async Scrum log and contribution tracker for student software teams. Teams record standups, sprint planning and retros in one place; GitHub activity (commits, PRs, reviews) flows in automatically through webhooks; a live dashboard shows each member's progress against the course's requirements; instructors get a read-only summary and a one-click Markdown export.

## 2. Problem

Project courses require visible Scrum evidence: a minimum number of standups per sprint, a minimum number of PR reviews per partner, retrospectives with partner feedback, and balanced contributions. Today that evidence lives in scattered Slack threads and is reconstructed the night before the deadline. By then it is too late to notice that someone is one standup short or has reviewed only one PR. GitHub holds the activity data, but nobody counts it per person per sprint, so instructors end up guessing who did what.

## 3. Goals and non-goals

### Goals

- G1. Make recording standups, planning and retros faster than posting in Slack.
- G2. Show every member, at any time, which course requirements they have met for the current sprint.
- G3. Reflect GitHub activity on the dashboard within seconds, without manual entry.
- G4. Let an instructor understand a team's sprint in under a minute, from one page or one exported file.

### Non-goals

- Task or issue management. Tasks stay in GitHub Issues; SprintProof never adds a task board.
- Ranking or scoring people. SprintProof shows counts and requirement status, never a "contribution score" or leaderboard.
- Grading. Instructors make grading decisions; SprintProof only presents evidence.

## 4. Users and roles

| Role | Who | Can do |
| --- | --- | --- |
| `MEMBER` | A student on the team | Submit standups, add retro items and votes, submit private peer feedback, view the team dashboard |
| `LEAD` | The student who created the team | Everything a member can, plus: connect the repo, create sprints and set requirements, invite members, open and close retros, export (without peer feedback) |
| `INSTRUCTOR` | TA or professor | Read-only access to everything, including peer feedback; export the full summary; create and revoke the team's instructor invite links |

**Personas**

- **Maya (member)** works 20 hours a week alongside classes. She forgets to post standups and only realizes it when the sprint is over.
- **Leo (lead)** sets up the team and wants the requirements visible so he doesn't have to nag his partner.
- **Priya (TA)** grades a dozen teams and needs a clear, trustworthy summary instead of a Slack archive.

## 5. User stories and acceptance criteria

Each story maps to a GitHub Issue. The issue holds the detailed, testable checklist; this section is the summary.

### Epic A — Access and teams

**US-1. Sign in with GitHub** · Issue #6
As someone tired of new accounts, I want to sign in with GitHub, so my activity shows up without creating another login.
- Single "Sign in with GitHub" button; no passwords.
- First sign-in creates a user with GitHub id, login, name and avatar.
- Signed-out visitors to any team page are redirected to sign-in.

**US-2. Create a team and invite people** · Issues #7, #117
As a team lead, I want to create a team linked to our GitHub repo and invite my partner, and have our TA join as an instructor, so everyone lands in the right place with the right role.
- Creator becomes `LEAD`; team stores repo (`owner/name`) and timezone (default `America/Los_Angeles`).
- The team's repository is pending until GitHub's ping verifies it (US-6). Pending claims don't block anyone: two teams can have the same repository pending. Once a team is verified for a repository, creating a team for it, in any letter case, returns 409 `REPO_ALREADY_CONNECTED` (decision 007).
- Separate member and instructor invite links; links expire after 7 days and can be revoked.
- The lead creates and revokes member links. Instructor links come only from course staff (the GitHub logins in `COURSE_STAFF_GITHUB_LOGINS`, who don't have to be on the team) or from the team's instructors, who also revoke them. The lead's Settings says that instructor links come from course staff (decision 006, #116).
- Opening a valid link adds the right role; opening it twice never duplicates membership.

### Epic B — Sprints and standups

**US-3. Plan sprints with requirements** · Issue #8
As a team lead, I want to create sprints with dates and the course's requirements, so the checks match our syllabus.
- Sprint has name, start date, end date, standups per person (default 3), PR reviews per person (default 5). The name is trimmed and at most 100 characters, like a team name; dates fall in the years 2000–2100 (#74).
- Sprints in one team cannot overlap; end date is on or after start date.
- The current sprint is the one containing today in the team's timezone.
- Changing a sprint's dates moves standups with their days: each standup shows and counts in the sprint whose dates contain it (#56).

**US-4. Post an async standup** · Issue #9
As someone who forgets standups, I want a quick three-question check-in that files itself under the right sprint, so the record builds on its own.
- Yesterday and Today required, Blockers optional.
- One standup per person per day; submitting again the same day updates it.
- A form left open past midnight doesn't file under the new day; it says the day changed and offers today's form, which keeps the text not sent yet (#73, #91).
- Standups are listed by day, newest first, visible to the whole team.

### Epic C — Contribution tracking

**US-5. See what's missing** · Issue #10
As someone who hates deadline surprises, I want the app to tell me which requirements I've met and what's left, so I can fix gaps in time.
- For each member and requirement: count, required number, and status (`MET`, `ON_TRACK`, `AT_RISK`, `MISSED`) following the rules in section 6.
- Copy is neutral and specific ("3 more PR reviews"), never judgmental.

**US-6. Track GitHub activity automatically** · Issues #11, #115, #117
As a team member, I want our commits, PRs and reviews recorded automatically, so nobody types activity in by hand.
- Webhook endpoint accepts `push`, `pull_request` and `pull_request_review` events.
- Each team has its own webhook secret, generated when the team is created. A delivery is verified with the secret of the team whose repository it names; one with an invalid signature, or signed with another team's secret, is rejected (decision 005).
- A team's repository counts as connected only after GitHub delivers a `ping` signed with that team's own secret; that ping verifies the team and stores the repository id. Until then Settings shows "Waiting for GitHub's ping", and after it "Connected". When several teams have one repository pending, the ping verifies the team whose secret signed it. Activity is stored only for the verified team; deliveries for a repository no team is verified for are handled as for one no team has (decision 007).
- The lead sees the secret in Settings, masked to its last 4 characters, with "Copy" and "Rotate secret" (after a confirmation). Other roles never see it, and no API response or log contains it.
- Teams created before #115 keep accepting the server-wide secret until GitHub sends a delivery signed with their own, so connected repositories keep working through the change.
- Redelivered events are stored once.

**US-7. Watch progress live** · Issue #12
As someone who never knows if we're on track, I want a dashboard that updates the moment something happens, so I can see where we stand anytime.
- Dashboard shows sprint dates, days left, per-member counts and requirement status.
- A new standup or GitHub event appears for teammates within 5 seconds without reloading.
- Updates are announced to screen readers politely.

### Epic D — Retrospectives

**US-8. Run a retro that leads somewhere** · Issue #13
As someone who wants retros to change something, I want to vote on what to improve and have the top items become next sprint's action items, so retros don't just get forgotten.
- The lead opens a retro for a sprint; members add items to two columns, "Went well" and "To improve".
- Each member has 3 votes per retro, max 1 per item. Voting again on an item takes the vote back, and the page shows how many votes are left.
- When the lead closes the retro, the top 3 "To improve" items become action items on the sprint that starts next, which has to exist first. After that, the retro's items and votes don't change.
- The next sprint's retro lists those action items with a done checkbox.

**US-9. Give honest partner feedback** · Issue #14
As someone in a team of two, I want to leave partner feedback that only the instructor sees, so I can be honest without making things awkward.
- One feedback entry per teammate per sprint, written in the retro while it's open and editable until it closes.
- The form is labeled "Visible to instructors only". It shows the author what they wrote, so they can edit it, and nothing a teammate wrote.
- Only `INSTRUCTOR` users can read it — enforced on the server, not just hidden in the UI. Leads, members and other teams' instructors get 404 from the feedback API.
- Instructors see it on the review page and in their export; a lead's page and export never contain it.

### Epic E — Instructors and integrations

**US-10. Review and export a sprint** · Issue #15
As a TA grading a dozen teams, I want a read-only sprint summary with one-click Markdown export, so I can see the whole story without digging through Slack.
- Read-only page with dashboard, standups, retro and peer feedback; no edit controls.
- Export downloads `sprint-N-summary.md`.

**US-11. Use our data elsewhere** · Issue #16
As someone who builds my own tools, I want a documented API for our sprint data, so I can use it outside the app.
- Personal API tokens, shown once, revocable.
- Versioned REST endpoints under `/api/v1`, documented in `docs/api/openapi.yaml` with Swagger UI.

### Platform work (no user story)

| Issue | Work |
| --- | --- |
| #1 | This PRD |
| #2 | UI mockups and `DESIGN.md` |
| #3 | Next.js scaffold with Vitest and Playwright |
| #4 | CI pipeline and Vercel deployments |
| #5 | Prisma schema and database setup |
| #17 | E2E suite, security scanning and environment management |

## 6. Business rules

These rules are the source of truth for `src/lib/` and are mirrored in `AGENTS.md` §1.

- **R1. Timezone.** Timestamps are stored in UTC. Sprint boundaries are computed in the team's timezone. A sprint runs from 00:00 on its start date through 23:59:59.999 on its end date, inclusive. The end is computed as the start of the next day minus 1 ms, so it stays right in timezones where a DST change skips midnight.
- **R2. Standups.** At most one standup counts per person per calendar day in the team's timezone. A standup counts on its stored day, never by when it was saved. A form opened on an earlier day doesn't file under today: the API rejects it (409 `STANDUP_DAY_CHANGED`) and the form offers today's form. A standup counts in the sprint whose dates contain its day, so it moves with its day when sprint dates change; one on a day outside every sprint is kept but not counted.
- **R3. Reviews.** A review counts when a member submits a review (approved, changes requested, or commented) on a PR authored by someone else. Count distinct PRs per reviewer. Reviews on your own PR never count.
- **R4. Commits.** Count commits from `push` events on any branch, so commits on a feature branch are recorded before a merge or squash can hide them (decision 001). Deduplicate by SHA, and count a commit once per author, author date and full message, so the copy a rebase, an amend or a force-push makes under a new SHA doesn't count again. Commits GitHub itself makes on the repository's default branch (committer `web-flow`: merge commits and the copies "Rebase and merge" and "Squash and merge" make) don't count, because the PR's own commits already counted from its branch; one GitHub makes on another branch, such as "Update branch" on a PR, counts (decision 004). Attribute to the commit author's GitHub account, never the committer or the pusher; skip commits whose author isn't linked to a GitHub account. Commits from fork PRs and commits pushed before the webhook was connected aren't counted. Bots (logins ending in `[bot]`) are ignored for every activity type, not only commits. Activity of every type counts for the team member whose GitHub account did it, matched by GitHub's numeric user id, so it stays theirs after they rename their account and never moves to whoever takes the old login. Only activity stored without an id is matched by login, ignoring case: a commit someone other than its author pushed first (a push names a commit's author by login only), and activity from before ids were stored (decision 009).
- **R5. Requirement status.**
  - `MET`: count ≥ required
  - `ON_TRACK`: not met, sprint running, more than 2 days left
  - `AT_RISK`: not met, sprint running, 2 or fewer days left
  - `MISSED`: not met, sprint ended
  - No status before the sprint starts: the sprint summary API returns `null` for an upcoming sprint.
  - Days left = the sprint's end date minus today's date, both in the team timezone, plus 1 (today counts). With a Nov 4 end: Nov 2 has 3 days left (`ON_TRACK`), Nov 3 has 2 (`AT_RISK`), Nov 4 has 1 (`AT_RISK`).
- **R6. Retro votes.** 3 votes per member per retro, max 1 per item. The top 3 "To improve" items by votes (ties broken by earliest created) become action items for the next sprint.
- **R7. Peer feedback visibility.** Readable only by `INSTRUCTOR`. Never returned to `LEAD` or `MEMBER` in any page, API response or export, except that an author sees their own entries in the retro form to edit them until the retro closes (#14). No one on the team reads an entry they didn't write. Only course staff and the team's instructors can create instructor invite links, so a lead can't join their own team as an instructor with a second GitHub account (decision 006, #116).

## 7. Screens

Detailed layout and component behavior are in `AGENTS.md` §2, visual tokens in [`DESIGN.md`](../DESIGN.md), and mockup screenshots in [`docs/design/`](design/).

1. Sign-in
2. Team dashboard
3. Standup check-in and history
4. Sprint planning and retro
5. Instructor review page
6. Settings (repo connection, requirements, members and invites, API tokens)

## 8. Non-functional requirements

- **Performance:** dashboard first load under 2 seconds on a typical connection; live updates within 5 seconds of the triggering event.
- **Security:** webhook signatures verified; server-side authorization on every request; API tokens stored hashed; no secrets in the client or the repo.
- **Accessibility:** WCAG 2.1 AA; status never shown by color alone; full keyboard support.
- **Responsiveness:** usable from 360 px wide phones to desktop.
- **Reliability:** webhook handling is idempotent; a missed live update never leaves the page wrong after a refresh.

## 9. Release plan

| Sprint | Dates | Goal |
| --- | --- | --- |
| Sprint 1 | Oct 29 – Nov 4, 2026 | A team can sign in, set up sprints, post standups, and see requirement status computed correctly (#1–#10) |
| Sprint 2 | Nov 5 – Nov 11, 2026 | GitHub activity flows in live; retros, peer feedback, instructor view, export, public API, full E2E and security in CI (#11–#17) |
| Submission | Nov 12, 2026 | Production deployment, documentation, demo video |

## 10. Success measures

- Our own team runs P2 entirely on SprintProof: every standup and retro in `docs/sprints/` is exported from the app.
- A GitHub review shows up on the dashboard within 5 seconds in the demo.
- An instructor can answer "did each partner meet the standup and review requirements?" from one page.

## 11. Out of scope

Task boards, chat, notifications by email or push, grading, contribution scores or rankings, support for GitLab or Bitbucket, multi-course instructor dashboards (stretch goal only).

## 12. Open questions

- **OAuth scope:** reading private repos needs the broad `repo` scope; a GitHub App would allow finer read-only permissions but takes more setup. Decision to be recorded in `docs/decisions/001-github-oauth-scopes.md` (issue #6).
- **Webhook setup:** manual setup with instructions (planned) versus automatic creation through the API (stretch).
- **Unmapped activity:** how to show activity from GitHub logins that aren't team members (planned: store it, exclude it from counts, list it in settings).
