# Spike: <technology>

> Rename this folder to the technology name, then delete this line.

| Field | Value |
| ----- | ----- |
| Technology | *(name and version)* |
| Run by | *(member)* |
| Date | *(YYYY-MM-DD)* |
| Agreed timebox | *(minutes, the same for all three spikes)* |
| Time actually spent | *(minutes)* |
| Had used it before | *(no — this is a requirement of the exercise)* |

## Target reached

| Acceptance criterion | Reached | Notes |
| -------------------- | ------- | ----- |
| Server listening on port 8080 | *(yes / no)* | |
| `GET /ping` returns exactly `{"status":"ok"}` | *(yes / no)* | |
| Port read from an environment variable | *(yes / no)* | |

Evidence: *(paste the output of `./spikes/check.sh`)*

```
```

## Where I was when time ran out

*(Required. Be literal: what was working, what was not, what was the next thing
you were about to try.)*

## What consumed the most minutes

*(Required. Installation? Reading documentation? The router? Deserialising JSON?
Reading the environment? Be specific — this is the number that actually
differentiates the three technologies.)*

| What | Minutes (approx.) |
| ---- | ----------------- |
| | |
| | |

## What I would need to go further

*(Required. What would it take to get from here to a real AREA server: an ORM,
an async runtime, a migration tool, an OpenAPI generator, something else?)*

## Surprises

*(Anything that did not match what you expected before starting. This is the
part the jury asks about.)*

## Security notes

*(Anything you noticed about defaults: does it ship with CORS wide open, does it
echo stack traces, how are secrets read? The selection documents must cover
security, and this is where the evidence comes from.)*
