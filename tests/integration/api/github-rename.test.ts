import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/v1/teams/[teamId]/sprints/[sprintId]/summary/route";
import { POST } from "@/app/api/webhooks/github/route";
import { upsertGithubUser } from "@/server/repositories/users";
import prOpenedPayload from "../../fixtures/github/pull-request-opened.json";
import prReviewPayload from "../../fixtures/github/pull-request-review.json";
import { createGithubUser } from "../../factories";
import {
  insertActivity,
  insertApiToken,
  insertMembership,
  insertSprint,
  insertTeam,
  insertUser,
} from "../../factories/db";
import {
  createPushCommit,
  createPushPayload,
} from "../../factories/github-push";
import {
  apiGetRequest,
  bearer,
  routeContext,
  signWebhookPayload,
  webhookRequest,
} from "../helpers/requests";
import { clearDatabase } from "../setup/test-setup";

// No session: the summary is read with an API token.
vi.mock("@/server/auth-session", () => ({
  getSessionUserId: vi.fn().mockResolvedValue(null),
}));
vi.mock("@/server/realtime", () => ({ triggerTeamEvent: vi.fn() }));

const SECRET = "test-webhook-secret-rename";
const ALICE = { login: "alice", id: 2001 };
const BOB = { login: "bob", id: 2002 };

// Alice (lead) and Bob (member) in a sprint that holds the fixtures' dates.
async function setUpTeam() {
  const team = await insertTeam({ webhookSecret: SECRET });
  const sprint = await insertSprint({
    teamId: team.id,
    startDate: "2026-11-02",
    endDate: "2026-11-08",
    reviewsPerPerson: 1,
  });
  const alice = await insertUser({ githubId: "2001", githubLogin: "alice" });
  const bob = await insertUser({ githubId: "2002", githubLogin: "bob" });
  await insertMembership({ userId: alice.id, teamId: team.id, role: "LEAD" });
  await insertMembership({ userId: bob.id, teamId: team.id, role: "MEMBER" });
  const { token } = await insertApiToken({ userId: alice.id });
  return { team, sprint, alice, bob, token };
}

type Setup = Awaited<ReturnType<typeof setUpTeam>>;

async function deliver(
  { team }: Setup,
  { event, payload }: { event: string; payload: object }
) {
  const body = JSON.stringify({
    ...payload,
    repository: { id: 987654321, full_name: team.repoFullName },
  });
  const response = await POST(
    webhookRequest({
      event,
      body,
      signature: signWebhookPayload(body, SECRET),
      deliveryId: crypto.randomUUID(),
    })
  );
  expect(response.status).toBe(200);
}

// Bob pushes a commit, opens a PR and reviews Alice's PR.
async function deliverBobsWork(setup: Setup) {
  await deliver(setup, {
    event: "push",
    payload: createPushPayload({
      ref: "refs/heads/feature",
      commits: [
        createPushCommit({
          author: {
            name: "Bob Diaz",
            email: "bob@example.com",
            date: "2026-11-05T18:00:00Z",
            username: "bob",
          },
          timestamp: "2026-11-05T18:00:00Z",
        }),
      ],
      sender: BOB,
    }),
  });
  await deliver(setup, {
    event: "pull_request",
    payload: {
      ...prOpenedPayload,
      pull_request: { ...prOpenedPayload.pull_request, user: BOB },
    },
  });
  await deliver(setup, {
    event: "pull_request_review",
    payload: {
      ...prReviewPayload,
      review: { ...prReviewPayload.review, user: BOB },
      pull_request: { ...prReviewPayload.pull_request, user: ALICE },
    },
  });
}

async function readMember({ team, sprint, token }: Setup, userId: string) {
  const response = await GET(
    apiGetRequest(`/teams/${team.id}/sprints/${sprint.id}/summary`, {
      authorization: bearer(token),
    }),
    routeContext({ teamId: team.id, sprintId: sprint.id })
  );
  expect(response.status).toBe(200);
  const { members } = await response.json();
  return members.find((member: { userId: string }) => member.userId === userId);
}

const BOBS_COUNTS = {
  commits: 1,
  pullRequests: 1,
  reviews: { count: 1, status: "MET" },
};
const NO_COUNTS = { commits: 0, pullRequests: 0, reviews: { count: 0 } };

describe("counts after a member renames their GitHub account", () => {
  beforeEach(clearDatabase);

  it("still credits the member for what they did under the old login", async () => {
    // Arrange
    const setup = await setUpTeam();
    await deliverBobsWork(setup);
    expect(await readMember(setup, setup.bob.id)).toMatchObject(BOBS_COUNTS);

    // Act: Bob renames on GitHub and signs in again
    await upsertGithubUser(
      createGithubUser({ githubId: "2002", githubLogin: "bob-new" })
    );

    // Assert
    expect(await readMember(setup, setup.bob.id)).toMatchObject({
      githubLogin: "bob-new",
      ...BOBS_COUNTS,
    });
  });

  it("doesn't move the work to a teammate who took the old login", async () => {
    // Arrange
    const setup = await setUpTeam();
    await deliverBobsWork(setup);

    // Act: account 3003 registers "bob" before Bob signs in again, then joins
    const newBob = await upsertGithubUser(
      createGithubUser({ githubId: "3003", githubLogin: "bob" })
    );
    await insertMembership({
      userId: newBob.id,
      teamId: setup.team.id,
      role: "MEMBER",
    });

    // Assert
    expect(await readMember(setup, newBob.id)).toMatchObject(NO_COUNTS);
    expect(await readMember(setup, setup.bob.id)).toMatchObject(BOBS_COUNTS);
  });

  it("still counts activity stored without an id by its login", async () => {
    // Arrange: a review stored before ids were
    const setup = await setUpTeam();
    await insertActivity({
      teamId: setup.team.id,
      type: "REVIEW",
      actorLogin: "Bob",
      prNumber: 42,
      prAuthorLogin: "alice",
      occurredAt: new Date("2026-11-05T12:00:00Z"),
    });

    // Assert
    expect(await readMember(setup, setup.bob.id)).toMatchObject({
      reviews: { count: 1, status: "MET" },
    });
  });
});
