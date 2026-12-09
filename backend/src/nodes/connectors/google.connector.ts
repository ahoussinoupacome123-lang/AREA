// Google — one OAuth2 consent covers Gmail, Drive and Calendar (services.md).
import { Connector, NodeNotImplementedError } from '../node.types';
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
      // poll(): hook, dedup on message_id.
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
