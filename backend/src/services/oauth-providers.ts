// OAuth2 settings per service (M21). Client ids and secrets come from the
// environment only. A service whose credentials are missing is simply not
// connectable on this server: /oauth/{service}/start answers NOT_IMPLEMENTED.

export interface OAuthProvider {
  service: string;
  authorizeUrl: string;
  tokenUrl: string;
  scopes: string[];
  clientId: string;
  clientSecret: string;
  /** PKCE (S256) between our server and the provider, where supported. */
  pkce: boolean;
  /** Notion wants HTTP Basic credentials and a JSON body. */
  tokenAuth: 'body' | 'basic-json';
  extraAuthorizeParams?: Record<string, string>;
}

type Static = Omit<OAuthProvider, 'clientId' | 'clientSecret'>;

const STATIC: Static[] = [
  {
    service: 'google',
    authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    scopes: [
      'https://www.googleapis.com/auth/gmail.modify',
      'https://www.googleapis.com/auth/drive.file',
      'https://www.googleapis.com/auth/calendar.events',
    ],
    pkce: true,
    tokenAuth: 'body',
    // offline + consent: Google only returns a refresh token this way, and the
    // hooks run while the user is away.
    extraAuthorizeParams: { access_type: 'offline', prompt: 'consent' },
  },
  {
    service: 'github',
    authorizeUrl: 'https://github.com/login/oauth/authorize',
    tokenUrl: 'https://github.com/login/oauth/access_token',
    scopes: ['repo'],
    pkce: true,
    tokenAuth: 'body',
  },
  {
    service: 'discord',
    authorizeUrl: 'https://discord.com/oauth2/authorize',
    tokenUrl: 'https://discord.com/api/oauth2/token',
    scopes: ['identify', 'bot'],
    pkce: false,
    tokenAuth: 'body',
    // Send Messages permission for the bot added to the user's server.
    extraAuthorizeParams: { permissions: '2048' },
  },
  {
    service: 'notion',
    authorizeUrl: 'https://api.notion.com/v1/oauth/authorize',
    tokenUrl: 'https://api.notion.com/v1/oauth/token',
    scopes: [],
    pkce: false,
    tokenAuth: 'basic-json',
    extraAuthorizeParams: { owner: 'user' },
  },
];

export const OAUTH_PROVIDERS = Symbol('OAUTH_PROVIDERS');

export function providersFromEnv(env: NodeJS.ProcessEnv = process.env): OAuthProvider[] {
  return STATIC.flatMap((p) => {
    const prefix = p.service.toUpperCase();
    const clientId = env[`${prefix}_CLIENT_ID`];
    const clientSecret = env[`${prefix}_CLIENT_SECRET`];
    return clientId && clientSecret ? [{ ...p, clientId, clientSecret }] : [];
  });
}
