import { Connector, NodeNotImplementedError } from '../node.types';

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
      execute: async () => { throw new NodeNotImplementedError('github.comment_issue'); },
    },
  ],
};
