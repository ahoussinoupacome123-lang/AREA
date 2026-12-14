// The messages the server sends.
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

/**
 * Sent when someone registers an address that ALREADY has a confirmed account.
 *
 * The alternative is what this server used to do: answer 202 and send nothing,
 * because telling the caller "that address is taken" tells a stranger which
 * addresses have accounts. But silence has a victim — the owner of the address
 * sits on a screen asking for a code that was never sent, and pressing resend
 * does nothing either, because a confirmed account needs no code.
 *
 * So the caller still learns nothing and the ADDRESS is told what happened.
 * Whoever receives this either knows they already have an account, or finds
 * out that someone tried to use their address. Both are worth knowing.
 */
export function alreadyRegisteredMail(to: string, signInUrl: string): Mail {
  const subject = 'You already have an AREA account';
  const text = [
    'Someone just tried to create an AREA account with this address.',
    '',
    'You already have one, so nothing was changed and no new account was created.',
    `Sign in instead: ${signInUrl}`,
    '',
    'If that was not you, you can ignore this message — knowing an address is',
    'registered is not enough to sign in with it. If you are worried about your',
    'password, change it.',
  ].join('\n');
  const html = [
    '<div style="font-family:system-ui,sans-serif;font-size:15px;line-height:1.5;color:#0A0A0A">',
    '<p>Someone just tried to create an AREA account with this address.</p>',
    '<p>You already have one, so nothing was changed and no new account was created.</p>',
    `<p><a href="${signInUrl}">Sign in instead</a></p>`,
    '<p style="color:#555">If that was not you, you can ignore this message — knowing an ',
    'address is registered is not enough to sign in with it. If you are worried about your ',
    'password, change it.</p>',
    '</div>',
  ].join('');
  return { to, subject, text, html };
}
