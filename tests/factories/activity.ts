import type { Activity } from "@/lib/checks/requirement-status";
import type { MappedActivity } from "@/lib/github/webhook-events";
import type { ActivityRecord } from "@/lib/stats/member-activity";

let activitySeq = 1;

export function resetActivitySeq(): void {
  activitySeq = 1;
}

export function createActivity(overrides: Partial<Activity> = {}): Activity {
  const id = activitySeq++;
  return {
    id: `activity-${id}`,
    type: "REVIEW",
    actorLogin: "user1",
    // Stored without a GitHub id, so it counts by login.
    actorGithubId: null,
    prNumber: 101,
    prAuthorLogin: "someone-else",
    createdAt: new Date("2026-10-30T17:00:00Z"),
    ...overrides,
  };
}

// An activity as it's stored: `occurredAt` is when it happened on GitHub.
// Defaults to a commit on Nov 2, 10:00 AM in Los Angeles.
export function createActivityRecord(
  overrides: Partial<ActivityRecord> = {}
): ActivityRecord {
  const id = activitySeq++;
  return {
    id: `activity-${id}`,
    type: "COMMIT",
    actorLogin: "user1",
    // Stored without a GitHub id, so it counts by login.
    actorGithubId: null,
    prNumber: null,
    prAuthorLogin: null,
    sha: `sha-${id}`,
    title: "Add the dashboard page",
    reviewState: null,
    occurredAt: new Date("2026-11-02T18:00:00Z"),
    ...overrides,
  };
}

// An activity as the webhook mapper returns it, before it's stored. Defaults to
// a commit without a commit key, so it's deduplicated by SHA only.
export function createMappedActivity(
  overrides: Partial<MappedActivity> = {}
): MappedActivity {
  const id = activitySeq++;
  return {
    type: "COMMIT",
    actorLogin: "user1",
    // Stored without a GitHub id, so it counts by login.
    actorGithubId: null,
    prNumber: null,
    prAuthorLogin: null,
    sha: `sha-${id}`,
    title: "Add the dashboard page",
    reviewState: null,
    commitKey: null,
    occurredAt: new Date("2026-11-02T18:00:00Z"),
    ...overrides,
  };
}
