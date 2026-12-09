// Discord — REActions only: no Action, so no privileged "message content"
// intent is needed (services.md, "Known risks").
import { Connector, NodeNotImplementedError } from '../node.types';

export const discord: Connector = {
  service: { id: 'discord', name: 'Discord', auth: 'oauth2' },
  actions: [],
  reactions: [
    {
      id: 'discord.send_message',
      name: 'Post a message in a channel',
      params: [
        { id: 'channel', type: 'string', required: true },
        { id: 'text', type: 'string', required: true },
      ],
      publishes: [],
      execute: async () => { throw new NodeNotImplementedError('discord.send_message'); }, // M22
    },
  ],
};
