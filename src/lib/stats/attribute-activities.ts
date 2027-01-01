import type { MappedActivity } from "@/lib/github/webhook-events";
import { getSprintWindow, type SprintDateRange } from "@/lib/sprints";

// An activity as it's stored: `occurredAt` is when it happened on GitHub.
// Counts don't read the commit key: it keeps a commit's copies out of storage,
// so each stored commit is one commit (#114).
export interface ActivityRecord extends Omit<MappedActivity, "commitKey"> {
  id: string;
}

export interface MemberLogin {
  userId: string;
  githubId: string;
  githubLogin: string | null;
}

// What attribution reads from an activity: which GitHub account did it, and
// when it happened on GitHub.
export interface AttributableActivity {
  actorLogin: string;
  actorGithubId: string | null;
  occurredAt: Date;
}

export interface AttributeActivitiesOptions<
  T extends AttributableActivity = ActivityRecord,
> {
  sprint: SprintDateRange;
  timeZone: string;
  members: MemberLogin[];
  activities: T[];
}

export interface AttributedActivity<
  T extends AttributableActivity = ActivityRecord,
> {
  userId: string;
  activity: T;
}

function isBotLogin(login: string): boolean {
  return login.endsWith("[bot]");
}

// Pairs each activity in the sprint with the member whose GitHub account did it.
// Activity from accounts that aren't on the team is stored but not counted, and
// bots are ignored for every type (AGENTS.md §1). The account's id decides; the
// login decides only without one, and never overrules an id: whoever takes a
// renamed member's old login doesn't get their activity (decision 009). GitHub
// logins aren't case-sensitive.
export function attributeActivities<T extends AttributableActivity>({
  sprint,
  timeZone,
  members,
  activities,
}: AttributeActivitiesOptions<T>): AttributedActivity<T>[] {
  const { start, end } = getSprintWindow({ sprint, timeZone });
  const userIdsByGithubId = new Map<string, string>();
  const userIdsByLogin = new Map<string, string>();
  for (const member of members) {
    userIdsByGithubId.set(member.githubId, member.userId);
    if (member.githubLogin !== null) {
      userIdsByLogin.set(member.githubLogin.toLowerCase(), member.userId);
    }
  }

  const attributed: AttributedActivity<T>[] = [];
  for (const activity of activities) {
    const login = activity.actorLogin.toLowerCase();
    const userId =
      activity.actorGithubId === null
        ? userIdsByLogin.get(login)
        : userIdsByGithubId.get(activity.actorGithubId);
    const time = activity.occurredAt.getTime();
    if (userId === undefined || isBotLogin(login)) {
      continue;
    }
    if (time < start.getTime() || time > end.getTime()) {
      continue;
    }
    attributed.push({ userId, activity });
  }
  return attributed;
}
