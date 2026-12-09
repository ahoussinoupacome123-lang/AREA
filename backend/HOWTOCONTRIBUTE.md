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

## 3b. Calling the provider from `execute()` or `poll()`

**Do not call `fetch` yourself.** Use `callProvider` from
`src/nodes/connectors/provider-call.ts`:

```ts
execute: async (ctx) => {
  await callProvider({
    service: 'github',
    url: `https://api.github.com/repos/${repo}/issues/${number}/comments`,
    accessToken: await ctx.accessToken(),
    body: { body: ctx.params.text },
  });
  return {};
},
```

It gives you four things you would otherwise have to get right again, and one
of them is not a convenience:

- a timeout, which `fetch` does not have, so a silent provider cannot hold a
  run open forever;
- a stable error code the clients already translate, instead of the provider's
  English prose;
- **a retryable / not-retryable verdict**, which ENG-RETRY reads. Only your
  call site knows that a 429 is worth repeating and a 404 never is, so a
  hand-rolled `fetch` silently opts your node out of retries;
- no token in any log or error message.

Two rules for the values you receive. `ctx.params` arrive **substituted from
earlier nodes**, which means from a third party's mail subject or issue title:

1. **Validate anything that becomes part of a URL path.** See `assertRepo` in
   `github.connector.ts`: a `repo` containing a slash would address a different
   repository.
2. **Validate anything that becomes protocol text.** See `mail.ts`: a newline
   in a mail subject does not make a strange subject, it adds a mail header —
   `"Hi\nBcc: everyone@example.com"` adds a recipient. Same class of mistake
   as SQL injection, in a format nobody thinks of as a query language.

A `poll()` must **not** throw on a malformed parameter: it runs unattended
every minute with nobody reading its output. Return `[]` and let the save-time
validator refuse the value once, to the user's face. See `timer.connector.ts`.

## 4. Check

```sh
npm test                                   # registry checks + every test
npm run build && npm run openapi:export    # only if you changed a DTO
curl localhost:8080/api/v1/about.json      # your node is listed
```

Your commit should show only `connectors/<service>.connector.ts` and one line
in `connectors/index.ts` (plus `oauth-providers.ts` and `.env.example` for an
OAuth2 service). That diff is the evidence for ENG-EXT.
