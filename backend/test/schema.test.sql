-- Schema v1 checks (M10): every rule the database enforces, tried for real.
-- Each "expect_error" block must FAIL with the given SQLSTATE; if the database
-- accepts the statement, the test stops with "FAIL: ...".
-- Run by ops/db/test-schema.sh against a throw-away PostgreSQL 17.
\set ON_ERROR_STOP on
SET client_min_messages = warning;

CREATE FUNCTION pg_temp.expect_error(label text, stmt text, state text) RETURNS void AS $$
BEGIN
    BEGIN
        EXECUTE stmt;
    EXCEPTION WHEN OTHERS THEN
        IF SQLSTATE = state THEN
            RAISE WARNING 'ok   %', label;
            RETURN;
        END IF;
        RAISE EXCEPTION 'FAIL: % raised % (%), expected %', label, SQLSTATE, SQLERRM, state;
    END;
    RAISE EXCEPTION 'FAIL: % was accepted', label;
END $$ LANGUAGE plpgsql;

CREATE FUNCTION pg_temp.ok(label text) RETURNS void AS $$
BEGIN RAISE WARNING 'ok   %', label; END $$ LANGUAGE plpgsql;

-- Fixtures ------------------------------------------------------------------
INSERT INTO users (id, email, password_hash)
VALUES ('00000000-0000-4000-8000-000000000001', 'alice@example.com', 'x');
INSERT INTO workflows (id, user_id, name)
VALUES ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-000000000001', 'Invoice mail triage');

-- A valid workflow: trigger -> condition -> (true: 2 reactions | false: 1 reaction),
-- inserted in an order where links point forward: the deferred keys allow it.
BEGIN;
INSERT INTO nodes (workflow_id, node_id, position, type, component_id, params, next, on_true, on_false) VALUES
 ('00000000-0000-4000-8000-0000000000a1', 'trigger', 0, 'trigger',   'gmail.new_mail',        '{}', 'node_1', NULL, NULL),
 ('00000000-0000-4000-8000-0000000000a1', 'node_1',  1, 'condition', 'text.contains',         '{"value":"{{ trigger.subject }}","needle":"invoice"}', NULL, 'node_2', 'node_4'),
 ('00000000-0000-4000-8000-0000000000a1', 'node_2',  2, 'reaction',  'drive.save_attachment', '{}', 'node_3', NULL, NULL),
 ('00000000-0000-4000-8000-0000000000a1', 'node_3',  3, 'reaction',  'discord.send_message',  '{}', NULL, NULL, NULL),
 ('00000000-0000-4000-8000-0000000000a1', 'node_4',  4, 'reaction',  'gmail.add_label',       '{}', NULL, NULL, NULL);
COMMIT;
SELECT pg_temp.ok('valid workflow with a condition and two branches is saved');

-- Accounts --------------------------------------------------------------------
SELECT pg_temp.expect_error('duplicate email refused',
  $q$INSERT INTO users (email, password_hash) VALUES ('alice@example.com', 'y')$q$, '23505');
SELECT pg_temp.expect_error('non-normalised email refused',
  $q$INSERT INTO users (email, password_hash) VALUES ('Bob@Example.com ', 'y')$q$, '23514');

-- Credentials: never in clear -------------------------------------------------
SELECT pg_temp.expect_error('connection without a ciphertext refused',
  $q$INSERT INTO service_connections (user_id, service, access_token_enc)
     VALUES ('00000000-0000-4000-8000-000000000001', 'google', NULL)$q$, '23502');
SELECT pg_temp.expect_error('unknown connection status refused',
  $q$INSERT INTO service_connections (user_id, service, access_token_enc, status)
     VALUES ('00000000-0000-4000-8000-000000000001', 'google', '\x00', 'paused')$q$, '23514');

-- Workflow structure (subject page 6, api-contract §6) ------------------------
SELECT pg_temp.expect_error('second condition refused',
  $q$INSERT INTO nodes (workflow_id, node_id, position, type, component_id, on_true)
     VALUES ('00000000-0000-4000-8000-0000000000a1', 'node_5', 5, 'condition', 'text.contains', 'node_4')$q$, '23505');
SELECT pg_temp.expect_error('second trigger refused',
  $q$INSERT INTO nodes (workflow_id, node_id, position, type, component_id)
     VALUES ('00000000-0000-4000-8000-0000000000a1', 'trigger_2', 5, 'trigger', 'timer.weekly_at')$q$, '23505');
