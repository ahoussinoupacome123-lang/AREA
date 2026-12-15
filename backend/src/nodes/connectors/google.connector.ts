// Google — one OAuth2 consent covers Gmail, Drive and Calendar (services.md).
import { Connector, NodeNotImplementedError, Occurrence } from '../node.types';
import { callProvider, ProviderError } from './provider-call';
import { ErrorCode } from '../../common/errors';
import { rfc2822 } from './mail';

export const google: Connector = {
  service: { id: 'google', name: 'Google', auth: 'oauth2' },
  actions: [
    {
      id: 'gmail.new_mail',
      name: 'New mail received',
      params: [
        { id: 'from', type: 'string', required: false, description: 'Only mails from this sender' },
        { id: 'subject_contains', type: 'string', required: false },
      ],
      publishes: [
        { id: 'subject', type: 'string' },
        { id: 'from', type: 'string' },
        { id: 'snippet', type: 'string' },
        { id: 'attachment_id', type: 'string' },
        { id: 'message_id', type: 'string' },
      ],
      /**
       * Gmail has no "what is new" endpoint. It has a search, so the hook is
       * a search bounded in time, and the scheduler's dedup on
       * `Occurrence.id` does the rest - the id IS the Gmail message id, so a
       * message seen on one poll is never run twice however often it keeps
       * matching.
       *
       * `newer_than:1d` is the bound that matters. Without it the first poll
       * of an existing mailbox returns its whole history and starts a run for
       * every message in it. A day is long enough that a server restart does
       * not lose the morning, and short enough that the first poll of a
       * ten-year mailbox is not a flood.
       *
       * MAX_PER_POLL caps it again, because a busy mailbox can hold more than
       * a day of mail worth running. Missing the overflow is better than
       * queueing a hundred runs behind one poll: the scheduler is sequential.
       */
      poll: async (ctx): Promise<Occurrence[]> => {
        const q = ['newer_than:1d'];
        // Gmail's search syntax: a space separates terms, so a value with one
        // in it has to be quoted or it becomes two unrelated terms.
        if (ctx.params.from) q.push(`from:${quoteTerm(ctx.params.from)}`);
        if (ctx.params.subject_contains) q.push(`subject:${quoteTerm(ctx.params.subject_contains)}`);

        const accessToken = await ctx.accessToken();
        const list = (await callProvider({
          service: 'google',
          method: 'GET',
          url: `${GMAIL}/messages?maxResults=${MAX_PER_POLL}&q=${encodeURIComponent(q.join(' '))}`,
          accessToken,
        })) as { messages?: { id: string }[] };

        const found: Occurrence[] = [];
        for (const { id } of list.messages ?? []) {
          // One call per message: the list endpoint returns ids only. The cap
          // above is therefore a cap on calls per poll as well.
          const full = (await callProvider({
            service: 'google',
            method: 'GET',
            url: `${GMAIL}/messages/${encodeURIComponent(id)}?format=full`,
            accessToken,
          })) as GmailMessage;
          found.push({ id, values: valuesOf(id, full) });
        }
        return found;
      },
    },
  ],
  reactions: [
    {
      id: 'gmail.send_mail',
      name: 'Send a mail',
      params: [
        { id: 'to', type: 'string', required: true },
        { id: 'subject', type: 'string', required: true },
        { id: 'body', type: 'string', required: true },
      ],
      publishes: [],
      // M22 (Murchid). Gmail has no "send these fields" endpoint: it takes a
      // whole RFC 2822 message, base64url-encoded, in `raw`. Building that
      // message is where the header injection risk lives, so it is done in
      // mail.ts and tested on its own.
      execute: async (ctx) => {
        await callProvider({
          service: 'google',
          method: 'POST',
          url: 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
          accessToken: await ctx.accessToken(),
          body: { raw: rfc2822({ to: ctx.params.to, subject: ctx.params.subject, body: ctx.params.body }) },
        });
        return {};
      },
    },
    {
      id: 'gmail.add_label',
      name: 'Label a mail',
      params: [
        { id: 'message_id', type: 'string', required: true },
        { id: 'label', type: 'string', required: true },
      ],
      publishes: [],
      /**
       * Gmail labels a message by ID, not by name, so the name a person typed
       * has to be resolved first. System labels (STARRED, IMPORTANT, UNREAD…)
       * are their own id; a user label is looked up by name, and CREATED if it
       * does not exist yet - which is what someone asking to label a mail
       * "Invoices" means, rather than a failure telling them to go and make the
       * label by hand first.
       */
      execute: async (ctx) => {
        const accessToken = await ctx.accessToken();
        const wanted = String(ctx.params.label ?? '').trim();
        if (!wanted) {
          throw new ProviderError(ErrorCode.VALIDATION_FAILED, false, 'a label is required', 400);
        }
        const id = SYSTEM_LABELS.has(wanted.toUpperCase())
          ? wanted.toUpperCase()
          : await labelId(accessToken, wanted);

        await callProvider({
          service: 'google',
          method: 'POST',
          url: `${GMAIL}/messages/${encodeURIComponent(String(ctx.params.message_id))}/modify`,
          accessToken,
          body: { addLabelIds: [id] },
        });
        return {};
      },
    },
    {
      id: 'drive.save_attachment',
      name: 'Save a mail attachment to Drive',
      params: [
        { id: 'attachment_id', type: 'string', required: true },
        { id: 'folder', type: 'string', required: true },
      ],
      publishes: [
        { id: 'file_id', type: 'string' },
        { id: 'file_url', type: 'string' },
      ],
      execute: async () => { throw new NodeNotImplementedError('drive.save_attachment'); },
    },
    {
      id: 'calendar.create_event',
      name: 'Create a calendar event',
      params: [
        { id: 'title', type: 'string', required: true },
        { id: 'start', type: 'string', required: true, description: 'ISO 8601, UTC' },
        { id: 'duration', type: 'integer', required: true, description: 'Minutes' },
      ],
      publishes: [],
      /**
       * `start` is an ISO 8601 instant and `duration` a number of minutes, so
       * the end is computed here rather than asked for twice: two fields that
       * must agree are two fields that can disagree.
       */
      execute: async (ctx) => {
        const start = new Date(String(ctx.params.start));
        if (Number.isNaN(start.getTime())) {
          throw new ProviderError(ErrorCode.VALIDATION_FAILED, false, 'start is not a date', 400);
        }
        const minutes = Number(ctx.params.duration);
        if (!Number.isFinite(minutes) || minutes <= 0) {
          throw new ProviderError(ErrorCode.VALIDATION_FAILED, false, 'duration must be minutes', 400);
        }
        const end = new Date(start.getTime() + minutes * 60_000);
        await callProvider({
          service: 'google',
          method: 'POST',
          url: 'https://www.googleapis.com/calendar/v3/calendars/primary/events',
          accessToken: await ctx.accessToken(),
          body: {
            summary: String(ctx.params.title ?? ''),
            start: { dateTime: start.toISOString() },
            end: { dateTime: end.toISOString() },
          },
        });
        return {};
      },
    },
  ],
};


