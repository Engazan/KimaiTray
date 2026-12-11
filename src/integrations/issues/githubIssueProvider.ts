import { safeHttpFetch as fetch } from "../../api/safeHttp";
import type { ExternalIssue, ExternalLabel, ExternalRepo, IssueProvider, IssueIntegrationSettings } from "./types";
import { logger } from "../../utils/logger";
import { expectArrayOf, expectObject, isRecord } from "./responseValidation";
import { parseIssueNumberQuery, prependExactIssue } from "./issueNumberQuery";

interface GitHubIssue {
  number: number;
  title: string;
  state: string;
  html_url: string;
  labels: Array<{ name: string }>;
  user: { login: string } | null;
  pull_request?: unknown;
}

interface GitHubSearchResult {
  items: GitHubIssue[];
}

interface GitHubLabel {
  name: string;
  color: string;
}

interface GitHubRepo {
  full_name: string;
}

function isGitHubIssue(value: unknown): value is GitHubIssue {
  return (
    isRecord(value) &&
    typeof value.number === "number" &&
    typeof value.title === "string" &&
    typeof value.state === "string" &&
    typeof value.html_url === "string" &&
    Array.isArray(value.labels) &&
    value.labels.every(
      (label) => isRecord(label) && typeof label.name === "string",
    ) &&
    (value.user === null ||
      (isRecord(value.user) && typeof value.user.login === "string"))
  );
}

function isGitHubSearchResult(value: unknown): value is GitHubSearchResult {
  return (
    isRecord(value) &&
    Array.isArray(value.items) &&
    value.items.every(isGitHubIssue)
  );
}

function isGitHubLabel(value: unknown): value is GitHubLabel {
  return (
    isRecord(value) &&
    typeof value.name === "string" &&
    typeof value.color === "string"
  );
}

function isGitHubRepo(value: unknown): value is GitHubRepo {
  return isRecord(value) && typeof value.full_name === "string";
}

function isGitHubUser(value: unknown): value is { login: string } {
  return isRecord(value) && typeof value.login === "string";
}

function normalize(issue: GitHubIssue): ExternalIssue {
  return {
    id: issue.number,
    title: issue.title,
    state: issue.state,
    webUrl: issue.html_url,
    labels: issue.labels.map((l) => l.name),
    author: issue.user?.login ?? "",
  };
}

export function createGitHubProvider(
  config: IssueIntegrationSettings,
  token: string,
  connectionId = "",
): IssueProvider {
  const webBase = (config.baseUrl || "https://github.com").replace(/\/+$/, "");
  const apiBase = (config.apiBaseUrl || "https://api.github.com").replace(/\/+$/, "");
  const allowedOrigin = new URL(apiBase).origin;
  let cachedUsername: string | null = null;

  async function request(path: string, params?: Record<string, string>): Promise<unknown> {
    const url = new URL(`${apiBase}${path}`);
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
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
      },
    });

    if (!res.ok) {
      logger.error(`GitHub API request failed with status ${res.status}`);
      throw new Error(`GitHub API error: ${res.status} ${res.statusText}`);
    }

    return res.json() as Promise<unknown>;
  }

  async function getUsername(): Promise<string> {
    if (cachedUsername) return cachedUsername;
    const user = expectObject(await request("/user"), isGitHubUser, "GitHub user");
    cachedUsername = user.login;
    return cachedUsername;
  }

  async function fetchExactIssue(issueNumber: number): Promise<ExternalIssue | null> {
    try {
      const issue = expectObject(
        await request(`/repos/${config.projectPathOrRepo}/issues/${issueNumber}`),
        isGitHubIssue,
        "GitHub issue",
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
            per_page: "1",
            state: config.defaultState === "all" ? "all" : "open",
          }),
          isGitHubIssue,
          "GitHub issues",
        );
        const filtered = issues.filter((i) => !i.pull_request);
        return { success: true, count: filtered.length };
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
      const assignee = config.assigneeOnly ? await getUsername() : "";
      const author = config.authorOnly ? await getUsername() : "";

      const isExclude = config.filterLabelsMode === "exclude";
      const labelFilter = config.filterLabels?.length
        ? config.filterLabels.map((l) => isExclude ? `+-label:"${l}"` : `+label:"${l}"`).join("")
        : "";

      if (textQuery.length >= 2) {
        const stateFilter = config.defaultState === "all" ? "" : "+state:open";
        const assigneeFilter = assignee ? `+assignee:${assignee}` : "";
        const authorFilter = author ? `+author:${author}` : "";
        const result = expectObject(
          await request("/search/issues", {
            q: `${textQuery}+repo:${config.projectPathOrRepo}+is:issue${stateFilter}${assigneeFilter}${authorFilter}${labelFilter}`,
            per_page: "20",
          }),
          isGitHubSearchResult,
          "GitHub issue search",
        );
        const found = result.items.filter((i) => !i.pull_request).map(normalize);
        return prependExactIssue(await exactPromise, found, (i) => i.id, 20);
      }

      const params: Record<string, string> = {
        per_page: "20",
        state: config.defaultState === "all" ? "all" : "open",
        sort: "updated",
        direction: "desc",
      };
      if (assignee) {
        params.assignee = assignee;
      }
      if (author) {
        params.creator = author;
      }
      if (config.filterLabels?.length && !isExclude) {
        params.labels = config.filterLabels.join(",");
      }

      const issues = expectArrayOf(
        await request(`/repos/${config.projectPathOrRepo}/issues`, params),
        isGitHubIssue,
        "GitHub issues",
      );
      let filtered = issues.filter((i) => !i.pull_request);
      if (isExclude && config.filterLabels?.length) {
        const excluded = new Set(config.filterLabels);
        filtered = filtered.filter((i) => !i.labels.some((l) => excluded.has(l.name)));
      }
      return prependExactIssue(await exactPromise, filtered.map(normalize), (i) => i.id, 20);
    },

    getIssueUrl(issue: ExternalIssue) {
      return issue.webUrl;
    },

    async fetchIssueByUrl(url: string): Promise<ExternalIssue | null> {
      try {
        const parsed = new URL(url);
        const configuredBase = new URL(webBase);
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
          isGitHubIssue,
          "GitHub issue",
        );
        return issue.pull_request ? null : normalize(issue);
      } catch (err) {
        logger.error(
          `GitHub fetchIssueByUrl failed: ${err instanceof Error ? err.message : String(err)}`,
        );
        return null;
      }
    },

    async fetchLabels(): Promise<ExternalLabel[]> {
      const labels = expectArrayOf(
        await request(`/repos/${config.projectPathOrRepo}/labels`, {
          per_page: "100",
        }),
        isGitHubLabel,
        "GitHub labels",
      );
      return labels.map((l) => ({ name: l.name, color: `#${l.color}` }));
    },

    async fetchRepos(): Promise<ExternalRepo[]> {
      const repos = expectArrayOf(
        await request("/user/repos", { per_page: "100", sort: "updated" }),
        isGitHubRepo,
        "GitHub repositories",
      );
      return repos.map((r) => ({ id: r.full_name, label: r.full_name }));
    },
  };
}
