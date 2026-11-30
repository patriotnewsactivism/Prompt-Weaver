/**
 * Repository discovery + scanning through GitHub's public REST API.
 *
 * Works unauthenticated for public repositories (60 requests/hour). Setting a
 * `GITHUB_TOKEN` app secret raises the rate limit and unlocks private repos.
 */

const GITHUB_API = "https://api.github.com";

const KEY_FILES = [
  "README.md",
  "readme.md",
  "README.rst",
  "package.json",
  "pyproject.toml",
  "requirements.txt",
  "go.mod",
  "Cargo.toml",
  "composer.json",
  "Gemfile",
];

const IGNORED_PATH_SEGMENTS = [
  "node_modules/",
  "dist/",
  "build/",
  ".git/",
  "vendor/",
  "coverage/",
  ".next/",
];

type GithubRepo = {
  full_name: string;
  name: string;
  description: string | null;
  language: string | null;
  private: boolean;
  stargazers_count: number;
  default_branch: string;
  html_url: string;
  updated_at: string;
  topics?: string[];
  owner: { login: string };
};

export type RepoSummary = {
  fullName: string;
  name: string;
  owner: string;
  description: string | null;
  language: string | null;
  isPrivate: boolean;
  stars: number;
  defaultBranch: string;
  htmlUrl: string;
  updatedAt: string;
};

export type RepoScan = {
  fullName: string;
  repoUrl: string;
  name: string;
  description: string;
  stack: string;
  context: string;
};

export function isGithubConfigured(): boolean {
  return !!process.env.GITHUB_TOKEN;
}

function githubHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "prompt-reasoning-engine",
  };
  const token = process.env.GITHUB_TOKEN;
  if (token) headers["Authorization"] = `Bearer ${token}`;
  return headers;
}

async function githubJson<T>(path: string): Promise<T> {
  const res = await fetch(`${GITHUB_API}${path}`, { headers: githubHeaders() });
  if (!res.ok) {
    if (res.status === 404) {
      throw new Error("Repository not found, or it is private and no GITHUB_TOKEN is configured.");
    }
    if (res.status === 403 || res.status === 429) {
      throw new Error("GitHub rate limit reached. Add a GITHUB_TOKEN secret to raise it.");
    }
    throw new Error(`GitHub request failed (${res.status}).`);
  }
  return (await res.json()) as T;
}

export async function searchRepositories(query: string): Promise<RepoSummary[]> {
  const q = query.trim();
  if (!q) return [];

  const data = await githubJson<{ items?: GithubRepo[] }>(
    `/search/repositories?q=${encodeURIComponent(q)}&sort=stars&order=desc&per_page=10`,
  );

  return (data.items ?? []).map((repo) => ({
    fullName: repo.full_name,
    name: repo.name,
    owner: repo.owner.login,
    description: repo.description,
    language: repo.language,
    isPrivate: repo.private,
    stars: repo.stargazers_count,
    defaultBranch: repo.default_branch,
    htmlUrl: repo.html_url,
    updatedAt: repo.updated_at,
  }));
}

/** Accepts `owner/name` or any GitHub URL and returns `owner/name`. */
export function parseRepoFullName(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  const match = trimmed.match(/github\.com[/:]([^/\s]+)\/([^/#?\s]+)/i);
  if (match) return `${match[1]}/${match[2].replace(/\.git$/i, "")}`;
  if (/^[^/\s]+\/[^/\s]+$/.test(trimmed)) return trimmed.replace(/\.git$/i, "");
  return null;
}

function detectStack(paths: string[]): string[] {
  const has = (file: string) => paths.some((p) => p === file || p.endsWith(`/${file}`));
  const stack: string[] = [];
  if (has("package.json")) stack.push("Node.js");
  if (has("pnpm-lock.yaml")) stack.push("pnpm");
  if (has("next.config.js") || has("next.config.ts") || has("next.config.mjs")) stack.push("Next.js");
  if (has("vite.config.ts") || has("vite.config.js")) stack.push("Vite");
  if (has("pyproject.toml") || has("requirements.txt")) stack.push("Python");
  if (has("go.mod")) stack.push("Go");
  if (has("Cargo.toml")) stack.push("Rust");
  if (has("Dockerfile")) stack.push("Docker");
  if (has("prisma/schema.prisma")) stack.push("Prisma");
  return stack;
}

async function rawFile(fullName: string, branch: string, path: string): Promise<string | null> {
  const res = await fetch(`https://raw.githubusercontent.com/${fullName}/${branch}/${path}`);
  if (!res.ok) return null;
  return (await res.text()).slice(0, 4000);
}

/**
 * Reads the repository's file tree plus a few key files and packs them into a
 * compact context block that the evolution prompt can reason over.
 */
export async function scanRepository(fullName: string): Promise<RepoScan> {
  const repo = await githubJson<GithubRepo>(`/repos/${fullName}`);
  const branch = repo.default_branch || "main";

  const tree = await githubJson<{ tree?: { path: string; type: string }[] }>(
    `/repos/${fullName}/git/trees/${branch}?recursive=1`,
  );

  const paths = (tree.tree ?? [])
    .filter((node) => node.type === "blob")
    .map((node) => node.path)
    .filter((path) => !IGNORED_PATH_SEGMENTS.some((segment) => path.includes(segment)));

  const manifests = await Promise.all(
    KEY_FILES.filter((file) => paths.includes(file))
      .slice(0, 4)
      .map(async (file) => {
        const body = await rawFile(fullName, branch, file);
        return body ? `--- ${file} ---\n${body}` : null;
      }),
  );

  const context = [
    `Repository: ${repo.full_name}`,
    `URL: ${repo.html_url}`,
    `Description: ${repo.description ?? "(none)"}`,
    `Primary language: ${repo.language ?? "unknown"}`,
    `Stars: ${repo.stargazers_count}`,
    `Topics: ${(repo.topics ?? []).join(", ") || "(none)"}`,
    `Files (${paths.length} total, first ${Math.min(paths.length, 120)}):`,
    paths.slice(0, 120).join("\n"),
    ...manifests.filter((entry): entry is string => !!entry),
  ]
    .join("\n")
    .slice(0, 12000);

  const stack = [repo.language, ...detectStack(paths)].filter(Boolean).join(", ");

  return {
    fullName: repo.full_name,
    repoUrl: repo.html_url,
    name: repo.name,
    description: repo.description || `${repo.name} — scanned from GitHub.`,
    stack,
    context,
  };
}
