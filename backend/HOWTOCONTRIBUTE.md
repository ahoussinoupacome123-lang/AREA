# How to add a service, an Action or a REAction

ENG-EXT: a new node type touches **its own file and one registration line**.
The registry, `about.json`, the workflow validator and the executor read the
declaration; none of them changes. If you find yourself editing one of them to
add a connector, stop and ask Moïse: the interface is missing something.

## 1. Create the connector file

`src/nodes/connectors/<service>.connector.ts`:

```ts
import { Connector } from '../node.types';

export const weather: Connector = {
  service: { id: 'weather', name: 'Weather', auth: 'none' }, // or 'oauth2'
  actions: [
    {
      id: 'weather.rain_forecast',            // <service>.<snake_case>, unique
      name: 'Rain is forecast tomorrow',
      params: [{ id: 'city', type: 'string', required: true }],
      publishes: [{ id: 'city', type: 'string' }, { id: 'mm', type: 'integer' }],
      // poll(ctx) => Occurrence[]  — called by the hook scheduler (M19).
      // Return a stable `id` per occurrence: it is what deduplicates it.
    },
  ],
  reactions: [
    {
      id: 'weather.log',
      name: 'Write a line in the log',
      params: [{ id: 'text', type: 'string', required: true }],
      publishes: [],
      execute: async (ctx) => {
        // ctx.params are already substituted ({{ }} replaced by data).
        // For an OAuth2 service: const token = await ctx.accessToken();
        return {}; // the values declared in `publishes`
      },
    },
  ],
};
```

Rules the registry enforces at start-up (the tests fail otherwise):

- ids are lower `snake_case`; node type ids are `<service>.<name>`;
- no id is registered twice, no key is declared twice;
- every REAction has an `execute()`.

Rules you must follow yourself:

- **Declare every key you publish.** A key not in `publishes` cannot be
  referenced: the validator refuses it at save time.
- **Throw, don't return an error value.** Throw an error with a `code`
  (`SERVICE_NOT_CONNECTED`, or your own `UPPER_SNAKE` code): the executor records
  it on the run and stops. Add any new code to `docs/api-contract.md` §4.
- **Never evaluate a param.** Params are data: no `eval`, no template engine.

## 2. Register it

In `src/nodes/connectors/index.ts`, import it and add it to `CONNECTORS`.
That is the only line outside your file.

## 3. For an OAuth2 service

Add its endpoints to `STATIC` in `src/services/oauth-providers.ts`, and its
`<SERVICE>_CLIENT_ID` / `<SERVICE>_CLIENT_SECRET` to `.env.example`. Register
`${PUBLIC_URL}/api/v1/oauth/<service>/callback` as the redirect URI with the
provider.

## 4. Check

```sh
npm test                                   # registry checks + every test
npm run build && npm run openapi:export    # only if you changed a DTO
curl localhost:8080/api/v1/about.json      # your node is listed
```

Your commit should show only `connectors/<service>.connector.ts` and one line
in `connectors/index.ts` (plus `oauth-providers.ts` and `.env.example` for an
OAuth2 service). That diff is the evidence for ENG-EXT.
