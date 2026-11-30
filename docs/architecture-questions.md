# Significant architecture questions

Each member identifies **at least one significant technical question to
investigate or contribute to**. By the final milestone, each member must be able
to explain one architectural decision they materially contributed to, covering
the need, the alternatives, the evidence, the decision, the trade-offs and the
observed result.

> Each member writes their own section. This one cannot be delegated: it is the
> basis of the individual defence.

---

## Pacome

> **Proposed — make it your own before the defence.** The question below comes
> from the component you own. If you investigate a different one, replace this
> wholesale: at the final milestone you must explain an architectural decision
> *you materially contributed to*, and that only works if the question is really
> yours.

**Question:**

The builder must reject an invalid workflow, but the rules that decide validity
belong to the application server. Where do we put that validation so the user
gets immediate feedback in the browser **without** the rules existing in two
places that can drift apart?

**Why it matters for AREA:**

The subject is explicit on both sides of the tension. Structural validity is
checked when the workflow is saved — at most one condition, never nested, two
successors, branches that terminate and never merge, references that point only
at keys earlier nodes actually declare. And business logic belongs to the
application server: clients handle presentation and interaction.

A builder that only learns a workflow is invalid after a round trip is unusable:
you drag a node, you wait, you get a rejection with no idea which rule you broke.
A builder that reimplements the rules in JavaScript is two implementations of one
specification, and the second one is the one the Android client does not have.
By week four they disagree, and the disagreement is silent.

**How I intend to investigate it:**

- Read what the OpenAPI description can express about the workflow shape, and
  whether the client can derive checks from the schema rather than restate them
- Prototype the two ends: a browser-side validator duplicating the rules, and a
  server `POST /workflows/validate` called as the user edits
- Measure the round trip on the real stack, because the whole argument for
  duplication is latency
- Look at how the data-passing declaration works: each node type declares the
  keys it may publish, so *that* part of validation may be derivable from the
  catalogue the discovery endpoint already serves

**What evidence would settle it:**

A measured round trip on the Docker Compose stack. If server-side validation
answers fast enough to run as the user edits, duplication buys nothing and costs
a second source of truth. If it does not, the question becomes *which* subset of
rules is cheap and safe to mirror in the browser — and the server still has the
final say at save time, whatever the browser believed.

---

## Moses

**Question:**

**Why it matters for AREA:**

**How I intend to investigate it:**

**What evidence would settle it:**

---

## Murchid

**Question:**

**Why it matters for AREA:**

**How I intend to investigate it:**

**What evidence would settle it:**

---

## Alexis

**Question:**

**Why it matters for AREA:**

**How I intend to investigate it:**

**What evidence would settle it:**

---

## Candidate questions, if you need a starting point

Pick one that your part of the project actually forces you to answer:

- How does a hook detect an Action without treating the same occurrence as a new
  event forever? How are events identified, scheduled and persisted?
- Polling or webhooks per service, and what decides it?
- Where do delegated OAuth2 credentials live, how are they refreshed, and what
  happens when the user revokes access?
- OIDC answers who the user is, OAuth2 answers what we may do on their behalf —
  how do we link an external identity to a local account?
- What happens when the third REAction of a five-node workflow fails? Retry,
  abort, or continue, and how is that visible to the user?
- How do we validate that a `{{ node_2.file_id }}` reference is legal at save
  time, and what happens when the value is missing at runtime?
- How does substitution replace data without ever evaluating user-supplied code?
- What exactly does the service discovery endpoint return, and how does it stay
  consistent with what the clients offer?
