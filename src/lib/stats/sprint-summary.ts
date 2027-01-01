import type { TeamRole } from "@/lib/auth/team-access";
import {
  computeRequirementStatus,
  type RequirementProgress,
  type Standup,
} from "@/lib/checks/requirement-status";
import {
  getDaysLeft,
  getSprintState,
  type SprintRecord,
  type SprintState,
} from "@/lib/sprints";
import type { ActivityRecord } from "./attribute-activities";
import { countMemberActivity } from "./member-activity";

export type SummarySprintInput = Pick<
  SprintRecord,
  | "id"
  | "name"
  | "startDate"
  | "endDate"
  | "standupsPerPerson"
  | "reviewsPerPerson"
>;

export interface SummaryMemberInput {
  userId: string;
  githubId: string;
  name: string | null;
  githubLogin: string | null;
  role: TeamRole;
}

export interface BuildSprintSummaryOptions {
  sprint: SummarySprintInput;
  timeZone: string;
  members: SummaryMemberInput[];
  standups: Standup[];
  activities: ActivityRecord[];
  now: Date;
}

// The GitHub id is only for matching activity; the summary doesn't return it.
export interface MemberSummary extends Omit<SummaryMemberInput, "githubId"> {
  commits: number;
  pullRequests: number;
  standups: Omit<RequirementProgress, "status"> & {
    status: RequirementProgress["status"] | null;
  };
  reviews: Omit<RequirementProgress, "status"> & {
    status: RequirementProgress["status"] | null;
  };
}

export interface SprintSummary {
  sprint: SummarySprintInput & { state: SprintState; daysLeft: number | null };
  countsAsOf: Date;
  members: MemberSummary[];
}

// computeRequirementStatus() takes sprint dates as the Dates Prisma reads from
// a DATE column, midnight UTC (AGENTS.md §1 Calendar dates: the known exception).
function toDbDate(date: string): Date {
  return new Date(`${date}T00:00:00.000Z`);
}

// One sprint's counts per member, as the dashboard shows them: facts only, in
// the members' order, no ranking (AGENTS.md §1 Product principle).
export function buildSprintSummary({
  sprint,
  timeZone,
  members,
  standups,
  activities,
  now,
}: BuildSprintSummaryOptions): SprintSummary {
  // Instructors read the summary but have no requirements of their own.
  const contributors = members.filter(({ role }) => role !== "INSTRUCTOR");
  const logins = contributors.map(({ userId, githubId, githubLogin }) => ({
    userId,
    githubId,
    githubLogin,
  }));
  const statuses = computeRequirementStatus({
    sprint: {
      id: sprint.id,
      startDate: toDbDate(sprint.startDate),
      endDate: toDbDate(sprint.endDate),
      timezone: timeZone,
      standupsPerPerson: sprint.standupsPerPerson,
      reviewsPerPerson: sprint.reviewsPerPerson,
    },
    members: logins,
    standups,
    activities: activities.map((activity) => ({
      id: activity.id,
      type: activity.type,
      actorLogin: activity.actorLogin,
      actorGithubId: activity.actorGithubId,
      prNumber: activity.prNumber,
      prAuthorLogin: activity.prAuthorLogin,
      createdAt: activity.occurredAt,
    })),
    now,
  });
  const counts = countMemberActivity({
    sprint,
    timeZone,
    members: logins,
    activities,
  });

  const state = getSprintState({ sprint, now, timeZone });
  // Days left counts down a running sprint (rule R5). Before the start it would
  // be longer than the sprint itself, so it's null like the statuses (#92).
  const daysLeft =
    state === "UPCOMING" ? null : getDaysLeft({ sprint, now, timeZone });
  return {
    sprint: {
      id: sprint.id,
      name: sprint.name,
      startDate: sprint.startDate,
      endDate: sprint.endDate,
      standupsPerPerson: sprint.standupsPerPerson,
      reviewsPerPerson: sprint.reviewsPerPerson,
      state,
      daysLeft,
    },
    countsAsOf: now,
    members: contributors.map((member, index) => ({
      userId: member.userId,
      name: member.name,
      githubLogin: member.githubLogin,
      role: member.role,
      commits: counts[index].commits,
      pullRequests: counts[index].pullRequests,
      standups: {
        ...statuses[index].standups,
        status: state === "UPCOMING" ? null : statuses[index].standups.status,
      },
      reviews: {
        ...statuses[index].reviews,
        status: state === "UPCOMING" ? null : statuses[index].reviews.status,
      },
    })),
  };
}
