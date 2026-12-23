import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Carrega o arquivo .env (se existir) sem dependências externas.
const envFile = path.join(ROOT_DIR, '.env');
if (fs.existsSync(envFile) && !process.env.EIXOFIT_SKIP_DOTENV) {
  try {
    process.loadEnvFile(envFile);
  } catch (err) {
    console.warn('[config] Não foi possível ler o arquivo .env:', err.message);
  }
}

const env = process.env;
const isProduction = env.NODE_ENV === 'production';

function resolvePath(p, fallback) {
  const value = p && p.trim() ? p.trim() : fallback;
  return path.isAbsolute(value) ? value : path.join(ROOT_DIR, value);
}

const port = Number(env.PORT || 3000);

export const config = {
  isProduction,
  port,
  appUrl: (env.APP_URL || `http://localhost:${port}`).replace(/\/+$/, ''),
  databasePath: resolvePath(env.DATABASE_PATH, 'data/eixofit.db'),
  uploadDir: resolvePath(env.UPLOAD_DIR, 'data/uploads'),
  devMailDir: resolvePath(env.DEV_MAIL_DIR, 'data/dev-mail'),
  timezone: env.APP_TIMEZONE || 'America/Sao_Paulo',
  cookieSecure: env.COOKIE_SECURE ? env.COOKIE_SECURE === 'true' : isProduction,
  trustProxy: env.TRUST_PROXY === 'true',
  reviewSoonDays: Number(env.REVIEW_SOON_DAYS || 7),
  smtp: {
    host: env.SMTP_HOST || '',
    port: Number(env.SMTP_PORT || 587),
    secure: env.SMTP_SECURE === 'true',
    user: env.SMTP_USER || '',
    pass: env.SMTP_PASS || '',
    from: env.MAIL_FROM || 'EixoFit <nao-responda@eixofit.local>',
  },
};

export const smtpConfigured = Boolean(config.smtp.host);
