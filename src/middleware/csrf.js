import { config } from '../config.js';
import { randomToken, safeEqual } from '../lib/security.js';

const COOKIE = 'eixofit_csrf';
const UNSAFE = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** Garante um token CSRF por visitante (double-submit com cookie httpOnly). */
export function csrfToken(req, res, next) {
  let token = req.cookies?.[COOKIE];
  if (!token || token.length < 20) {
    token = randomToken(24);
    res.cookie(COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.cookieSecure,
      path: '/',
    });
  }
  req.csrfToken = token;
  res.locals.csrfToken = token;
  next();
}

export function verifyCsrf(req, res, next) {
  const sent = req.get('x-csrf-token') || req.body?._csrf;
  if (!safeEqual(sent, req.csrfToken)) {
    return res.status(403).render('error', {
      title: 'Sessão expirada',
      message: 'Por segurança, recarregue a página e tente novamente.',
      status: 403,
    });
  }
  next();
}

/** Upload multipart só é aceito em rotas que fazem a própria verificação. */
const MULTIPART_ROUTES = [/^\/perfil$/, /^\/alunos$/, /^\/alunos\/\d+$/];

export function csrfGuard(req, res, next) {
  if (!UNSAFE.has(req.method)) return next();
  const type = req.get('content-type') || '';
  if (type.startsWith('multipart/form-data')) {
    if (MULTIPART_ROUTES.some((r) => r.test(req.path))) return next();
    return res.status(415).send('Tipo de envio não suportado.');
  }
  return verifyCsrf(req, res, next);
}
