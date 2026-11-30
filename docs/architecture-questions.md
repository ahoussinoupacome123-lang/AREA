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

**Question:**

**Why it matters for AREA:**

**How I intend to investigate it:**

**What evidence would settle it:**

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
