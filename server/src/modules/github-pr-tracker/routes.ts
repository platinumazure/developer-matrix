import type { Router } from 'express';
import type { ModuleContext } from '../../platform/types';

async function githubFetch(token: string, path: string): Promise<unknown> {
  const res = await fetch(`https://api.github.com${path}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      'User-Agent': 'developer-matrix',
      Accept: 'application/vnd.github.v3+json',
    },
  });
  if (!res.ok) throw new Error(`GitHub API error: ${res.status} ${path}`);
  return res.json();
}

interface GitHubPR {
  number: number;
  title: string;
  state: string;
  html_url: string;
  updated_at: string;
  user: { login: string };
  requested_reviewers: Array<{ login: string }>;
}

interface GitHubRepo {
  full_name: string;
  open_issues_count: number;
}

export async function pollGitHub(ctx: ModuleContext): Promise<void> {
  const token = await ctx.config.get<string>('githubToken');
  if (!token) {
    ctx.logger.warn('githubToken not configured, skipping poll');
    return;
  }

  const username = await ctx.config.get<string>('username');
  if (!username) {
    ctx.logger.warn('username not configured, skipping poll');
    return;
  }

  let repos: string[] = [];
  const reposRaw = await ctx.config.get<string>('repos');
  if (reposRaw) {
    try {
      const parsed = JSON.parse(reposRaw);
      if (Array.isArray(parsed)) {
        repos = parsed as string[];
      }
    } catch {
      repos = [];
    }
  }

  if (repos.length === 0) {
    try {
      const allRepos = (await githubFetch(
        token,
        '/user/repos?affiliation=owner,collaborator&per_page=50',
      )) as GitHubRepo[];

      repos = allRepos
        .filter((r) => r.open_issues_count > 0)
        .map((r) => r.full_name);
    } catch (err) {
      ctx.logger.error('Failed to fetch user repos', err);
      return;
    }
  }

  const now = new Date().toISOString();

  for (const repo of repos) {
    try {
      const pulls = (await githubFetch(
        token,
        `/repos/${repo}/pulls?state=open&per_page=50`,
      )) as GitHubPR[];

      for (const pr of pulls) {
        const id = `${repo}#${pr.number}`;
        const existing = ctx.db.queryOne(
          `SELECT 1 FROM mod_github_pr_tracker_pulls WHERE id = ?`,
          [id],
        );

        if (existing) {
          ctx.db.run(
            `UPDATE mod_github_pr_tracker_pulls
             SET repo = ?, pr_number = ?, title = ?, state = ?, author = ?, reviewers = ?,
                 ci_status = NULL, last_comment_at = ?, last_review_at = NULL,
                 url = ?, raw_json = ?, fetched_at = ?
             WHERE id = ?`,
            [repo, pr.number, pr.title, pr.state, pr.user.login,
             JSON.stringify(pr.requested_reviewers.map((r) => r.login)),
             pr.updated_at, pr.html_url, JSON.stringify(pr), now, id],
          );
        } else {
          ctx.db.run(
            `INSERT INTO mod_github_pr_tracker_pulls
             (id, repo, pr_number, title, state, author, reviewers, ci_status,
              last_comment_at, last_review_at, url, raw_json, fetched_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, NULL, ?, ?, ?)`,
            [id, repo, pr.number, pr.title, pr.state, pr.user.login,
             JSON.stringify(pr.requested_reviewers.map((r) => r.login)),
             pr.updated_at, pr.html_url, JSON.stringify(pr), now],
          );
        }
      }
    } catch (err) {
      ctx.logger.error(`Failed to fetch PRs for repo ${repo}`, err);
    }
  }

  ctx.sse.emit('pulls-updated', { timestamp: now });
}

export function registerRoutes(router: Router, ctx: ModuleContext): void {
  // GET /pulls
  router.get('/pulls', (_req, res) => {
    try {
      const pulls = ctx.db.query(
        `SELECT * FROM mod_github_pr_tracker_pulls ORDER BY last_comment_at DESC NULLS LAST`,
      );
      res.json(pulls);
    } catch (err) {
      ctx.logger.error('GET /pulls failed', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // POST /poll — trigger a manual poll
  router.post('/poll', (_req, res) => {
    pollGitHub(ctx).catch((err: unknown) => {
      ctx.logger.error('Manual poll failed', err);
    });
    res.status(202).json({ ok: true });
  });

  // GET /pulls/:id
  router.get('/pulls/:id', (req, res) => {
    try {
      const pull = ctx.db.queryOne(
        `SELECT * FROM mod_github_pr_tracker_pulls WHERE id = ?`,
        [req.params.id],
      );

      if (!pull) {
        res.status(404).json({ error: 'Pull request not found' });
        return;
      }

      res.json(pull);
    } catch (err) {
      ctx.logger.error('GET /pulls/:id failed', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  });
}
