import fs from 'node:fs';
import path from 'node:path';
import nodemailer from 'nodemailer';
import { config, smtpConfigured } from '../config.js';
import { randomToken } from './security.js';

let transporter = null;
function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.secure,
      auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined,
    });
  }
  return transporter;
}

/**
 * Envia um e-mail. Sem SMTP configurado (apenas fora de produção), o e-mail é
 * salvo como arquivo em data/dev-mail/ — nunca impresso no log, pois pode
 * conter links de recuperação de senha.
 */
export async function sendMail({ to, subject, text, html }) {
  if (smtpConfigured) {
    await getTransporter().sendMail({ from: config.smtp.from, to, subject, text, html });
    return { delivered: true };
  }
  if (config.isProduction) {
    throw new Error('SMTP não configurado: defina SMTP_HOST para enviar e-mails em produção.');
  }
  fs.mkdirSync(config.devMailDir, { recursive: true });
  const file = path.join(config.devMailDir, `${new Date().toISOString().replace(/[:.]/g, '-')}-${randomToken(4)}.txt`);
  fs.writeFileSync(file, `Para: ${to}\nAssunto: ${subject}\n\n${text}\n`, 'utf8');
  console.log('[mail] SMTP não configurado — e-mail salvo em data/dev-mail/ (modo desenvolvimento).');
  return { delivered: false, file };
}
