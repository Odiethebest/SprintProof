import { beforeEach, describe, expect, it } from "vitest";
import { computeRequirementStatus } from "@/lib/checks/requirement-status";
import { buildActivityFeed } from "@/lib/dashboard/activity-feed";
import {
  attributeActivities,
  type ActivityRecord,
  type MemberLogin,
} from "@/lib/stats/attribute-activities";
import { buildSprintSummary } from "@/lib/stats/sprint-summary";
import {
  createActivity,
  createActivityRecord,
  createMember,
  createTeamMember,
  resetActivitySeq,
  resetMemberSeq,
} from "../../factories";

const timeZone = "America/Los_Angeles";
const sprint = { startDate: "2026-10-29", endDate: "2026-11-04" };
const NOV_3_NOON = new Date("2026-11-03T20:00:00Z");

// Who each activity counts for, in order. Empty when it counts for nobody.
function creditedTo(members: MemberLogin[], activities: ActivityRecord[]) {
  return attributeActivities({ sprint, timeZone, members, activities }).map(
    ({ userId }) => userId
  );
}

// Decision 009: GitHub's numeric user id decides whose activity it is. The
// login decides only for an activity stored without an id.
describe("attributeActivities", () => {
  beforeEach(() => {
    resetMemberSeq();
    resetActivitySeq();
  });

  it("credits a member for activity from before they renamed their GitHub account", () => {
    // Arrange: account 2002 was "bob" and is now "bob-new"
    const member = createMember({
      userId: "user-bob",
      githubId: "2002",
      githubLogin: "bob-new",
    });
    const activity = createActivityRecord({
      actorLogin: "bob",
      actorGithubId: "2002",
    });

    // Act and assert
    expect(creditedTo([member], [activity])).toEqual(["user-bob"]);
  });

  it("credits a member whose stored login is out of date or was freed", () => {
    // Arrange: they renamed and haven't signed in since
    const outOfDate = createMember({
      userId: "user-1",
      githubId: "2001",
      githubLogin: "old-name",
    });
    const freed = createMember({
      userId: "user-2",
      githubId: "2002",
      githubLogin: null,
    });
    const activities = [
      createActivityRecord({ actorLogin: "new-name", actorGithubId: "2001" }),
      createActivityRecord({ actorLogin: "other", actorGithubId: "2002" }),
    ];

    // Act and assert
    expect(creditedTo([outOfDate, freed], activities)).toEqual([
      "user-1",
      "user-2",
    ]);
  });

  it("doesn't credit whoever took a login for its previous owner's activity", () => {
    // Arrange: "bob" was account 2002; account 3003 registered the name later
    const newOwner = createMember({
      userId: "user-new-bob",
      githubId: "3003",
      githubLogin: "bob",
    });
    const previousOwner = createMember({
      userId: "user-old-bob",
      githubId: "2002",
      githubLogin: "bob-new",
    });
    const activity = createActivityRecord({
      actorLogin: "bob",
      actorGithubId: "2002",
    });

    // Act and assert: with the previous owner on the team, and without
    expect(creditedTo([newOwner, previousOwner], [activity])).toEqual([
      "user-old-bob",
    ]);
    expect(creditedTo([newOwner], [activity])).toEqual([]);
  });

  it("falls back to the login, ignoring case, for activity stored without an id", () => {
    // Arrange
    const member = createMember({
      userId: "user-bob",
      githubId: "2002",
      githubLogin: "Bob",
    });
    const activity = createActivityRecord({
      actorLogin: "bOB",
      actorGithubId: null,
    });

    // Act and assert
    expect(creditedTo([member], [activity])).toEqual(["user-bob"]);
  });

  it("ignores a bot even when its id is known", () => {
    // Arrange
    const member = createMember({ userId: "user-1", githubId: "4004" });
    const activity = createActivityRecord({
      actorLogin: "renovate[bot]",
      actorGithubId: "4004",
    });

    // Act and assert
    expect(creditedTo([member], [activity])).toEqual([]);
  });
});

describe("counts after a GitHub rename", () => {
  const renamedBob = { userId: "user-bob", githubId: "2002" };

  beforeEach(() => {
    resetMemberSeq();
    resetActivitySeq();
  });

  it("counts reviews of one PR under the old and the new login as one", () => {
    // Arrange
    const review = {
      type: "REVIEW",
      prNumber: 12,
      prAuthorLogin: "alice",
      actorGithubId: "2002",
    } as const;

    // Act
    const [status] = computeRequirementStatus({
      sprint: {
        id: "sprint-1",
        startDate: new Date("2026-10-29T00:00:00.000Z"),
        endDate: new Date("2026-11-04T00:00:00.000Z"),
        timezone: timeZone,
        standupsPerPerson: 1,
        reviewsPerPerson: 2,
      },
      members: [createMember({ ...renamedBob, githubLogin: "bob-new" })],
      standups: [],
      activities: [
        createActivity({ ...review, actorLogin: "bob" }),
        createActivity({ ...review, actorLogin: "bob-new" }),
      ],
      now: NOV_3_NOON,
    });

    // Assert
    expect(status.reviews.count).toBe(1);
  });

  it("keeps commits, PRs and reviews in the sprint summary and doesn't return the id", () => {
    // Arrange
    const work = { actorLogin: "bob", actorGithubId: "2002" };

    // Act
    const summary = buildSprintSummary({
      sprint: {
        id: "sprint-1",
        name: "Sprint 1",
        ...sprint,
        standupsPerPerson: 1,
        reviewsPerPerson: 1,
      },
      timeZone,
      members: [createTeamMember({ ...renamedBob, githubLogin: "bob-new" })],
      standups: [],
      activities: [
        createActivityRecord(work),
        createActivityRecord({
          ...work,
          type: "PR_OPENED",
          prNumber: 7,
          prAuthorLogin: "bob",
          sha: null,
        }),
        createActivityRecord({
          ...work,
          type: "REVIEW",
          prNumber: 12,
          prAuthorLogin: "alice",
          sha: null,
        }),
      ],
      now: NOV_3_NOON,
    });

    // Assert
    expect(summary.members[0]).toMatchObject({
      githubLogin: "bob-new",
      commits: 1,
      pullRequests: 1,
      reviews: { count: 1, status: "MET" },
    });
    expect(summary.members[0]).not.toHaveProperty("githubId");
  });

  it("keeps the activity in the dashboard feed", () => {
    // Act
    const feed = buildActivityFeed({
      sprint,
      timeZone,
      members: [createMember({ ...renamedBob, githubLogin: "bob-new" })],
      standups: [],
      activities: [
        createActivityRecord({
          type: "REVIEW",
          actorLogin: "bob",
          actorGithubId: "2002",
          prNumber: 12,
          prAuthorLogin: "alice",
          sha: null,
        }),
      ],
    });

    // Assert
    expect(feed).toMatchObject([{ kind: "REVIEW", userId: "user-bob" }]);
  });
});
