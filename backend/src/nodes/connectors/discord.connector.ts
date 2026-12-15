// Discord — REActions only: no Action, so no privileged "message content"
// intent is needed (services.md, "Known risks").
import { Connector } from '../node.types';
import { callProvider } from './provider-call';

const DISCORD_API = 'https://discord.com/api/v10';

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
      execute: async (ctx) => {
        await callProvider({
          service: 'discord',
    method: 'POST',
          url: `${DISCORD_API}/channels/${ctx.params.channel}/messages`,
          accessToken: await ctx.accessToken(),
          body: { content: ctx.params.text },
        });
        return {};
      },
    },
  ],
};
