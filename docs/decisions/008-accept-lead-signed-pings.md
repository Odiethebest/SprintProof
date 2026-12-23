# 008. Accept that a lead can sign their own team's deliveries

**Date:** 2026-12-23 · **Status:** Accepted · **Issue:** #131
**Deciders:** Ziqi (Odie) Yang

## Context
Decision 007 (#117) counts a repository connection only after a `ping` signed with the team's own webhook secret. The signature proves that the sender knows the secret, and the team's lead does: Settings shows it so they can paste it into GitHub. GitHub's repository ids are public. So a lead who creates a team for someone else's repository can sign a ping for it and get verified before the real team does (007, "Known limit").

What that squatter gets:
- **The real team can't connect.** Creating a team for that repository returns 409 `REPO_ALREADY_CONNECTED`, in any letter case.
- **None of the real repository's activity.** GitHub signs each delivery with the secret that a repository admin pasted into the webhook, which is never the squatter's, and a team created after #115 doesn't accept the server-wide secret.
- **Deliveries they sign themselves count for their own team.** That isn't new: any lead can already sign deliveries for their own team's repository, because the webhook route trusts the signature alone. Nothing checks a delivery against GitHub's API or its source address.

So the harm to another team is a lockout, not read or changed activity. The root cause, that the lead holds the secret, also lets a lead invent activity for their own team.

Constraints: SprintProof serves one course, where the instructor knows each team and its repository. Decision 001 requests no OAuth scopes and stores no GitHub tokens.

## Options considered
1. **Accept a verifying ping only from GitHub's webhook addresses** (the `hooks` ranges at `https://api.github.com/meta`). Pros: no OAuth scope; only an admin of a repository can make GitHub send a ping naming it; checked on every delivery, it would also stop a lead from signing their own team's activity. Cons: GitHub changes the ranges, so the route needs a cached copy it refreshes; it has to match IPv4 and IPv6 ranges; the client address has to come from a header Vercel sets, not one the client controls; local runs and the E2E suite deliver from localhost, so it needs a test-only switch that the production guard keeps off, like `E2E_TEST_AUTH`. Several points of work, not one.
2. **Check the creator's access through the GitHub API when the team is created** (007, option 2). Pros: direct proof of access. Cons: private repositories need the `repo` scope and a stored token, which decision 001 rejected; access can change after the check; it doesn't stop a lead from signing their own team's deliveries.
3. **Accept the limit, document it, and say how to undo a squatted claim.** Pros: no code. Cons: a deliberate squatter locks the real team out until someone with database access undoes it.

## Decision
Option 3. The webhook route keeps trusting the signature alone. In a one-course deployment a squatter can lock a team out of its repository but can't read or change that team's activity, the lockout is undone by hand (below), and the commits, PRs and reviews behind every count are on GitHub for the instructor to check.

## Consequences
- **Undoing a squatted claim.** The real lead sees "Another team already connected this repo." when they create their team. Someone with access to the production database clears the squatter's claim, which makes that team pending again:
  ```sql
  UPDATE teams
  SET repo_verified_at = NULL, repo_id = NULL
  WHERE lower(repo_full_name) = lower('owner/name')
    AND repo_verified_at IS NOT NULL;
  ```
  The real lead then creates their team and adds the webhook, and GitHub's ping verifies it. Once it's verified, the squatter's pings get 409. If the squatter signs another ping first, clear it again.
- **Counts are only as trustworthy as the team's lead.** A lead can sign deliveries that add commits, PRs or reviews to their own team. An instructor who grades on the counts should compare them with the repository on GitHub.
- **No follow-up issue.** The rule doesn't change. 007's "Known limit" points here, and the README's paragraph on connecting a repository says it in one sentence.
- **Revisit** if SprintProof serves more than one course, or teams whose instructor doesn't know them, or if counts are used without checking GitHub. Decision 001's option 4, a GitHub App, fixes both problems at the root: installing the app on a repository needs admin access, and GitHub signs its deliveries with the app's secret, which no lead sees. Option 1 here is the smaller step if the app is too much.
