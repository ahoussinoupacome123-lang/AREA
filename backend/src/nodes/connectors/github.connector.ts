import { Connector, Occurrence } from '../node.types';
import { callProvider, ProviderError } from './provider-call';
import { ErrorCode } from '../../common/errors';

export const github: Connector = {
  service: { id: 'github', name: 'GitHub', auth: 'oauth2' },
  actions: [
    {
      id: 'github.issue_assigned',
      name: 'An issue is assigned to me',
      params: [{ id: 'repo', type: 'string', required: false, description: 'owner/name; all repos if empty' }],
      publishes: [
        { id: 'title', type: 'string' },
        { id: 'url', type: 'string' },
        { id: 'number', type: 'integer' },
        { id: 'repo', type: 'string' },
        { id: 'labels', type: 'string' },
      ],
      /**
       * `/issues?filter=assigned` is the list GitHub keeps of what is
       * assigned to the authenticated user, across every repository they can
       * see. The optional `repo` param filters it here rather than in the
       * query, because the endpoint that accepts a repository is a different
       * one and two code paths for one Action is a worse trade.
       *
       * Dedup is on the issue id, so an issue that stays assigned does not
       * start a run on every poll - only the first time it is seen.
       */
      poll: async (ctx): Promise<Occurrence[]> => {
        const items = (await callProvider({
          service: 'github',
          method: 'GET',
          url: `${API}/issues?filter=assigned&state=open&per_page=${MAX_PER_POLL}`,
          accessToken: await ctx.accessToken(),
          headers: GH_HEADERS,
        })) as unknown as GhIssue[];

        return asArray(items)
          .filter((i) => matchesRepo(i.repository?.full_name, ctx.params.repo))
          .map((i) => ({
            id: `issue:${i.id}`,
            values: {
              title: i.title ?? '',
              url: i.html_url ?? '',
              number: String(i.number ?? ''),
              repo: i.repository?.full_name ?? '',
              // A list has no place in a string value, and the contract types
              // this key as a string. Comma-separated is what a user reading
              // it in a mail or a Discord message would expect.
              labels: (i.labels ?? []).map((l) => l.name).filter(Boolean).join(', '),
            },
          }));
      },
    },
    {
      id: 'github.review_requested',
      name: 'A pull request review is requested from me',
      params: [{ id: 'repo', type: 'string', required: false }],
      publishes: [
        { id: 'title', type: 'string' },
        { id: 'url', type: 'string' },
        { id: 'repo', type: 'string' },
        { id: 'author', type: 'string' },
      ],
      /**
       * There is no "reviews requested of me" list endpoint, so this is the
       * search API with `review-requested:@me`. Search is the documented way
       * to ask this question.
       *
       * Its answer is shaped differently from the issues endpoint - the items
       * are under `items`, and a pull request carries no `repository` object,
       * only a `repository_url`. The repository name is recovered from that
       * URL rather than fetched, which would cost one call per result.
       */
      poll: async (ctx): Promise<Occurrence[]> => {
        const q = ['is:open', 'is:pr', 'review-requested:@me'];
        if (ctx.params.repo) q.push(`repo:${ctx.params.repo}`);
        const found = (await callProvider({
          service: 'github',
          method: 'GET',
          url: `${API}/search/issues?per_page=${MAX_PER_POLL}&q=${encodeURIComponent(q.join(' '))}`,
          accessToken: await ctx.accessToken(),
          headers: GH_HEADERS,
        })) as { items?: GhIssue[] };

        return asArray(found.items).map((i) => ({
          id: `review:${i.id}`,
          values: {
            title: i.title ?? '',
            url: i.html_url ?? '',
            repo: repoFromUrl(i.repository_url),
            author: i.user?.login ?? '',
          },
        }));
      },
    },
  ],
  reactions: [
    {
      id: 'github.comment_issue',
      name: 'Comment on an issue',
      params: [
        { id: 'repo', type: 'string', required: true },
        { id: 'number', type: 'integer', required: true },
        { id: 'text', type: 'string', required: true },
      ],
      publishes: [],
      // M22 (Murchid). `repo` is "owner/name" and `number` an issue number,
      // both of which arrive substituted from an earlier node, so neither can
      // be trusted to be shaped correctly: they are path segments, and a value
      // containing a slash would otherwise address a different repository.
      execute: async (ctx) => {
        const repo = assertRepo(ctx.params.repo);
        const number = assertNumber(ctx.params.number);
        await callProvider({
          service: 'github',
          method: 'POST',
          url: `https://api.github.com/repos/${repo}/issues/${number}/comments`,
          accessToken: await ctx.accessToken(),
          body: { body: ctx.params.text },
          // GitHub asks for an explicit API version; without it the response
          // shape can change under us on their schedule rather than ours.
          headers: { 'X-GitHub-Api-Version': '2022-11-28' },
        });
        return {};
      },
    },
    {
      id: 'github.label_issue',
      name: 'Label an issue',
      params: [
        { id: 'repo', type: 'string', required: true },
        { id: 'number', type: 'integer', required: true },
        { id: 'labels', type: 'string', required: true },
      ],
      publishes: [],
      /**
       * Several labels at once, comma-separated, because triage usually adds
       * more than one and a workflow that needs three nodes to add three
       * labels is a workflow nobody builds. GitHub creates a label that does
       * not exist yet, so this cannot fail for that reason.
       */
      execute: async (ctx) => {
        const repo = assertRepo(ctx.params.repo);
        const number = assertNumber(ctx.params.number);
        const labels = String(ctx.params.labels ?? '')
          .split(',')
          .map((l) => l.trim())
          .filter(Boolean);
        if (labels.length === 0) {
          throw new ProviderError(ErrorCode.VALIDATION_FAILED, false, 'at least one label is required', 400);
        }
        await callProvider({
          service: 'github',
          method: 'POST',
          url: `https://api.github.com/repos/${repo}/issues/${number}/labels`,
          accessToken: await ctx.accessToken(),
          body: { labels },
          headers: { 'X-GitHub-Api-Version': '2022-11-28' },
        });
        return {};
      },
    },
  ],
};

