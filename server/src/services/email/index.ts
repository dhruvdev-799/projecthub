import fs from 'fs';
import path from 'path';

import nodemailer from 'nodemailer';

/*
Email provider abstraction. Select with EMAIL_PROVIDER:
  - "smtp": sends through an SMTP server (SMTP_HOST, SMTP_PORT, SMTP_SECURE,
            SMTP_USER, SMTP_PASS, EMAIL_FROM). Default in production.
  - "dev":  writes each email to DEV_MAIL_DIR (default server/.dev-mail) so
            links can be opened locally. Default outside production; refused
            in production because it would store reset links on disk.
  - "memory": keeps emails in memory (automated tests).
  - "disabled": drops emails and logs a warning.
*/

export type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  html: string;
};

export interface EmailProvider {
  name: string;
  send(message: EmailMessage): Promise<void>;
}

/** Emails captured by the memory provider (tests only). */
export const memoryOutbox: EmailMessage[] = [];

const memoryProvider: EmailProvider = {
  name: 'memory',
  send(message) {
    memoryOutbox.push(message);
    return Promise.resolve();
  },
};

const devProvider = (dir: string): EmailProvider => ({
  name: 'dev',
  async send(message) {
    await fs.promises.mkdir(dir, { recursive: true, mode: 0o700 });
    const base = `${new Date()
      .toISOString()
      .replace(/[:.]/g, '-')}-${Math.random().toString(36).slice(2, 8)}`;
    await fs.promises.writeFile(
      path.join(dir, `${base}.json`),
      JSON.stringify(message, null, 2),
      { mode: 0o600 }
    );
    await fs.promises.writeFile(path.join(dir, `${base}.html`), message.html, {
      mode: 0o600,
    });
    // The message (and any link in it) is never written to the log
    console.log(
      `[dev email] "${message.subject}" saved to ${path.join(
        dir,
        `${base}.html`
      )}`
    );
  },
});

const smtpProvider = (): EmailProvider => {
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === 'true',
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
      : undefined,
  });
  return {
    name: 'smtp',
    async send(message) {
      await transport.sendMail({
        from: process.env.EMAIL_FROM || 'ProjectHub <no-reply@localhost>',
        ...message,
      });
    },
  };
};

const disabledProvider: EmailProvider = {
  name: 'disabled',
  send(message) {
    console.warn(
      `Email "${message.subject}" was not sent: no email provider is configured (set EMAIL_PROVIDER=smtp and SMTP_* variables).`
    );
    return Promise.resolve();
  },
};

let provider: EmailProvider | null = null;

export const getEmailProvider = (): EmailProvider => {
  if (provider) return provider;
  const isProduction = process.env.NODE_ENV === 'production';
  const configured = (process.env.EMAIL_PROVIDER || '').toLowerCase();
  let defaultProvider = 'dev';
  if (isProduction) defaultProvider = process.env.SMTP_HOST ? 'smtp' : 'disabled';
  const name = configured || defaultProvider;

  switch (name) {
    case 'memory':
      provider = memoryProvider;
      break;
    case 'smtp':
      provider = process.env.SMTP_HOST ? smtpProvider() : disabledProvider;
      break;
    case 'dev':
      if (isProduction) {
        console.error(
          'EMAIL_PROVIDER=dev is not allowed in production; emails are disabled.'
        );
        provider = disabledProvider;
      } else {
        provider = devProvider(
          process.env.DEV_MAIL_DIR || path.join(process.cwd(), '.dev-mail')
        );
      }
      break;
    default:
      provider = disabledProvider;
  }
  return provider;
};

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export const passwordResetEmail = ({
  to,
  firstName,
  link,
  expiresInMinutes,
}: {
  to: string;
  firstName: string;
  link: string;
  expiresInMinutes: number;
}): EmailMessage => ({
  to,
  subject: 'Reset your ProjectHub password',
  text: `Hi ${firstName},\n\nSomeone asked to reset the password for your ProjectHub account. Open this link to choose a new password (it expires in ${expiresInMinutes} minutes and can only be used once):\n\n${link}\n\nIf you didn't ask for this, you can ignore this email; your password will not change.`,
  html: `<p>Hi ${escapeHtml(
    firstName
  )},</p><p>Someone asked to reset the password for your ProjectHub account. This link expires in ${expiresInMinutes} minutes and can only be used once:</p><p><a href="${escapeHtml(
    link
  )}">Reset your password</a></p><p>If you didn't ask for this, you can ignore this email; your password will not change.</p>`,
});

export const passwordChangedEmail = ({
  to,
  firstName,
}: {
  to: string;
  firstName: string;
}): EmailMessage => ({
  to,
  subject: 'Your ProjectHub password was changed',
  text: `Hi ${firstName},\n\nThe password for your ProjectHub account was just changed and you have been signed out on other devices. If this wasn't you, reset your password immediately.`,
  html: `<p>Hi ${escapeHtml(
    firstName
  )},</p><p>The password for your ProjectHub account was just changed and you have been signed out on other devices. If this wasn't you, reset your password immediately.</p>`,
});

export const inviteEmail = ({
  to,
  firstName,
  inviterName,
  orgName,
  link,
  expiresInHours,
}: {
  to: string;
  firstName: string;
  inviterName: string;
  orgName: string;
  link: string;
  expiresInHours: number;
}): EmailMessage => ({
  to,
  subject: `You've been invited to ${orgName} on ProjectHub`,
  text: `Hi ${firstName},\n\n${inviterName} invited you to join ${orgName} on ProjectHub. Open this link to set your password and activate your account (it expires in ${expiresInHours} hours and can only be used once):\n\n${link}\n\nIf you weren't expecting this invitation, you can ignore this email.`,
  html: `<p>Hi ${escapeHtml(firstName)},</p><p>${escapeHtml(
    inviterName
  )} invited you to join <b>${escapeHtml(
    orgName
  )}</b> on ProjectHub. This link expires in ${expiresInHours} hours and can only be used once:</p><p><a href="${escapeHtml(
    link
  )}">Activate your account</a></p><p>If you weren't expecting this invitation, you can ignore this email.</p>`,
});
