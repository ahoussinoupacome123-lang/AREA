import { Connector } from '../node.types';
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
