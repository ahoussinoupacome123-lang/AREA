-- AREA persistence PoC, PostgreSQL side. Each block prints what it tests.
\set ON_ERROR_STOP 0
\set VERBOSITY terse

CREATE TABLE users (
  id            bigserial PRIMARY KEY,
  email         text NOT NULL UNIQUE,
  password_hash text NOT NULL
);
CREATE TABLE service_connections (           -- delegated OAuth2 credentials
  id            bigserial PRIMARY KEY,
  user_id       bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  service       text   NOT NULL,
  access_token  text   NOT NULL,               -- plaintext on purpose: see T8
  refresh_token text,
  expires_at    timestamptz,
  UNIQUE (user_id, service)
);
CREATE TABLE workflows (
  id      bigserial PRIMARY KEY,
  user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name    text   NOT NULL,
  enabled boolean NOT NULL DEFAULT true
);
CREATE TABLE nodes (
  workflow_id bigint NOT NULL REFERENCES workflows(id) ON DELETE CASCADE,
  key         text   NOT NULL,                 -- 'trigger', 'node_2', ...
  kind        text   NOT NULL CHECK (kind IN ('trigger','reaction','condition')),
  type        text   NOT NULL,                 -- 'gmail.new_mail', 'discord.send', ...
  config      jsonb  NOT NULL DEFAULT '{}',
  next_key    text,                            -- linear successor / "then" branch
  else_key    text,                            -- only for the condition node
  PRIMARY KEY (workflow_id, key)
);
CREATE TABLE hook_events (                     -- dedup of detected occurrences
  workflow_id bigint NOT NULL REFERENCES workflows(id) ON DELETE CASCADE,
  external_id text   NOT NULL,
  seen_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workflow_id, external_id)
);

INSERT INTO users(email, password_hash) VALUES ('demo@example.test', 'argon2id$placeholder');
INSERT INTO service_connections(user_id, service, access_token, refresh_token)
VALUES (1, 'google', 'ya29.FAKE-ACCESS-TOKEN-FOR-POC', '1//FAKE-REFRESH-TOKEN');

\echo '=== T1 save a workflow: trigger + condition + 4 reactions, in one transaction'
BEGIN;
INSERT INTO workflows(user_id, name) VALUES (1, 'Invoice mail triage');
INSERT INTO nodes VALUES
 (1,'trigger','trigger','gmail.new_mail','{"from":"billing@"}','cond',NULL),
 (1,'cond','condition','text.contains','{"left":"{{ trigger.subject }}","right":"invoice"}','node_2','node_5'),
 (1,'node_2','reaction','drive.save_attachment','{"file":"{{ trigger.attachment_id }}"}','node_3',NULL),
 (1,'node_3','reaction','sheets.append_row','{"row":["{{ trigger.subject }}","{{ node_2.file_id }}"]}','node_4',NULL),
 (1,'node_4','reaction','discord.send','{"text":"Invoice stored: {{ node_2.file_id }}"}',NULL,NULL),
 (1,'node_5','reaction','gmail.label','{"label":"not-invoice"}',NULL,NULL);
COMMIT;
SELECT count(*) AS nodes_saved FROM nodes WHERE workflow_id = 1;

\echo '=== T2 node pointing to a workflow that does not exist (expect: rejected by FK)'
INSERT INTO nodes VALUES (999,'trigger','trigger','x','{}',NULL,NULL);

\echo '=== T3 node with an unknown kind (expect: rejected by CHECK)'
INSERT INTO nodes VALUES (1,'bad','loop','x','{}',NULL,NULL);

\echo '=== T4 the hook sees the same mail twice (expect: 1 then 0 rows inserted)'
INSERT INTO hook_events(workflow_id, external_id) VALUES (1,'gmail:18c2f') ON CONFLICT DO NOTHING RETURNING 'new event' AS result;
INSERT INTO hook_events(workflow_id, external_id) VALUES (1,'gmail:18c2f') ON CONFLICT DO NOTHING RETURNING 'new event' AS result;

\echo '=== T5 a save fails halfway (expect: rollback, still 1 workflow)'
BEGIN;
INSERT INTO workflows(user_id, name) VALUES (1, 'half saved');
INSERT INTO nodes VALUES (currval('workflows_id_seq'),'trigger','oops','x','{}',NULL,NULL);
COMMIT;
SELECT count(*) AS workflows FROM workflows;

\echo '=== T6 query inside node config (jsonb): workflows triggered by mails from billing@'
SELECT w.name FROM workflows w JOIN nodes n ON n.workflow_id = w.id
WHERE n.kind = 'trigger' AND n.type = 'gmail.new_mail' AND n.config->>'from' = 'billing@';

\echo '=== T7 delete the user (expect: tokens, workflows, nodes, events all gone)'
INSERT INTO users(email, password_hash) VALUES ('other@example.test','x');
DELETE FROM users WHERE email = 'other@example.test';
SELECT (SELECT count(*) FROM service_connections WHERE user_id = 2) AS orphan_tokens,
       (SELECT count(*) FROM workflows WHERE user_id = 2) AS orphan_workflows;
