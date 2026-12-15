"""Summarises about.json on stdin: what the clients build themselves from."""
import json
import sys

d = json.load(sys.stdin)
services = d["services"]
actions = [(a["id"], a.get("pollable")) for s in services for a in s["actions"]]
reactions = [r["id"] for s in services for r in s["reactions"]]
conditions = [c["id"] for c in d.get("conditions", [])]

print(f'   schema_version {d["schema_version"]}, {len(services)} services, '
      f'{len(actions)} Actions, {len(reactions)} REActions, {len(conditions)} conditions')
for sid, pollable in actions:
    print(f'     Action    {sid:<26} pollable={pollable}')
for rid in reactions:
    print(f'     REAction  {rid}')
print(f'     conditions: {", ".join(conditions)}')
