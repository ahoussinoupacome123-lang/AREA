// AREA persistence PoC, MongoDB side. Same scenarios as postgres.sql.
const area = db.getSiblingDB("area");
area.dropDatabase();
const run = (label, fn) => { print("=== " + label); try { printjson(fn()); } catch (e) { print("ERROR: " + e.codeName + " " + e.message.split("\n")[0]); } };

area.users.insertOne({ _id: 1, email: "demo@example.test", password_hash: "argon2id$placeholder" });
area.service_connections.insertOne({ user_id: 1, service: "google", access_token: "ya29.FAKE-ACCESS-TOKEN-FOR-POC", refresh_token: "1//FAKE-REFRESH-TOKEN" });

run("T1 save a workflow with embedded nodes (one document)", () => area.workflows.insertOne({
  _id: 1, user_id: 1, name: "Invoice mail triage", enabled: true, nodes: [
    { key: "trigger", kind: "trigger", type: "gmail.new_mail", config: { from: "billing@" }, next: "cond" },
    { key: "cond", kind: "condition", type: "text.contains", config: { left: "{{ trigger.subject }}", right: "invoice" }, next: "node_2", else: "node_5" },
    { key: "node_2", kind: "reaction", type: "drive.save_attachment", next: "node_3" },
    { key: "node_3", kind: "reaction", type: "sheets.append_row", next: "node_4" },
    { key: "node_4", kind: "reaction", type: "discord.send" },
    { key: "node_5", kind: "reaction", type: "gmail.label" } ] }).acknowledged);

run("T2 workflow pointing to a user that does not exist (no FK in Mongo)", () => area.workflows.insertOne({ _id: 2, user_id: 999, name: "orphan", nodes: [] }).acknowledged);

run("T3 node with an unknown kind, no $jsonSchema validator", () => area.workflows.updateOne({ _id: 1 }, { $push: { nodes: { key: "bad", kind: "loop" } } }).modifiedCount);
area.workflows.updateOne({ _id: 1 }, { $pull: { nodes: { key: "bad" } } });

area.hook_events.createIndex({ workflow_id: 1, external_id: 1 }, { unique: true });
run("T4a hook sees a mail", () => area.hook_events.insertOne({ workflow_id: 1, external_id: "gmail:18c2f" }).acknowledged);
run("T4b hook sees the same mail again (expect: duplicate key)", () => area.hook_events.insertOne({ workflow_id: 1, external_id: "gmail:18c2f" }).acknowledged);

run("T5 multi-document transaction on the default single-node deployment", () => {
  const s = db.getMongo().startSession(); s.startTransaction();
  s.getDatabase("area").workflows.insertOne({ _id: 3, user_id: 1, name: "half saved" });
  s.commitTransaction(); return "committed"; });

run("T6 query inside node config", () => area.workflows.find({ nodes: { $elemMatch: { kind: "trigger", type: "gmail.new_mail", "config.from": "billing@" } } }, { name: 1, _id: 0 }).toArray());

run("T7 delete the user: what remains?", () => { area.users.deleteOne({ _id: 1 });
  return { orphan_tokens: area.service_connections.countDocuments({ user_id: 1 }), orphan_workflows: area.workflows.countDocuments({ user_id: 1 }) }; });