/* ── gmail.new_mail helpers ─────────────────────────────────────────────── */

const GMAIL = 'https://gmail.googleapis.com/gmail/v1/users/me';

/** Runs started by one poll. The scheduler runs them in order, so this is a
 *  bound on how long one poll can hold the queue. */
const MAX_PER_POLL = 10;

/** Labels whose id IS their name; everything else has to be looked up. */
const SYSTEM_LABELS = new Set([
  'INBOX', 'SPAM', 'TRASH', 'UNREAD', 'STARRED', 'IMPORTANT', 'SENT', 'DRAFT',
]);

/** The id of a user label with this name, creating it when it is missing. */
async function labelId(accessToken: string, name: string): Promise<string> {
  const list = (await callProvider({
    service: 'google',
    method: 'GET',
    url: `${GMAIL}/labels`,
    accessToken,
  })) as { labels?: { id: string; name: string }[] };

  const found = (list.labels ?? []).find((l) => l.name.toLowerCase() === name.toLowerCase());
  if (found) return found.id;

  const made = (await callProvider({
    service: 'google',
    method: 'POST',
    url: `${GMAIL}/labels`,
    accessToken,
    body: { name, labelListVisibility: 'labelShow', messageListVisibility: 'show' },
  })) as { id: string };
  return made.id;
}

interface GmailPart {
  filename?: string;
  body?: { attachmentId?: string };
  parts?: GmailPart[];
}
interface GmailMessage {
  snippet?: string;
  payload?: GmailPart & { headers?: { name: string; value: string }[] };
}

/** A search term, safe to drop into Gmail's query syntax. */
function quoteTerm(value: string): string {
  // Double quotes would end the quoted term early; Gmail has no escape for
  // them, so they are removed rather than escaped.
  return `"${value.replace(/"/g, '')}"`;
}

/** The first attachment anywhere in the MIME tree, or ''. */
function firstAttachmentId(part?: GmailPart): string {
  if (!part) return '';
  if (part.filename && part.body?.attachmentId) return part.body.attachmentId;
  for (const child of part.parts ?? []) {
    const found = firstAttachmentId(child);
    if (found) return found;
  }
  return '';
}

function valuesOf(id: string, message: GmailMessage): Record<string, string> {
  const header = (name: string) =>
    message.payload?.headers?.find((h) => h.name.toLowerCase() === name)?.value ?? '';
  return {
    // Every declared key is present, always. A published key that is
    // sometimes absent turns `{{ trigger.subject }}` into a runtime surprise
    // for a workflow that validated at save.
    subject: header('subject'),
    from: header('from'),
    snippet: message.snippet ?? '',
    attachment_id: firstAttachmentId(message.payload),
    message_id: id,
  };
}
