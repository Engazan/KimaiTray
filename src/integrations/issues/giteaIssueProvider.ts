import { SpentTimeRejectedError } from "./spentTimeError";
import { safeHttpFetch as fetch } from "../../api/safeHttp";
import type { ExternalIssue, ExternalLabel, ExternalRepo, IssueProvider, IssueIntegrationSettings } from "./types";
import { logger } from "../../utils/logger";
import { expectArrayOf, expectObject, isRecord } from "./responseValidation";
import { parseIssueNumberQuery, prependExactIssue } from "./issueNumberQuery";

interface GiteaIssue {
  number: number;
  title: string;
  state: string;
  html_url: string;
  labels: Array<{ name: string; color: string }>;
  user: { login: string } | null;
  pull_request?: unknown;
}

interface GiteaLabel {
  name: string;
  color: string;
}

interface GiteaRepo {
  full_name: string;
}

function isGiteaIssue(value: unknown): value is GiteaIssue {
  return (
    isRecord(value) &&
    typeof value.number === "number" &&
    typeof value.title === "string" &&
    typeof value.state === "string" &&
    typeof value.html_url === "string" &&
    Array.isArray(value.labels) &&
    value.labels.every(
      (label) =>
        isRecord(label) &&
        typeof label.name === "string" &&
        typeof label.color === "string",
    ) &&
    (value.user === null ||
      (isRecord(value.user) && typeof value.user.login === "string"))
  );
}

function isGiteaLabel(value: unknown): value is GiteaLabel {
  return (
    isRecord(value) &&
    typeof value.name === "string" &&
    typeof value.color === "string"
  );
}

function isGiteaRepo(value: unknown): value is GiteaRepo {
  return isRecord(value) && typeof value.full_name === "string";
}

function isGiteaUser(value: unknown): value is { login: string } {
  return isRecord(value) && typeof value.login === "string";
}

function normalize(issue: GiteaIssue): ExternalIssue {
  return {
    id: issue.number,
    title: issue.title,
    state: issue.state,
    webUrl: issue.html_url,
    labels: issue.labels?.map((l) => l.name) ?? [],
    author: issue.user?.login ?? "",
  };
}

function normalizeColor(color: string): string {
  return `#${color.replace(/^#/, "")}`;
}

