import { config } from '../config.js';
import { get, run } from '../db/index.js';
import { randomToken, sha256 } from '../lib/security.js';

export const SESSION_COOKIE = 'eixofit_sid';
const SESSION_DAYS = 30;

export function createSession(res, teacherId) {
  const token = randomToken(32);
  const expires = new Date(Date.now() + SESSION_DAYS * 86400000);
  run(
    'INSERT INTO sessions (token_hash, teacher_id, expires_at) VALUES (?, ?, ?)',
    sha256(token),
    teacherId,
    expires.toISOString()
  );
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.cookieSecure,
    expires,
    path: '/',
  });
}

export function destroySession(req, res) {
  const token = req.cookies?.[SESSION_COOKIE];
  if (token) run('DELETE FROM sessions WHERE token_hash = ?', sha256(token));
  res.clearCookie(SESSION_COOKIE, { path: '/' });
}

/** Carrega o professor logado (se houver) a partir do cookie de sessão. */
export function loadTeacher(req, res, next) {
  const token = req.cookies?.[SESSION_COOKIE];
  req.teacher = null;
  if (token) {
    const row = get(
      `SELECT t.id, t.name, t.email, t.phone, t.professional_registry, t.photo_file, t.logo_file, t.is_demo,
              s.expires_at
         FROM sessions s JOIN teachers t ON t.id = s.teacher_id
        WHERE s.token_hash = ?`,
      sha256(token)
    );
    if (row && new Date(row.expires_at) > new Date()) {
      req.teacher = row;
    } else if (row) {
      run('DELETE FROM sessions WHERE token_hash = ?', sha256(token));
    }
  }
  res.locals.teacher = req.teacher;
  next();
}

export function requireAuth(req, res, next) {
  if (req.teacher) return next();
  if (req.path.startsWith('/api/') || req.xhr || req.get('accept')?.includes('application/json')) {
    return res.status(401).json({ error: 'Sua sessão expirou. Entre novamente.' });
  }
  return res.redirect('/entrar');
}

export function redirectIfAuthenticated(req, res, next) {
  if (req.teacher) return res.redirect('/painel');
  next();
}
