# 009. Attribute activity by GitHub's user id, not the login

**Date:** 2027-01-02 · **Status:** Accepted · **Issue:** none yet
**Deciders:** Ziqi (Odie) Yang

## Context
`activities` stored only `actor_login`, and counts matched it with `users.github_login`. GitHub lets people rename their account, and the old login is then free for anyone. Signing in updates `users.github_login`, so:
- a member who renames and signs in again loses every commit, PR and review from before: a met review requirement turns into "Missed";
- a teammate who takes the old login gets that activity.

`users.github_id` already holds GitHub's numeric id, which never changes.

What the payloads carry: `pull_request` and `pull_request_review` have the id of every account. `push` names a commit's author by `username` only; the one account with an id is `sender`, who pushed.

## Options considered
1. **Store the actor's GitHub id with the activity, and match by it.** Pros: right after a rename and after a login is reused; works before the member signs in again. Cons: a migration, and commits pushed by someone else have no id.
2. **Rewrite `actor_login` when a member signs in with a new login.** Pros: no new column. Cons: changes stored facts, and a login someone else took in between mixes two people's rows for good.
3. **Look the id up through the GitHub API.** Cons: needs a call in the webhook route and, for private data, scopes decision 001 rejected.

## Decision
Option 1. `activities.actor_github_id` holds the id as text, like `users.github_id`. `attributeActivities()` is the only place that matches, so the dashboard, the review page, its export and the public API agree:
- with an id, the member with that `github_id` gets the activity, and nobody does when no member has it, whatever the login says;
- without one, the login decides, ignoring case, as before.

A commit gets the sender's id only when its author's login is the sender's. For other authors the id stays null. Looking it up in `users` by login was left out: a stored login can be out of date, and storing a wrong id would be permanent.

Comparing a review's author with the PR's author stays by login: both come from one payload, so they're from the same moment.

## Consequences
- **Stored activity.** The migration gives each row without an id the id of the team member who has its login now, in the same team. Counts don't change when it runs. Rows whose login no member has, or two members have in different letter case, stay null.
- **Commits first pushed by someone else** (a teammate pushing your branch) have no id, so they still drop out after a rename, and still go to a teammate who takes the old login.
- **Members who renamed before the migration** aren't repaired: nothing stored says which old login was theirs. Someone with database access who knows it can run, for that team:
  ```sql
  UPDATE activities
  SET actor_github_id = '<the member''s users.github_id>'
  WHERE team_id = '<team id>'
    AND lower(actor_login) = lower('<old login>')
    AND actor_github_id IS NULL;
  ```
  If a teammate already has the old login, the migration gave them these rows, so check `actor_github_id` first.
- **Deploying.** The column is additive and the previous version of the app ignores it, so the migration goes first. The new version can't store or count activity until the column exists: deliveries in between get 500 and have to be redelivered by hand. Rows the previous version stores after the migration have no id and count by login; running the migration's `UPDATE` again fills them in.
