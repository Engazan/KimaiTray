import { SpentTimeRejectedError } from "./spentTimeError";
import { safeHttpFetch as fetch } from "../../api/safeHttp";
import type { ExternalIssue, ExternalLabel, ExternalRepo, IssueProvider, IssueIntegrationSettings } from "./types";
import { logger } from "../../utils/logger";
import { normalizeSearchText } from "../../utils/searchText";
import { expectArrayOf, expectObject, isRecord, isStringArray } from "./responseValidation";
import { parseIssueNumberQuery, prependExactIssue } from "./issueNumberQuery";

interface GitLabIssue {
  iid: number;
  title: string;
  state: string;
  web_url: string;
  labels: string[];
  author?: { username: string } | null;
  time_stats?: GitLabTimeStats;
}

interface GitLabTimeStats {
  time_estimate: number;
  total_time_spent: number;
}

interface GitLabLabel {
  name: string;
  color: string;
}

interface GitLabProject {
  path_with_namespace: string;
}

function isGitLabIssue(value: unknown): value is GitLabIssue {
  if (!isRecord(value)) return false;
  const authorValid =
    value.author == null ||
    (isRecord(value.author) && typeof value.author.username === "string");
  const timeStatsValid =
    value.time_stats == null || isGitLabTimeStats(value.time_stats);
  return (
    typeof value.iid === "number" &&
    typeof value.title === "string" &&
    typeof value.state === "string" &&
    typeof value.web_url === "string" &&
    isStringArray(value.labels) &&
    authorValid &&
    timeStatsValid
  );
}

function isGitLabTimeStats(value: unknown): value is GitLabTimeStats {
  return (
    isRecord(value) &&
    typeof value.time_estimate === "number" &&
    Number.isFinite(value.time_estimate) &&
    typeof value.total_time_spent === "number" &&
    Number.isFinite(value.total_time_spent)
  );
}

function isGitLabLabel(value: unknown): value is GitLabLabel {
  return (
    isRecord(value) &&
    typeof value.name === "string" &&
    typeof value.color === "string"
  );
}

function isGitLabProject(value: unknown): value is GitLabProject {
  return isRecord(value) && typeof value.path_with_namespace === "string";
}

function normalize(issue: GitLabIssue): ExternalIssue {
  return {
    id: issue.iid,
    title: issue.title,
    state: issue.state,
    webUrl: issue.web_url,
    labels: issue.labels,
    author: issue.author?.username ?? "",
    timeEstimate: issue.time_stats?.time_estimate || undefined,
    timeSpent: issue.time_stats?.total_time_spent || undefined,
  };
}

