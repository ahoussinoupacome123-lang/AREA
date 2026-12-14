// The one message the server sends today.
//
// Kept away from AuthService so the wording can be read and changed without
// going near the token handling, and so a test can assert on it.

import type { Mail } from './mail.service';

export function confirmationMail(to: string, code: string, ttlSeconds: number): Mail {
  const minutes = Math.round(ttlSeconds / 60);
  const subject = `${code} is your AREA confirmation code`;
  const text = [
    'Welcome to AREA.',
    '',
    `Your confirmation code is ${code}`,
    '',
    `Type it on the page that is waiting for it. The code expires in ${minutes} minutes.`,
    '',
    'If you did not create this account, ignore this message — nothing was activated.',
  ].join('\n');
  // The code is in the subject as well: most mail clients show the subject in
  // the notification, so it can be read without opening the message.
  const html = [
    '<div style="font-family:system-ui,sans-serif;font-size:15px;line-height:1.5;color:#0A0A0A">',
    '<p>Welcome to AREA.</p>',
    '<p>Your confirmation code is:</p>',
    `<p style="font-size:30px;letter-spacing:.22em;font-weight:700;margin:16px 0">${code}</p>`,
    `<p>Type it on the page that is waiting for it. The code expires in ${minutes} minutes.</p>`,
    '<p style="color:#555">If you did not create this account, ignore this message — nothing was activated.</p>',
    '</div>',
  ].join('');
  return { to, subject, text, html };
}
