-- 003: idempotency of side effects (ENG-RETRY, F14). Owner: Alexis, for Murchid.
--
-- Before calling a provider, the executor claims the effect: one row per
-- (run, node), written 'in_flight' BEFORE the call. Every attempt of the same
-- node derives the same key, so a retry that finds the row knows the effect
-- may already have happened (e.g. Gmail accepted the mail, the answer was
-- lost) and does not repeat it. The insert is ON CONFLICT DO NOTHING; the
-- caller reads the row back to learn who holds it.
--
-- The row survives a server restart: that is the duplicate the in-memory
-- version could not rule out. Expired rows are deleted at start-up.

CREATE TABLE effect_claims (
    -- Derived from (run_id, node_id) only, never from the attempt number.
    key        text        PRIMARY KEY CHECK (length(key) BETWEEN 1 AND 200),
    run_id     uuid        NOT NULL REFERENCES runs (id) ON DELETE CASCADE,
    node_id    text        NOT NULL CHECK (node_id ~ '^[a-z][a-z0-9_]{0,39}$'),
    state      text        NOT NULL DEFAULT 'in_flight' CHECK (state IN ('in_flight', 'done')),
    -- What the provider gave back (e.g. the Gmail message id), once done.
    result     jsonb,
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL DEFAULT now() + interval '24 hours',
    CONSTRAINT effect_claims_result_when_done CHECK (state = 'done' OR result IS NULL),
    CONSTRAINT effect_claims_expiry CHECK (expires_at > created_at)
);

-- The start-up clean-up: DELETE ... WHERE expires_at <= now().
CREATE INDEX effect_claims_expires_at ON effect_claims (expires_at);
