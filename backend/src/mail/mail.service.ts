// Outgoing mail.
//
// One sender for the whole server, with two transports chosen by configuration
// (config.ts, mailConfig): a real SMTP connection when SMTP_HOST is set, and
// otherwise a transport that writes the message to the server log. The second
// is not a stub — it is how the confirmation flow is exercised in development,
// in the e2e tests and during a defence on a laptop with no mail server: the
// code appears in `docker compose logs server`, the tester types it, and the
// account confirms through exactly the same path a real deployment uses.
//
// Nothing in here knows what a confirmation code is. It sends messages.

import { Inject, Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';
import { APP_CONFIG, type AppConfig } from '../config/config';

export interface Mail {
  to: string;
  subject: string;
  /** Always present: a mail client that refuses HTML still shows something. */
  text: string;
  html?: string;
}

@Injectable()
export class MailService implements OnApplicationShutdown {
  private readonly logger = new Logger('Mail');
  private transporter?: Transporter;

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  /**
   * Resolves once the message has been handed to the transport.
   *
   * It throws if the transport refuses it. Callers that must not fail because
   * mail is down (registration, which answers 202 whatever happens) catch it;
   * the error is never shown to the person, because "this address does not
   * exist at our provider" would be an account-enumeration oracle.
   */
  async send(mail: Mail): Promise<void> {
    const { mail: cfg } = this.config;
    if (cfg.transport === 'log') {
      // Multi-line on purpose: a code is meant to be read off the log.
      this.logger.log(`To: ${mail.to}\nSubject: ${mail.subject}\n\n${mail.text}`);
      return;
    }
    await this.smtp().sendMail({ from: cfg.from, to: mail.to, subject: mail.subject, text: mail.text, html: mail.html });
    // Deliberately NOT the subject: a confirmation code is in it, and once
    // mail is really being sent there is no reason for a live secret to sit
    // in a log file that gets tailed on a projector and shipped off the box.
    // The 'log' transport above prints everything on purpose — that is its
    // whole job, and it only runs when no mail is leaving the machine.
    this.logger.log(`Sent mail to ${mail.to}`);
  }

  /** Built on first use and kept: nodemailer pools the connection itself. */
  private smtp(): Transporter {
    const { mail: cfg } = this.config;
    this.transporter ??= createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      // An SMTP relay on a private network may take no credentials at all.
      auth: cfg.user ? { user: cfg.user, pass: cfg.password } : undefined,
      // Nodemailer waits two minutes by default. This send is awaited inside
      // POST /auth/register, so an unreachable relay would hold the request
      // open for that long and the person would watch a spinner instead of
      // being told to check their mail. Ten seconds, then give up and log it.
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    });
    return this.transporter;
  }

  onApplicationShutdown(): void {
    this.transporter?.close();
  }
}
