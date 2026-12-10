-- 002 — The trigger's node id is chosen by the client (WBS M11). Owner: Alexis.
--
-- 001 required the trigger to be called 'trigger'. The server, which is the
-- source of truth for the API (api-contract.md §1), accepts any node id that
-- matches /^[a-z][a-z0-9_]{0,39}$/ for the trigger too (workflow.dto.ts), and
-- references follow that id ({{ my_trigger.subject }}). Keeping the 001 rule
-- would refuse workflows the API accepts.
--
-- Still enforced: exactly one trigger per workflow (nodes_one_trigger_idx), and
-- node ids now carry the same 40-character limit as the API.

ALTER TABLE nodes DROP CONSTRAINT nodes_trigger_id;

ALTER TABLE nodes DROP CONSTRAINT nodes_node_id_check;
ALTER TABLE nodes ADD CONSTRAINT nodes_node_id_format CHECK (node_id ~ '^[a-z][a-z0-9_]{0,39}$');
