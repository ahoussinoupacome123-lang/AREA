// Google — one OAuth2 consent covers Gmail, Drive and Calendar (services.md).
import { Connector, NodeNotImplementedError, Occurrence } from '../node.types';
import { callProvider } from './provider-call';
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
      execute: async () => { throw new NodeNotImplementedError('gmail.add_label'); },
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
      execute: async () => { throw new NodeNotImplementedError('calendar.create_event'); },
    },
  ],
};


/* ── gmail.new_mail helpers ─────────────────────────────────────────────── */

const GMAIL = 'https://gmail.googleapis.com/gmail/v1/users/me';

/** Runs started by one poll. The scheduler runs them in order, so this is a
 *  bound on how long one poll can hold the queue. */
const MAX_PER_POLL = 10;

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
