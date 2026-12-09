// Building the mail message Gmail wants (M22, Murchid).
//
// `gmail.send_mail` cannot just post its fields: the API takes a complete
// RFC 2822 message, base64url-encoded, in `raw`. That turns three user-supplied
// strings into **protocol text**, which is the one shape of user input this
// server must not paste together naively.
//
// A mail message separates its headers from its body with one blank line, and
// one header from the next with a newline. So a `subject` containing a newline
// does not produce a strange subject - it ends the Subject header and starts a
// new one. `subject` = "Hi\nBcc: everyone@example.com" would silently add a
// recipient to a mail the user believes they addressed to one person, and the
// values here arrive substituted from an earlier node, i.e. from a third
// party's mail or issue title.
//
// This is the same class of mistake as SQL injection, in a format nobody
// thinks of as a query language.

import { ErrorCode } from '../../common/errors';
import { ProviderError } from './provider-call';

export interface Mail {
  to?: string;
  subject?: string;
  body?: string;
}

/** Returns the base64url-encoded message for Gmail's `raw` field. */
export function rfc2822(mail: Mail): string {
  const to = header('to', mail.to);
  const subject = header('subject', mail.subject ?? '');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) {
    // One recipient only: a comma-separated list would let a substituted value
    // add recipients, which is the very thing the newline check prevents.
    throw new ProviderError(ErrorCode.VALIDATION_FAILED, false, 'to must be a single e-mail address');
  }
  const message =
    [
      `To: ${to}`,
      `Subject: ${encodeHeaderValue(subject)}`,
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset="UTF-8"',
      'Content-Transfer-Encoding: base64',
      '',
      // The body is base64 too, so its own newlines cannot reach the headers
      // and non-ASCII text survives intact.
      Buffer.from(mail.body ?? '', 'utf8').toString('base64'),
    ].join('\r\n');
  return Buffer.from(message, 'utf8').toString('base64url');
}

/** Refuses a header value that would end its own header. */
function header(name: string, value: string | undefined): string {
  if (value === undefined) {
    throw new ProviderError(ErrorCode.VALIDATION_FAILED, false, `${name} is required`);
  }
  if (/[\r\n]/.test(value)) {
    throw new ProviderError(
      ErrorCode.VALIDATION_FAILED,
      false,
      `${name} must not contain a line break (it would add a mail header)`,
    );
  }
  return value.trim();
}

/**
 * Encodes a subject that is not plain ASCII, per RFC 2047.
 *
 * Without this a subject carrying an accent - which is most French subjects -
 * arrives mangled, and the two-language requirement is not only about our own
 * interface.
 */
function encodeHeaderValue(value: string): string {
  // eslint-disable-next-line no-control-regex
  if (/^[\x20-\x7E]*$/.test(value)) return value;
  return `=?UTF-8?B?${Buffer.from(value, 'utf8').toString('base64')}?=`;
}
