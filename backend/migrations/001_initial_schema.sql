-- 001 — Initial schema (WBS M10). Owner: Alexis.
--
-- Shapes follow the four storage interfaces of the server
-- (auth/users.repository.ts, services/subscriptions.repository.ts,
-- workflows/repositories.ts) and docs/api-contract.md:
--   §3   UUID identifiers, snake_case, timestamptz (UTC on the wire)
--   §6   workflow structure: one trigger, at most one condition, two branches
--   §8.1 refresh tokens stored as a hash only
--   §8.2 delegated OAuth2 tokens stored encrypted (SEC-CRYPTO), never in clear
--   §8.3 runs: outcome success / failed / rejected / running, per-node attempts
--   §8.4 cursor pagination, newest first
--
-- Rule: a migration that has been applied anywhere is never edited. Changes go
-- in a new numbered file.

-- ---------------------------------------------------------------------------
-- Accounts and sessions
-- ---------------------------------------------------------------------------

CREATE TABLE users (
    id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    email         text        NOT NULL CHECK (email = lower(btrim(email)) AND email <> ''),
    password_hash text        NOT NULL,
    confirmed     boolean     NOT NULL DEFAULT false,
    created_at    timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT users_email_key UNIQUE (email)
);

-- One-time tokens. Only the SHA-256 of the token is stored: a stolen database
-- gives no usable link or session.
CREATE TABLE confirmation_tokens (
    hash       text        PRIMARY KEY,
    user_id    uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    expires_at timestamptz NOT NULL
);

CREATE TABLE refresh_tokens (
    hash       text        PRIMARY KEY,
    user_id    uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    expires_at timestamptz NOT NULL
);
CREATE INDEX refresh_tokens_user_idx ON refresh_tokens (user_id);

-- ---------------------------------------------------------------------------
-- Delegated OAuth2 credentials (one row per user and service)
-- ---------------------------------------------------------------------------

CREATE TABLE service_connections (
    user_id           uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    service           text        NOT NULL,
    -- SEC-CRYPTO: ciphertext only (AES-256-GCM, key outside the database).
    access_token_enc  bytea       NOT NULL,
    refresh_token_enc bytea,
    expires_at        timestamptz,           -- NULL: the provider gives no expiry
    -- A refresh refused by the provider marks the connection revoked
    -- (api-contract.md §4, SERVICE_NOT_CONNECTED).
    status            text        NOT NULL DEFAULT 'active'
                                  CHECK (status IN ('active', 'revoked')),
    connected_at      timestamptz NOT NULL DEFAULT now(),
    updated_at        timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, service)
);

-- ---------------------------------------------------------------------------
-- Workflows and their nodes
-- ---------------------------------------------------------------------------

CREATE TABLE workflows (
    id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id    uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    name       text        NOT NULL CHECK (btrim(name) <> ''),
    enabled    boolean     NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);
-- Cursor pagination of a user's workflows (stable order: oldest first).
CREATE INDEX workflows_user_cursor_idx ON workflows (user_id, created_at, id);
-- The hook scheduler reads every enabled workflow.
CREATE INDEX workflows_enabled_idx ON workflows (id) WHERE enabled;