export function createGitLabProvider(
  config: IssueIntegrationSettings,
  token: string,
  connectionId = "",
): IssueProvider {
  const base = config.baseUrl.replace(/\/+$/, "");
  const allowedOrigin = new URL(base).origin;
  const encodedPath = encodeURIComponent(config.projectPathOrRepo);

  async function request(path: string, params?: Record<string, string>): Promise<unknown> {
    const url = new URL(`${base}/api/v4${path}`);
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
        "PRIVATE-TOKEN": token,
        Accept: "application/json",
      },
    });

    if (!res.ok) {
      logger.error(`GitLab API request failed with status ${res.status}`);
      throw new Error(`GitLab API error: ${res.status} ${res.statusText}`);
    }

    return res.json() as Promise<unknown>;
  }

  let cachedUsername: string | null = null;

  async function getUsername(): Promise<string> {
    if (cachedUsername) return cachedUsername;
    const user = expectObject(
      await request("/user"),
      (value): value is { username: string } =>
        isRecord(value) && typeof value.username === "string",
      "GitLab user",
    );
    cachedUsername = user.username;
    return cachedUsername;
  }

  async function fetchExactIssue(path: string, iid: number): Promise<GitLabIssue | null> {
    try {
      return expectObject(await request(`${path}/${iid}`), isGitLabIssue, "GitLab issue");
    } catch {
      return null;
    }
  }

  return {
    async testConnection() {
      try {
        const issues = expectArrayOf(
          await request(`/projects/${encodedPath}/issues`, {
            per_page: "1",
            state: config.defaultState === "all" ? "" : "opened",
          }),
          isGitLabIssue,
          "GitLab issues",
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
      const baseParams: Record<string, string> = {
        per_page: "20",
        order_by: "updated_at",
      };
      if (config.defaultState !== "all") {
        baseParams.state = "opened";
      }
      if (config.assigneeOnly) {
        baseParams.scope = "assigned_to_me";
        // GitLab accepts one scope only, so the author filter uses the username.
        if (config.authorOnly) {
          baseParams.author_username = await getUsername();
        }
      } else if (config.authorOnly) {
        baseParams.scope = "created_by_me";
      }
      if (config.filterLabels?.length) {
        if (config.filterLabelsMode === "exclude") {
          baseParams["not[labels]"] = config.filterLabels.join(",");
        } else {
          baseParams.labels = config.filterLabels.join(",");
        }
      }

      const path = `/projects/${encodedPath}/issues`;
      const trimmed = query.trim();
      const issueNumber = parseIssueNumberQuery(trimmed);
      const textQuery = issueNumber != null ? String(issueNumber) : trimmed;

      if (trimmed.length < 2 && issueNumber == null) {
        const issues = expectArrayOf(
          await request(path, baseParams),
          isGitLabIssue,
          "GitLab issues",
        );
        return issues.map(normalize);
      }

      // GitLab's server-side `search` matches whole words/tokens, so a substring
      // like "sik" won't match "siklienka". We fetch a wider recent window and
      // filter client-side for substring matches (diacritic-insensitive), while
      // still running the server search to catch matches outside that window.
      // A numeric query ("42" / "#42") also loads that issue directly, so it is
      // found even outside the recent window or the configured filters.
      const [exact, serverPayload, recentPayload] = await Promise.all([
        issueNumber != null ? fetchExactIssue(path, issueNumber) : null,
        request(path, { ...baseParams, search: textQuery }),
        request(path, { ...baseParams, per_page: "100" }),
      ]);
      const serverMatched = expectArrayOf(
        serverPayload,
        isGitLabIssue,
        "GitLab issues",
      );
      const recent = expectArrayOf(
        recentPayload,
        isGitLabIssue,
        "GitLab issues",
      );

      const needle = normalizeSearchText(textQuery);
      const localMatched = recent.filter(
        (issue) =>
          normalizeSearchText(issue.title).includes(needle) ||
          (issueNumber != null && String(issue.iid).startsWith(textQuery)),
      );

      const seen = new Set<number>();
      const merged: GitLabIssue[] = [];
      for (const issue of [...serverMatched, ...localMatched]) {
        if (!seen.has(issue.iid)) {
          seen.add(issue.iid);
          merged.push(issue);
        }
      }

      return prependExactIssue(exact, merged, (issue) => issue.iid, 20).map(normalize);
    },

    getIssueUrl(issue: ExternalIssue) {
      return `${base}/${config.projectPathOrRepo}/-/issues/${issue.id}`;
    },

    async fetchIssueByUrl(url: string): Promise<ExternalIssue | null> {
      // GitLab issue URLs can use the classic /issues/ route or the unified
      // /work_items/ route introduced for issues in newer GitLab versions.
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
        const match = relativePath.match(
          /^\/(.+)\/-\/(?:issues|work_items)\/(\d+)\/?$/,
        );
        if (!match) return null;
        const projectPath = match[1];
        const iid = match[2];
        const issuePath = `/projects/${encodeURIComponent(projectPath)}/issues/${iid}`;
        const issue = expectObject(
          await request(issuePath),
          isGitLabIssue,
          "GitLab issue",
        );
        // The dedicated endpoint is the authoritative source for the current
        // accumulated time. In particular, a task restored from recents can
        // carry an older issue snapshot in localStorage.
        try {
          const timeStats = expectObject(
            await request(`${issuePath}/time_stats`),
            isGitLabTimeStats,
            "GitLab issue time stats",
          );
          return normalize({ ...issue, time_stats: timeStats });
        } catch (err) {
          // Older GitLab instances can omit the dedicated endpoint. The issue
          // response still commonly contains time_stats, so keep that fallback.
          logger.error(
            `GitLab fetchIssueTimeStats failed: ${err instanceof Error ? err.message : String(err)}`,
          );
          return normalize(issue);
        }
      } catch (err) {
        logger.error(
          `GitLab fetchIssueByUrl failed: ${err instanceof Error ? err.message : String(err)}`,
        );
        return null;
      }
    },

    async addSpentTime(issueId: number, durationSeconds: number) {
      if (durationSeconds < 60) return;
      const hours = Math.floor(durationSeconds / 3600);
      const minutes = Math.floor((durationSeconds % 3600) / 60);
      const duration = hours > 0 ? `${hours}h${minutes}m` : `${minutes}m`;

      const res = await fetch(
        `${base}/api/v4/projects/${encodedPath}/issues/${issueId}/add_spent_time`,
        {
          authorization: connectionId
            ? { type: "issue", connectionId }
            : { type: "test", origin: allowedOrigin },
          method: "POST",
          signal: AbortSignal.timeout(30_000),
          headers: {
            "PRIVATE-TOKEN": token,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ duration }),
        },
      );

      if (!res.ok) {
        logger.error(`GitLab add_spent_time failed with status ${res.status}`);
        if ([400, 401, 403, 404, 422, 429].includes(res.status)) {
          throw new SpentTimeRejectedError(res.status);
        }
        throw new Error(`Failed to log time: ${res.status}`);
      }

      logger.info(`Logged ${duration} on GitLab issue #${issueId}`);
    },

    async fetchLabels(): Promise<ExternalLabel[]> {
      const labels = expectArrayOf(
        await request(`/projects/${encodedPath}/labels`, { per_page: "100" }),
        isGitLabLabel,
        "GitLab labels",
      );
      return labels.map((l) => ({ name: l.name, color: l.color }));
    },

    async fetchRepos(): Promise<ExternalRepo[]> {
      const projects = expectArrayOf(
        await request("/projects", {
          membership: "true",
          simple: "true",
          per_page: "100",
          order_by: "last_activity_at",
          sort: "desc",
        }),
        isGitLabProject,
        "GitLab projects",
      );
      return projects.map((p) => ({
        id: p.path_with_namespace,
        label: p.path_with_namespace,
      }));
    },
  };
}
