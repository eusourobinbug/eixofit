const COOKIE = 'eixofit_flash';

/** Mensagens de sucesso/erro exibidas após um redirecionamento. */
export function flash(req, res, next) {
  const raw = req.cookies?.[COOKIE];
  res.locals.flash = null;
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.message === 'string') {
        res.locals.flash = { type: parsed.type === 'error' ? 'error' : 'success', message: parsed.message.slice(0, 300) };
      }
    } catch {
      /* ignora */
    }
    res.clearCookie(COOKIE, { path: '/' });
  }
  res.flash = (type, message) => {
    res.cookie(COOKIE, JSON.stringify({ type, message }), { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 60000 });
  };
  next();
}
