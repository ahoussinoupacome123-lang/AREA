import { Connector, NodeNotImplementedError } from '../node.types';

export const notion: Connector = {
  service: { id: 'notion', name: 'Notion', auth: 'oauth2' },
  // notion.item_added is a stretch Action (services.md): added only once the
  // four committed Actions exist on both clients.
  actions: [],
  reactions: [
    {
      id: 'notion.create_page',
      name: 'Create a page in a database',
      params: [
        { id: 'database', type: 'string', required: true },
        { id: 'title', type: 'string', required: true },
        { id: 'content', type: 'string', required: false },
      ],
      publishes: [{ id: 'page_url', type: 'string' }],
      execute: async () => { throw new NodeNotImplementedError('notion.create_page'); },
    },
  ],
};
