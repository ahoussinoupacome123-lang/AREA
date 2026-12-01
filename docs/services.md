# Services, Actions and REActions

- **Owner:** Alexis
- **Date:** 2026-12-01
- **Status:** **Accepted** — validated by the whole team on 2026-12-01.
- **Quota (`M = 4`):** `S >= 5` services, at least half behind OAuth2. `A + R >= 10`.
  Counted on the **less complete client**, so every item below must exist on
  both web and mobile.

> The subject: "The value of a connector is the real use case it enables, not
> its presence in a count." Every Action and REAction below is attached to a
> workflow one of us would actually use.

## Who we build for

Students and small dev teams (us first): work arrives through GitHub and mail,
the team talks on Discord, and tasks and deadlines live in Notion and Google
Calendar. The time lost is in copying the same information between these tools
by hand.

## The workflows that justify the catalogue

| # | Workflow | What it saves | Milestone |
| - | -------- | ------------- | --------- |
| W1 | **Invoice mail triage.** New Gmail mail from a billing address → *if* the subject contains "invoice": save the attachment to Drive, then post "Invoice stored" on Discord. *Else:* label the mail on Gmail. | Sorting and filing invoices by hand | **MVP** (trigger + condition + 2 reactions) |
| W2 | **Urgent issue escalation.** A GitHub issue is assigned to me → *if* it has the label `urgent`: post it on the team's Discord channel, block one hour in Google Calendar today, create a task page in Notion, comment "taken, ETA today" on the issue. *Else:* create a Notion task only. | Four manual copies of the same issue across four tools | **Final** (meaningful workflow with ≥ 4 reactions) |
| W3 | **Daily stand-up prompt.** Every weekday at 09:00 → create today's stand-up page in Notion and post its link on Discord. | A recurring manual ritual | Final |
| W4 | **Review requested.** A pull request review is requested from me → send me a Gmail reminder and a Discord message. | Missed reviews that block teammates | Final |

## Services

| # | Service | Access | Why this service |
| - | ------- | ------ | ---------------- |
| 1 | **Google** (Gmail, Drive, Calendar) | OAuth2 | The mailbox and calendar everyone in the team already uses. One Google consent covers the three APIs. |
| 2 | **GitHub** | OAuth2 | Where our own work is assigned and reviewed: we will test it every day. |
| 3 | **Discord** | OAuth2 (bot added to a server) | Our team chat. Notifications only matter if they land where people talk. |
| 4 | **Notion** | OAuth2 | Where tasks and notes live. It turns events into something trackable. |
| 5 | **Timer** | None (internal) | Time-based triggers (W3). It needs no third party, so it also gives a reliable demo trigger when a provider is down. |

**OAuth2: 4 of 5** (required: at least 3).

## Actions (detected by hooks)

| Id | Service | Detects | Published keys | Used by | Detection |
| -- | ------- | ------- | -------------- | ------- | --------- |
| `gmail.new_mail` | Google | New mail matching an optional sender/subject filter | `subject`, `from`, `snippet`, `attachment_id`, `message_id` | W1 | Polling, dedup on `message_id` |
| `github.issue_assigned` | GitHub | An issue is assigned to the user | `title`, `url`, `number`, `repo`, `labels` | W2 | Polling, dedup on issue id + assignment |
| `github.review_requested` | GitHub | A PR review is requested from the user | `title`, `url`, `repo`, `author` | W4 | Polling, dedup on PR id |
| `timer.weekly_at` | Timer | A chosen time on chosen weekdays | `date`, `weekday` | W3 | Scheduler, dedup on date |
| `notion.item_added` | Notion | A new page in a chosen database | `title`, `url`, `page_id` | *(stretch)* | Polling, dedup on `page_id` |

## REActions (performed by the engine)

| Id | Service | Does | Parameters (accept `{{ }}` references) | Used by |
| -- | ------- | ---- | -------------------------------------- | ------- |
| `gmail.send_mail` | Google | Sends a mail | `to`, `subject`, `body` | W4 |
| `gmail.add_label` | Google | Labels a mail | `message_id`, `label` | W1 |
| `drive.save_attachment` | Google | Saves a mail attachment in a Drive folder | `attachment_id`, `folder` → publishes `file_id`, `file_url` | W1 |
| `calendar.create_event` | Google | Creates an event | `title`, `start`, `duration` | W2 |
| `discord.send_message` | Discord | Posts in a channel | `channel`, `text` | W1, W2, W3, W4 |
| `github.comment_issue` | GitHub | Comments on an issue | `repo`, `number`, `text` | W2 |
| `notion.create_page` | Notion | Creates a page in a database | `database`, `title`, `content` → publishes `page_url` | W2, W3 |

## Count

| | Committed | Stretch |
| --- | --- | --- |
| Services (S) | 5 (4 OAuth2) | — |
| Actions (A) | 4 | `notion.item_added` |
| REActions (R) | 7 | — |
| **A + R** | **11** (required 10) | 12 |

The margin is deliberately small: the subject values quality over count, and
each item must exist in **both** clients. The stretch Action is added only if
the four others are done on web and mobile.

## Known risks

| Risk | Mitigation |
| ---- | ---------- |
| Google OAuth apps in "testing" mode only accept listed test users, and restricted Gmail scopes need verification for public use | Register every team member and the evaluator's account as test users. Document it in the README. |
| Discord bots need the privileged "message content" intent to read messages | No Discord **Action** is planned. Discord is only used for REActions, which need no privileged intent. |
| A provider is down during the demo | Timer-triggered workflow as a fallback, plus the recording required by the subject |
| GitHub/Google rate limits under polling | Polling interval is configuration. Dedup state is persisted in `hook_events` (see `persistence.md`). |