-- The trigger is stored as a node too (node_id 'trigger'), so every
-- {{ node.key }} reference points at a row of this table.
CREATE TABLE nodes (
    workflow_id  uuid    NOT NULL REFERENCES workflows (id) ON DELETE CASCADE,
    node_id      text    NOT NULL CHECK (node_id ~ '^[a-z][a-z0-9_]*$'),
    position     integer NOT NULL CHECK (position >= 0),   -- order in the API's nodes array
    type         text    NOT NULL CHECK (type IN ('trigger', 'condition', 'reaction')),
    -- action_id for the trigger, reaction_id for a reaction, expression for a condition
    component_id text    NOT NULL CHECK (component_id <> ''),
    params       jsonb   NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(params) = 'object'),
    next         text,
    on_true      text,
    on_false     text,
    PRIMARY KEY (workflow_id, node_id),
    CONSTRAINT nodes_position_key UNIQUE (workflow_id, position),

    -- The trigger is the node called 'trigger', and only it.
    CONSTRAINT nodes_trigger_id CHECK ((type = 'trigger') = (node_id = 'trigger')),
    -- Only a condition has two branches; a condition has no linear successor.
    -- An empty branch (NULL) is valid and ends the run (api-contract.md §7).
    CONSTRAINT nodes_branches CHECK (
        (type = 'condition' AND next IS NULL)
        OR (type <> 'condition' AND on_true IS NULL AND on_false IS NULL)
    ),
    -- No node points at itself.
    CONSTRAINT nodes_no_self_loop CHECK (
        node_id IS DISTINCT FROM next
        AND node_id IS DISTINCT FROM on_true
        AND node_id IS DISTINCT FROM on_false
    ),
    -- Every link targets a node of the same workflow. Deferred to the end of
    -- the transaction, so a workflow is saved as a whole, in any order.
    CONSTRAINT nodes_next_fkey FOREIGN KEY (workflow_id, next)
        REFERENCES nodes (workflow_id, node_id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
    CONSTRAINT nodes_on_true_fkey FOREIGN KEY (workflow_id, on_true)
        REFERENCES nodes (workflow_id, node_id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
    CONSTRAINT nodes_on_false_fkey FOREIGN KEY (workflow_id, on_false)
        REFERENCES nodes (workflow_id, node_id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED
);
-- Exactly one trigger and at most one condition per workflow (subject, page 6).
-- There is deliberately no limit on the number of reactions.
CREATE UNIQUE INDEX nodes_one_trigger_idx   ON nodes (workflow_id) WHERE type = 'trigger';
CREATE UNIQUE INDEX nodes_one_condition_idx ON nodes (workflow_id) WHERE type = 'condition';

-- ---------------------------------------------------------------------------
-- Hooks: deduplication of detected occurrences
-- ---------------------------------------------------------------------------

-- "An Action occurrence triggers at most one run" (api-contract.md §8.3).
-- INSERT ... ON CONFLICT DO NOTHING returns no row for an occurrence already seen,
-- and the guarantee survives a server restart.
CREATE TABLE hook_events (
    workflow_id uuid        NOT NULL REFERENCES workflows (id) ON DELETE CASCADE,
    external_id text        NOT NULL,
    seen_at     timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (workflow_id, external_id)
);

-- ---------------------------------------------------------------------------
-- Runs
-- ---------------------------------------------------------------------------

CREATE TABLE runs (
    id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    workflow_id uuid        NOT NULL REFERENCES workflows (id) ON DELETE CASCADE,
    -- Denormalised so "GET /runs" is one indexed query, scoped to the user.
    user_id     uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    outcome     text        NOT NULL CHECK (outcome IN ('success', 'failed', 'rejected', 'running')),
    started_at  timestamptz NOT NULL DEFAULT now(),
    finished_at timestamptz,
    -- The occurrence that started the run, when a hook did.
    external_id text,
    CONSTRAINT runs_finished CHECK ((outcome = 'running') = (finished_at IS NULL)),
    CONSTRAINT runs_time_order CHECK (finished_at IS NULL OR finished_at >= started_at)
);
-- Cursor pagination, newest first (api-contract.md §8.4).
CREATE INDEX runs_user_cursor_idx     ON runs (user_id, started_at DESC, id DESC);
CREATE INDEX runs_workflow_cursor_idx ON runs (workflow_id, started_at DESC, id DESC);

CREATE TABLE run_nodes (
    run_id     uuid    NOT NULL REFERENCES runs (id) ON DELETE CASCADE,
    node_id    text    NOT NULL,
    position   integer NOT NULL CHECK (position >= 0),
    outcome    text    NOT NULL CHECK (outcome IN ('success', 'failed', 'skipped')),
    error_code text,
    attempts   integer NOT NULL DEFAULT 1 CHECK (attempts >= 0),   -- ENG-RETRY
    PRIMARY KEY (run_id, node_id),
    CONSTRAINT run_nodes_error_when_failed CHECK ((outcome = 'failed') = (error_code IS NOT NULL))
);