SELECT pg_temp.expect_error('node id longer than the API allows (40) refused',
  $q$INSERT INTO nodes (workflow_id, node_id, position, type, component_id)
     VALUES ('00000000-0000-4000-8000-0000000000a1', repeat('n', 41), 5, 'reaction', 'gmail.send_mail')$q$, '23514');
SELECT pg_temp.expect_error('reaction with branches refused',
  $q$INSERT INTO nodes (workflow_id, node_id, position, type, component_id, on_true)
     VALUES ('00000000-0000-4000-8000-0000000000a1', 'node_5', 5, 'reaction', 'gmail.send_mail', 'node_4')$q$, '23514');
SELECT pg_temp.expect_error('condition with a linear successor refused',
  $q$UPDATE nodes SET next = 'node_3'
     WHERE workflow_id = '00000000-0000-4000-8000-0000000000a1' AND node_id = 'node_1'$q$, '23514');
SELECT pg_temp.expect_error('node pointing at itself refused',
  $q$UPDATE nodes SET next = 'node_3'
     WHERE workflow_id = '00000000-0000-4000-8000-0000000000a1' AND node_id = 'node_3'$q$, '23514');
SELECT pg_temp.expect_error('link to a node that does not exist refused (at commit)',
  $q$INSERT INTO nodes (workflow_id, node_id, position, type, component_id, next)
     VALUES ('00000000-0000-4000-8000-0000000000a1', 'node_5', 5, 'reaction', 'gmail.send_mail', 'node_99');
     SET CONSTRAINTS ALL IMMEDIATE$q$, '23503');
SELECT pg_temp.expect_error('parameters that are not an object refused',
  $q$INSERT INTO nodes (workflow_id, node_id, position, type, component_id, params)
     VALUES ('00000000-0000-4000-8000-0000000000a1', 'node_5', 5, 'reaction', 'gmail.send_mail', '[1,2]')$q$, '23514');
SELECT pg_temp.expect_error('node of a workflow that does not exist refused',
  $q$INSERT INTO nodes (workflow_id, node_id, position, type, component_id)
     VALUES ('00000000-0000-4000-8000-0000000000ff', 'trigger', 0, 'trigger', 'gmail.new_mail')$q$, '23503');

-- Four reactions are not a maximum: chain eight more after node_3.
DO $$
DECLARE i int;
BEGIN
  FOR i IN 5..12 LOOP
    INSERT INTO nodes (workflow_id, node_id, position, type, component_id, next)
    VALUES ('00000000-0000-4000-8000-0000000000a1', 'node_' || i, i, 'reaction', 'discord.send_message',
            CASE WHEN i < 12 THEN 'node_' || (i + 1) END);
  END LOOP;
  UPDATE nodes SET next = 'node_5'
   WHERE workflow_id = '00000000-0000-4000-8000-0000000000a1' AND node_id = 'node_3';
END $$;
SELECT pg_temp.ok('a branch of 10 reactions is accepted (no structural maximum)');

-- Hooks: an occurrence triggers at most one run -------------------------------
DO $$
DECLARE n int;
BEGIN
  INSERT INTO hook_events (workflow_id, external_id)
  VALUES ('00000000-0000-4000-8000-0000000000a1', 'msg-42') ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN RAISE EXCEPTION 'FAIL: first occurrence not recorded'; END IF;
  INSERT INTO hook_events (workflow_id, external_id)
  VALUES ('00000000-0000-4000-8000-0000000000a1', 'msg-42') ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 0 THEN RAISE EXCEPTION 'FAIL: the same occurrence was recorded twice'; END IF;
END $$;
SELECT pg_temp.ok('the same occurrence is recorded once (ON CONFLICT returns 0 rows)');

-- Runs (api-contract §8.3) ----------------------------------------------------
INSERT INTO runs (id, workflow_id, user_id, outcome, started_at, finished_at)
VALUES ('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-0000000000a1',
        '00000000-0000-4000-8000-000000000001', 'failed', now() - interval '1 minute', now());
INSERT INTO run_nodes (run_id, node_id, position, outcome, error_code, attempts) VALUES
 ('00000000-0000-4000-8000-0000000000b1', 'trigger', 0, 'success', NULL, 1),
 ('00000000-0000-4000-8000-0000000000b1', 'node_1',  1, 'failed', 'RUN_MISSING_VALUE', 1),
 ('00000000-0000-4000-8000-0000000000b1', 'node_2',  2, 'skipped', NULL, 0);
