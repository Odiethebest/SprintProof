import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import {
  insertActivity,
  insertMembership,
  insertTeam,
  insertUser,
} from "../../factories/db";
import { clearDatabase } from "../setup/test-setup";

// Decision 009: activity stored before the migration only has a login. The
// migration adds the id of the team member who has that login now, so those
// rows survive that member's next rename.
const MIGRATION_PATH = path.resolve(
  process.cwd(),
  "prisma/migrations/20270102090000_add_activity_actor_github_id/migration.sql"
);

const UNDO_MIGRATION = `ALTER TABLE "activities" DROP COLUMN "actor_github_id"`;

// The migration's statements, without its comments.
function readMigrationStatements(): string[] {
  return fs
    .readFileSync(MIGRATION_PATH, "utf8")
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("--"))
    .join("\n")
    .split(/;\s*(?:\n|$)/)
    .map((statement) => statement.trim())
    .filter((statement) => statement !== "");
}

class RollBack extends Error {}

// Runs the migration on the activities stored now, as if they were stored
// before it, and returns each one's actor_github_id afterwards. Everything is
// rolled back, so the test database keeps its schema.
async function migrateStoredActivities(): Promise<Map<string, string | null>> {
  let ids = new Map<string, string | null>();
  try {
    await db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(UNDO_MIGRATION);
      for (const statement of readMigrationStatements()) {
        await tx.$executeRawUnsafe(statement);
      }
      const rows = await tx.$queryRaw<
        { id: string; actorGithubId: string | null }[]
      >`SELECT "id", "actor_github_id" AS "actorGithubId" FROM "activities"`;
      ids = new Map(rows.map((row) => [row.id, row.actorGithubId]));
      throw new RollBack();
    });
  } catch (error) {
    if (!(error instanceof RollBack)) {
      throw error;
    }
  }
  return ids;
}

function insertReview(teamId: string, actorLogin: string) {
  return insertActivity({
    teamId,
    type: "REVIEW",
    actorLogin,
    prNumber: 1,
    prAuthorLogin: "alice",
  });
}

async function insertMember(
  teamId: string,
  user: { githubId: string; githubLogin: string | null }
) {
  const { id } = await insertUser(user);
  await insertMembership({ userId: id, teamId, role: "MEMBER" });
}

describe("migration 20270102090000_add_activity_actor_github_id", () => {
  beforeEach(clearDatabase);

  it("gives stored activity the id of the team member with that login, ignoring case", async () => {
    // Arrange
    const team = await insertTeam();
    await insertMember(team.id, { githubId: "2002", githubLogin: "Bob" });
    const review = await insertReview(team.id, "bob");
    const commit = await insertActivity({
      teamId: team.id,
      type: "COMMIT",
      actorLogin: "BOB",
      sha: "b1",
    });

    // Act
    const ids = await migrateStoredActivities();

    // Assert
    expect(ids.get(review.id)).toBe("2002");
    expect(ids.get(commit.id)).toBe("2002");
  });

  it("keeps activity from a login no team member has without an id", async () => {
    // Arrange: "carol" has an account but isn't on this team, so nothing shows
    // that the login was hers when the activity happened
    const team = await insertTeam();
    await insertMember(team.id, { githubId: "2002", githubLogin: "bob" });
    await insertUser({ githubId: "3003", githubLogin: "carol" });
    const unmapped = await insertReview(team.id, "stranger");
    const outsider = await insertReview(team.id, "carol");

    // Act
    const ids = await migrateStoredActivities();

    // Assert
    expect(ids.size).toBe(2);
    expect(ids.get(unmapped.id)).toBeNull();
    expect(ids.get(outsider.id)).toBeNull();
  });

  it("doesn't guess when two members' logins differ only in case", async () => {
    // Arrange: one of the two stored logins must be out of date
    const team = await insertTeam();
    await insertMember(team.id, { githubId: "2002", githubLogin: "bob" });
    await insertMember(team.id, { githubId: "3003", githubLogin: "BOB" });
    const review = await insertReview(team.id, "bob");

    // Act
    const ids = await migrateStoredActivities();

    // Assert
    expect(ids.size).toBe(1);
    expect(ids.get(review.id)).toBeNull();
  });

  it("runs on a database without activity", async () => {
    // Act
    const ids = await migrateStoredActivities();

    // Assert
    expect(ids.size).toBe(0);
  });
});