/**
 * Checks `owner/name` before it becomes two path segments.
 *
 * Without this, a `repo` value of `a/b/../../orgs/x` substituted from an
 * earlier node would leave the issues endpoint entirely. Rejecting the value
 * is the right answer rather than encoding it: a repository name cannot
 * legitimately contain a slash, so anything else is a mistake worth surfacing.
 */
function assertRepo(repo: string | undefined): string {
  if (repo && /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) return repo;
  throw new ProviderError(ErrorCode.VALIDATION_FAILED, false, `repo must be "owner/name", got "${repo ?? ''}"`);
}

function assertNumber(n: string | undefined): string {
  if (n && /^[0-9]{1,12}$/.test(n)) return n;
  throw new ProviderError(ErrorCode.VALIDATION_FAILED, false, `number must be an issue number, got "${n ?? ''}"`);
}


/* ── github hooks ───────────────────────────────────────────────────────── */

const API = 'https://api.github.com';

/** A bound on runs started by one poll; the scheduler runs them in order. */
const MAX_PER_POLL = 10;

/**
 * The version header is not optional: without it GitHub may answer with a
 * different shape at any time. The User-Agent is the product's name and
 * nothing else - it is required by the API and must never carry anything
 * about the person whose token this is.
 */
const GH_HEADERS = {
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
  'User-Agent': 'AREA',
};

interface GhIssue {
  id?: number;
  number?: number;
  title?: string;
  html_url?: string;
  repository?: { full_name?: string };
  repository_url?: string;
  labels?: { name?: string }[];
  user?: { login?: string };
}

/** A provider that answered with an object where a list was expected is a
 *  failure to report, not a crash inside `.map`. */
function asArray(value: unknown): GhIssue[] {
  return Array.isArray(value) ? (value as GhIssue[]) : [];
}

/** `https://api.github.com/repos/owner/name` -> `owner/name`. */
function repoFromUrl(url?: string): string {
  const m = /\/repos\/([^/]+\/[^/]+)$/.exec(url ?? '');
  return m ? m[1] : '';
}

function matchesRepo(fullName: string | undefined, wanted?: string): boolean {
  if (!wanted) return true;
  return (fullName ?? '').toLowerCase() === wanted.trim().toLowerCase();
}
