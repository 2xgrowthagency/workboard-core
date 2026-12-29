import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { GitHubTransport } from '../../scripts/workboard-update.mjs';

// Only the HTTP service is replaced. Trees/blobs/commits/refs are constructed
// from API request bytes in a disposable bare Git repository, not preset results.
export class OfflineGitHub extends GitHubTransport {
  constructor(fixture, env) {
    super(fixture.policy.board, 'offline-not-a-credential'); this.f = fixture; this.env = env;
    this.pulls = []; this.comments = []; this.reviews = []; this.checks = []; this.requests = [];
  }
  git(args, input, extra = {}) {
    return execFileSync('git', ['-C', this.f.remote, ...args], { encoding: 'utf8', input, env: { ...this.env, ...extra } }).trim();
  }
  async api(method, path, body) {
    this.requests.push({ method, path });
    if (method === 'GET' && path === '') return { full_name: this.board, private: !this.publicBoard, default_branch: this.f.policy.base };
    if (method === 'GET' && path.startsWith('/git/ref/heads/')) {
      return { object: { sha: this.git(['rev-parse', `refs/heads/${path.slice('/git/ref/heads/'.length)}`]) } };
    }
    if (method === 'GET' && path.startsWith('/git/commits/')) {
      const sha = path.slice('/git/commits/'.length);
      return { sha, tree: { sha: this.git(['rev-parse', `${sha}^{tree}`]) },
        parents: this.git(['show', '-s', '--format=%P', sha]).split(' ').filter(Boolean).map(sha => ({ sha })) };
    }
    if (method === 'GET' && path.startsWith('/pulls?state=all')) return this.pulls;
    if (method === 'GET' && path.startsWith('/branches?')) return this.git(['for-each-ref', '--format=%(refname:short)', 'refs/heads']).split('\n').map(name => ({ name }));
    if (method === 'GET' && /^\/pulls\/\d+$/.test(path)) return this.pulls.find(x => x.number === Number(path.split('/').at(-1)));
    if (method === 'GET' && /^\/pulls\/\d+\/reviews\?/.test(path)) return this.reviews;
    if (method === 'GET' && path.includes('/check-runs?')) return { total_count: this.checks.length, check_runs: this.checks };
    if (method === 'GET' && path.startsWith('/issues/')) return this.comments;
    if (method === 'POST' && path === '/git/commits') {
      const sha = this.git(['commit-tree', body.tree, ...body.parents.flatMap(x => ['-p', x])], body.message + '\n'); return { sha };
    }
    if (method === 'POST' && path === '/git/refs') {
      this.git(['update-ref', body.ref, body.sha, '0'.repeat(40)]); return { object: { sha: body.sha } };
    }
    if (method === 'DELETE' && path.startsWith('/git/refs/heads/')) {
      this.git(['update-ref', '-d', `refs/heads/${path.slice('/git/refs/heads/'.length)}`]); return null;
    }
    if (method === 'POST' && path === '/git/trees') {
      const index = join(this.f.home, 'api-index'); const extra = { GIT_INDEX_FILE: index };
      assert.equal(existsSync(index), false);
      try {
        this.git(['read-tree', body.base_tree], undefined, extra);
        for (const file of body.tree) {
          assert.equal(file.type, 'blob');
          const sha = this.git(['hash-object', '-w', '--stdin'], file.content, extra);
          this.git(['update-index', '--add', '--cacheinfo', `${file.mode},${sha},${file.path}`], undefined, extra);
        }
        return { sha: this.git(['write-tree'], undefined, extra) };
      } finally { rmSync(index, { force: true }); }
    }
    if (method === 'POST' && path === '/pulls') {
      assert.equal(body.maintainer_can_modify, false);
      const pr = { number: this.pulls.length + 1, state: 'open', merged_at: null, mergeable: true, body: body.body,
        user: { login: 'board-updater' }, html_url: `https://github.com/${this.board}/pull/${this.pulls.length + 1}`,
        head: { ref: body.head, sha: this.git(['rev-parse', `refs/heads/${body.head}`]), repo: { full_name: this.board } },
        base: { ref: body.base, sha: this.git(['rev-parse', `refs/heads/${body.base}`]), repo: { full_name: this.board } } };
      this.pulls.push(pr); return pr;
    }
    throw new Error(`unexpected offline host operation: ${method} ${path}`);
  }
}