SELECT pg_temp.ok('a failed run with per-node outcomes is saved');

SELECT pg_temp.expect_error('outcome "succeeded" refused (contract says "success")',
  $q$INSERT INTO runs (workflow_id, user_id, outcome, finished_at)
     VALUES ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-000000000001', 'succeeded', now())$q$, '23514');
SELECT pg_temp.expect_error('finished run without finished_at refused',
  $q$INSERT INTO runs (workflow_id, user_id, outcome)
     VALUES ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-000000000001', 'success')$q$, '23514');
SELECT pg_temp.expect_error('failed node without an error code refused',
  $q$INSERT INTO run_nodes (run_id, node_id, position, outcome)
     VALUES ('00000000-0000-4000-8000-0000000000b1', 'node_3', 3, 'failed')$q$, '23514');

-- Effect claims (003, ENG-RETRY idempotency) ---------------------------------
INSERT INTO runs (id, workflow_id, user_id, outcome)
VALUES ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000a1',
        '00000000-0000-4000-8000-000000000001', 'running');
INSERT INTO effect_claims (key, run_id, node_id)
VALUES ('00000000-0000-4000-8000-0000000000c1:send', '00000000-0000-4000-8000-0000000000c1', 'send');
SELECT pg_temp.expect_error('second claim of the same effect refused',
  $q$INSERT INTO effect_claims (key, run_id, node_id)
     VALUES ('00000000-0000-4000-8000-0000000000c1:send', '00000000-0000-4000-8000-0000000000c1', 'send')$q$, '23505');
DO $$
DECLARE n int;
BEGIN
  INSERT INTO effect_claims (key, run_id, node_id)
  VALUES ('00000000-0000-4000-8000-0000000000c1:send', '00000000-0000-4000-8000-0000000000c1', 'send')
  ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 0 THEN RAISE EXCEPTION 'FAIL: ON CONFLICT DO NOTHING inserted % rows', n; END IF;
END $$;
SELECT pg_temp.ok('a retry''s ON CONFLICT DO NOTHING inserts nothing, the first claim stays');
SELECT pg_temp.expect_error('claim for a run that does not exist refused',
  $q$INSERT INTO effect_claims (key, run_id, node_id)
     VALUES ('k2', '00000000-0000-4000-8000-0000000000ff', 'send')$q$, '23503');
SELECT pg_temp.expect_error('unknown claim state refused',
  $q$INSERT INTO effect_claims (key, run_id, node_id, state)
     VALUES ('k3', '00000000-0000-4000-8000-0000000000c1', 'other', 'sent')$q$, '23514');
SELECT pg_temp.expect_error('in-flight claim with a result refused',
  $q$INSERT INTO effect_claims (key, run_id, node_id, result)
     VALUES ('k4', '00000000-0000-4000-8000-0000000000c1', 'other', '{"id":"x"}')$q$, '23514');
UPDATE effect_claims SET state = 'done', result = '{"message_id":"18c2"}'
WHERE key = '00000000-0000-4000-8000-0000000000c1:send';
SELECT pg_temp.ok('a claim becomes done with the provider''s result');

-- Deleting an account leaves nothing behind (PoC T7) ---------------------------
INSERT INTO service_connections (user_id, service, access_token_enc)
VALUES ('00000000-0000-4000-8000-000000000001', 'google', '\x01');
INSERT INTO refresh_tokens (hash, user_id, expires_at)
VALUES ('h', '00000000-0000-4000-8000-000000000001', now() + interval '30 days');
DELETE FROM users WHERE id = '00000000-0000-4000-8000-000000000001';
DO $$
DECLARE leftovers int;
BEGIN
  SELECT (SELECT count(*) FROM workflows) + (SELECT count(*) FROM nodes)
       + (SELECT count(*) FROM runs) + (SELECT count(*) FROM run_nodes)
       + (SELECT count(*) FROM hook_events) + (SELECT count(*) FROM service_connections)
       + (SELECT count(*) FROM refresh_tokens) + (SELECT count(*) FROM effect_claims)
    INTO leftovers;
  IF leftovers <> 0 THEN RAISE EXCEPTION 'FAIL: % rows survived the account deletion', leftovers; END IF;
END $$;
SELECT pg_temp.ok('deleting the account removes its tokens, workflows, nodes, runs, events and effect claims');

\echo 'ALL SCHEMA CHECKS PASSED'