export function createGiteaProvider(
  config: IssueIntegrationSettings,
  token: string,
  connectionId = "",
): IssueProvider {
  const base = config.baseUrl.replace(/\/+$/, "");
  const allowedOrigin = new URL(base).origin;
  let cachedUsername: string | null = null;

  async function request(path: string, params?: Record<string, string>): Promise<unknown> {
    const url = new URL(`${base}/api/v1${path}`);
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        if (v) url.searchParams.set(k, v);
      }
    }

    const res = await fetch(url.toString(), {
      authorization: connectionId
        ? { type: "issue", connectionId }
        : { type: "test", origin: allowedOrigin },
      signal: AbortSignal.timeout(30_000),
      headers: {
        Authorization: `token ${token}`,
        Accept: "application/json",
      },
    });

    if (!res.ok) {
      logger.error(`Gitea API request failed with status ${res.status}`);
      throw new Error(`Gitea API error: ${res.status} ${res.statusText}`);
    }

    return res.json() as Promise<unknown>;
  }

  async function getUsername(): Promise<string> {
    if (cachedUsername) return cachedUsername;
    const user = expectObject(await request("/user"), isGiteaUser, "Gitea user");
    cachedUsername = user.login;
    return cachedUsername;
  }

  async function fetchExactIssue(issueNumber: number): Promise<ExternalIssue | null> {
    try {
      const issue = expectObject(
        await request(`/repos/${config.projectPathOrRepo}/issues/${issueNumber}`),
        isGiteaIssue,
        "Gitea issue",
      );
      return issue.pull_request ? null : normalize(issue);
    } catch {
      return null;
    }
  }

  return {
    async testConnection() {
      try {
        const issues = expectArrayOf(
          await request(`/repos/${config.projectPathOrRepo}/issues`, {
            limit: "1",
            type: "issues",
            state: config.defaultState === "all" ? "all" : "open",
          }),
          isGiteaIssue,
          "Gitea issues",
        );
        return { success: true, count: issues.length };
      } catch (err) {
        return {
          success: false,
          error: err instanceof Error ? err.message : String(err),
        };
      }
    },

    async searchIssues(query: string) {
      // A numeric query ("42" / "#42") also loads that issue directly, so it is
      // found even when the text search or the configured filters miss it.
      const issueNumber = parseIssueNumberQuery(query);
      const exactPromise = issueNumber != null ? fetchExactIssue(issueNumber) : Promise.resolve(null);
      const textQuery = issueNumber != null ? String(issueNumber) : query;
      const params: Record<string, string> = {
        limit: "20",
        type: "issues",
        state: config.defaultState === "all" ? "all" : "open",
      };
      if (textQuery.length >= 2) {
        params.q = textQuery;
      }
      if (config.assigneeOnly) {
        params.assigned_by = await getUsername();
      }
      if (config.authorOnly) {
        params.created_by = await getUsername();
      }

      const isExclude = config.filterLabelsMode === "exclude";
      if (config.filterLabels?.length && !isExclude) {
        params.labels = config.filterLabels.join(",");
      }

      const issues = expectArrayOf(
        await request(`/repos/${config.projectPathOrRepo}/issues`, params),
        isGiteaIssue,
        "Gitea issues",
      );

      let filtered = issues;
      if (isExclude && config.filterLabels?.length) {
        const excluded = new Set(config.filterLabels);
        filtered = issues.filter((i) => !i.labels?.some((l) => excluded.has(l.name)));
      }
      return prependExactIssue(await exactPromise, filtered.map(normalize), (i) => i.id, 20);
    },

    getIssueUrl(issue: ExternalIssue) {
      return issue.webUrl;
    },

    async fetchIssueByUrl(url: string): Promise<ExternalIssue | null> {
      try {
        const parsed = new URL(url);
        const configuredBase = new URL(base);
        if (
          parsed.origin !== configuredBase.origin ||
          parsed.username ||
          parsed.password
        ) {
          return null;
        }
        const basePath = configuredBase.pathname.replace(/\/+$/, "");
        if (basePath && !parsed.pathname.startsWith(`${basePath}/`)) return null;
        const relativePath = parsed.pathname.slice(basePath.length);
        const match = relativePath.match(/^\/([^/]+\/[^/]+)\/issues\/(\d+)\/?$/);
        if (!match) return null;
        const issue = expectObject(
          await request(`/repos/${match[1]}/issues/${match[2]}`),
          isGiteaIssue,
          "Gitea issue",
        );
        return normalize(issue);
      } catch (err) {
        logger.error(
          `Gitea fetchIssueByUrl failed: ${err instanceof Error ? err.message : String(err)}`,
        );
        return null;
      }
    },

    async addSpentTime(issueId: number, durationSeconds: number) {
      if (durationSeconds < 60) return;

      const res = await fetch(
        `${base}/api/v1/repos/${config.projectPathOrRepo}/issues/${issueId}/times`,
        {
          authorization: connectionId
            ? { type: "issue", connectionId }
            : { type: "test", origin: allowedOrigin },
          method: "POST",
          signal: AbortSignal.timeout(30_000),
          headers: {
            Authorization: `token ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ time: durationSeconds }),
        },
      );

      if (!res.ok) {
        logger.error(`Gitea add time failed with status ${res.status}`);
        if ([400, 401, 403, 404, 422, 429].includes(res.status)) {
          throw new SpentTimeRejectedError(res.status);
        }
        throw new Error(`Failed to log time: ${res.status}`);
      }

      logger.info(`Logged ${durationSeconds}s on Gitea issue #${issueId}`);
    },

    async fetchLabels(): Promise<ExternalLabel[]> {
      const labels = expectArrayOf(
        await request(`/repos/${config.projectPathOrRepo}/labels`, {
          limit: "100",
        }),
        isGiteaLabel,
        "Gitea labels",
      );
      return labels.map((l) => ({ name: l.name, color: normalizeColor(l.color) }));
    },

    async fetchRepos(): Promise<ExternalRepo[]> {
      const repos = expectArrayOf(
        await request("/user/repos", { limit: "50" }),
        isGiteaRepo,
        "Gitea repositories",
      );
      return repos.map((r) => ({ id: r.full_name, label: r.full_name }));
    },
  };
}
