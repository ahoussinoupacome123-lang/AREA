// Discord — REActions only: no Action, so no privileged "message content"
// intent is needed (services.md, "Known risks").
import { Connector } from '../node.types';
import { callProvider, ProviderError } from './provider-call';
import { ErrorCode } from '../../common/errors';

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
      /**
       * Posting uses the APPLICATION'S BOT TOKEN, not the user's OAuth token.
       *
       * This is not a preference. Discord refuses `POST /channels/{id}/messages`
       * to an OAuth2 bearer token: with the user's token the same call answers
       * 200 on `/users/@me` and 401 here — measured on 15/12, which is how this
       * was found. Message endpoints are for bots, under the `Bot` scheme.
       *
       * The user's OAuth grant is still what puts the bot in their server: the
       * authorize call asks for the `bot` scope with the Send Messages
       * permission. So the connection still matters, it is simply not the
       * credential that posts. The token is read at call time rather than at
       * import so a deployment can add it without a rebuild, and so tests can
       * set it.
       */
      execute: async (ctx) => {
        const botToken = process.env.DISCORD_BOT_TOKEN?.trim();
        if (!botToken) {
          throw new ProviderError(
            ErrorCode.NOT_IMPLEMENTED,
            false,
            'posting to Discord needs DISCORD_BOT_TOKEN on this server',
          );
        }
        // A channel is a numeric snowflake. The seeded workflows carried names
        // like "general", which Discord answers with a 404 that reads as if
        // the channel were missing rather than as the wrong kind of value.
        const channel = String(ctx.params.channel ?? '').trim();
        if (!/^[0-9]{5,25}$/.test(channel)) {
          throw new ProviderError(
            ErrorCode.VALIDATION_FAILED,
            false,
            'channel must be a numeric Discord channel id, not its name',
          );
        }
        await callProvider({
          service: 'discord',
          method: 'POST',
          authScheme: 'Bot',
          url: `${DISCORD_API}/channels/${channel}/messages`,
          accessToken: botToken,
          body: { content: ctx.params.text },
        });
        return {};
      },
    },
  ],
};
