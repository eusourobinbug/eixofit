import path from 'node:path';
import express from 'express';
import { config, ROOT_DIR } from './config.js';
import { csrfGuard, csrfToken } from './middleware/csrf.js';
import { loadTeacher } from './middleware/auth.js';
import { flash } from './middleware/flash.js';
import * as text from './lib/text.js';
import { formatPhone } from './lib/phone.js';

import authRoutes from './routes/auth.js';
import dashboardRoutes from './routes/dashboard.js';
import studentRoutes from './routes/students.js';
import exerciseRoutes from './routes/exercises.js';
import planRoutes from './routes/plans.js';
import shareRoutes from './routes/share.js';
import profileRoutes from './routes/profile.js';
import fileRoutes from './routes/files.js';

function parseCookies(req, _res, next) {
  req.cookies = {};
  const header = req.headers.cookie;
  if (header) {
    for (const part of header.split(';')) {
      const i = part.indexOf('=');
      if (i < 0) continue;
      const key = part.slice(0, i).trim();
      const value = part.slice(i + 1).trim();
      try {
        req.cookies[key] = decodeURIComponent(value);
      } catch {
        req.cookies[key] = value;
      }
    }
  }
  next();
}

function securityHeaders(_req, res, next) {
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self'",
      "img-src 'self' data: blob:",
      "font-src 'self'",
      "connect-src 'self'",
      "frame-src 'self'",
      "object-src 'self'",
      "frame-ancestors 'self'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; ')
  );
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  // Evita que o token do link compartilhado vaze no cabeçalho Referer
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
}

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  if (config.trustProxy) app.set('trust proxy', 1);

  app.set('view engine', 'ejs');
  app.set('views', path.join(ROOT_DIR, 'src', 'views'));

  app.locals.fmt = { ...text, formatPhone };
  app.locals.appUrl = config.appUrl;
  // Valores padrão para as views (caso um erro ocorra antes dos middlewares)
  Object.assign(app.locals, { teacher: null, flash: null, csrfToken: '', path: '', title: 'EixoFit' });

  app.use(securityHeaders);
  app.use(
    express.static(path.join(ROOT_DIR, 'public'), {
      maxAge: config.isProduction ? '7d' : 0,
      index: false,
    })
  );
  app.use(parseCookies);
  app.use(express.urlencoded({ extended: false, limit: '200kb' }));
  app.use(express.json({ limit: '500kb' }));
  app.use(csrfToken);
  app.use(flash);
  app.use(loadTeacher);
  app.use((req, res, next) => {
    res.locals.path = req.path;
    res.locals.title = 'EixoFit';
    next();
  });
  app.use(csrfGuard);

  app.get('/', (req, res) => res.redirect(req.teacher ? '/painel' : '/entrar'));
  app.get('/healthz', (_req, res) => res.json({ ok: true }));

  app.use(shareRoutes);
  app.use(authRoutes);
  app.use(dashboardRoutes);
  app.use(studentRoutes);
  app.use(exerciseRoutes);
  app.use(planRoutes);
  app.use(profileRoutes);
  app.use(fileRoutes);

  app.use((req, res) => {
    res.status(404);
    if (req.path.startsWith('/api/')) return res.json({ error: 'Não encontrado.' });
    res.render('error', { title: 'Página não encontrada', message: 'O endereço acessado não existe ou você não tem acesso a ele.', status: 404 });
  });

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, _next) => {
    // Registra apenas o tipo e a mensagem do erro, sem corpo da requisição ou URL com token
    console.error(`[erro] ${req.method} ${req.path.replace(/^\/f\/[^/]+/, '/f/[token]')} — ${err.name}: ${err.message}`);
    if (res.headersSent) return;
    res.status(err.status || 500);
    if (req.path.startsWith('/api/')) return res.json({ error: 'Ocorreu um erro inesperado. Tente novamente.' });
    res.render('error', { title: 'Algo deu errado', message: 'Ocorreu um erro inesperado. Tente novamente em instantes.', status: res.statusCode });
  });

  return app;
}
