-- Decision 009: activity belongs to a GitHub account, not to its login, which
-- its owner can rename and someone else can then take. Additive: the app from
-- before this migration ignores the column and keeps working. Null means
-- GitHub sent no id, and the activity counts by its login as before.

-- AlterTable
ALTER TABLE "activities" ADD COLUMN "actor_github_id" TEXT;

-- Activity stored until now only has a login. It counts for the team member
-- who has that login today, so store that member's id: counts don't change
-- now, and they survive that member's next rename. Logins compare ignoring
-- case. Rows stay null when no member of the team has the login, or when two
-- members' stored logins differ only in case, since one of them is out of
-- date. Running this statement again only fills rows that are still null.
UPDATE "activities"
SET "actor_github_id" = "members"."github_id"
FROM (
  SELECT
    "memberships"."team_id",
    lower("users"."github_login") AS "login",
    min("users"."github_id") AS "github_id"
  FROM "memberships"
  JOIN "users" ON "users"."id" = "memberships"."user_id"
  WHERE "users"."github_login" IS NOT NULL
  GROUP BY "memberships"."team_id", lower("users"."github_login")
  HAVING count(*) = 1
) AS "members"
WHERE "activities"."actor_github_id" IS NULL
  AND "activities"."team_id" = "members"."team_id"
  AND lower("activities"."actor_login") = "members"."login";
