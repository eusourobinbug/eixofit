import { Router } from 'express';
import { config } from '../config.js';
import { get, run, tx } from '../db/index.js';
import { createSession, destroySession, redirectIfAuthenticated } from '../middleware/auth.js';
import { createRateLimiter, hashPassword, randomToken, sha256, verifyPassword } from '../lib/security.js';
import { clean, isEmail } from '../lib/text.js';
import { seedLibraryForTeacher } from '../lib/exerciseLibrary.js';
import { sendMail } from '../lib/mailer.js';

const router = Router();
const loginLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 10 });
const resetLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 5 });
const signupLimiter = createRateLimiter({ windowMs: 60 * 60 * 1000, max: 20 });

// Hash fictício para equalizar o tempo de resposta quando o e-mail não existe
const DUMMY_HASH = await hashPassword(randomToken(12));

function passwordProblem(pw) {
  if (pw.length < 8) return 'A senha deve ter pelo menos 8 caracteres.';
  if (pw.length > 200) return 'A senha é longa demais.';
  return null;
}

// ---------- Cadastro ----------
router.get('/cadastro', redirectIfAuthenticated, (req, res) => {
  res.render('auth/signup', { title: 'Criar conta', values: {}, errors: {} });
});

router.post('/cadastro', redirectIfAuthenticated, async (req, res) => {
  const values = {
    name: clean(req.body.name, 120),
    email: clean(req.body.email, 200).toLowerCase(),
  };
  const password = String(req.body.password || '');
  const confirm = String(req.body.password_confirm || '');
  const errors = {};
  if (!values.name) errors.name = 'Informe seu nome.';
  if (!isEmail(values.email)) errors.email = 'Informe um e-mail válido.';
  const pwErr = passwordProblem(password);
  if (pwErr) errors.password = pwErr;
  else if (password !== confirm) errors.password_confirm = 'As senhas não conferem.';
  if (!signupLimiter(`signup:${req.ip}`)) errors.form = 'Muitas tentativas. Aguarde alguns minutos.';
  if (!errors.email && get('SELECT 1 FROM teachers WHERE email = ?', values.email)) {
    errors.email = 'Já existe uma conta com este e-mail. Tente entrar ou recuperar a senha.';
  }
  if (Object.keys(errors).length) {
    return res.status(422).render('auth/signup', { title: 'Criar conta', values, errors });
  }
  const hash = await hashPassword(password);
  const teacherId = tx(() => {
    const { lastInsertRowid } = run(
      'INSERT INTO teachers (name, email, password_hash) VALUES (?, ?, ?)',
      values.name,
      values.email,
      hash
    );
    const id = Number(lastInsertRowid);
    seedLibraryForTeacher(id);
    return id;
  });
  createSession(res, teacherId);
  res.flash('success', `Bem-vindo(a) à EixoFit, ${values.name.split(' ')[0]}! Comece cadastrando seu primeiro aluno.`);
  res.redirect('/painel');
});

// ---------- Login / logout ----------
router.get('/entrar', redirectIfAuthenticated, (req, res) => {
  res.render('auth/login', { title: 'Entrar', values: {}, error: null });
});

router.post('/entrar', redirectIfAuthenticated, async (req, res) => {
  const email = clean(req.body.email, 200).toLowerCase();
  const password = String(req.body.password || '');
  if (!loginLimiter(`login:${req.ip}`) || !loginLimiter(`login:${email}`)) {
    return res.status(429).render('auth/login', {
      title: 'Entrar',
      values: { email },
      error: 'Muitas tentativas de login. Aguarde 15 minutos e tente novamente.',
    });
  }
  const teacher = get('SELECT id, password_hash FROM teachers WHERE email = ?', email);
  const ok = await verifyPassword(password, teacher ? teacher.password_hash : DUMMY_HASH);
  if (!teacher || !ok) {
    return res.status(401).render('auth/login', { title: 'Entrar', values: { email }, error: 'E-mail ou senha incorretos.' });
  }
  createSession(res, teacher.id);
  res.redirect('/painel');
});

router.post('/sair', (req, res) => {
  destroySession(req, res);
  res.flash('success', 'Você saiu da sua conta.');
  res.redirect('/entrar');
});

// ---------- Recuperação de senha ----------
router.get('/recuperar-senha', (req, res) => {
  res.render('auth/forgot', { title: 'Recuperar senha', sent: false, error: null, email: '' });
});

router.post('/recuperar-senha', async (req, res) => {
  const email = clean(req.body.email, 200).toLowerCase();
  if (!isEmail(email)) {
    return res.status(422).render('auth/forgot', { title: 'Recuperar senha', sent: false, error: 'Informe um e-mail válido.', email });
  }
  if (!resetLimiter(`reset:${req.ip}`) || !resetLimiter(`reset:${email}`)) {
    return res.status(429).render('auth/forgot', {
      title: 'Recuperar senha',
      sent: false,
      error: 'Muitas solicitações. Aguarde alguns minutos.',
      email,
    });
  }
  const teacher = get('SELECT id, name FROM teachers WHERE email = ?', email);
  if (teacher) {
    const token = randomToken(32);
    const expires = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    run('DELETE FROM password_resets WHERE teacher_id = ? AND used_at IS NULL', teacher.id);
    run('INSERT INTO password_resets (token_hash, teacher_id, expires_at) VALUES (?, ?, ?)', sha256(token), teacher.id, expires);
    const link = `${config.appUrl}/redefinir-senha/${token}`;
    try {
      await sendMail({
        to: email,
        subject: 'EixoFit — redefinição de senha',
        text:
          `Olá, ${teacher.name}!\n\nRecebemos um pedido para redefinir a senha da sua conta EixoFit.\n` +
          `Para criar uma nova senha, acesse o link abaixo (válido por 1 hora):\n\n${link}\n\n` +
          'Se você não fez esse pedido, ignore este e-mail. Sua senha atual continua valendo.\n\nEquipe EixoFit',
      });
    } catch (err) {
      console.error('[mail] falha ao enviar e-mail de recuperação:', err.message);
      return res.status(503).render('auth/forgot', {
        title: 'Recuperar senha',
        sent: false,
        error: 'Não foi possível enviar o e-mail agora. Tente novamente mais tarde.',
        email,
      });
    }
  }
  // Mesma resposta para e-mails cadastrados ou não (não revela quem tem conta)
  res.render('auth/forgot', { title: 'Recuperar senha', sent: true, error: null, email: '' });
});

function findValidReset(token) {
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(token || '')) return null;
  const row = get('SELECT * FROM password_resets WHERE token_hash = ?', sha256(token));
  if (!row || row.used_at || new Date(row.expires_at) < new Date()) return null;
  return row;
}

router.get('/redefinir-senha/:token', (req, res) => {
  const reset = findValidReset(req.params.token);
  res.render('auth/reset', { title: 'Nova senha', valid: Boolean(reset), token: req.params.token, errors: {} });
});

router.post('/redefinir-senha/:token', async (req, res) => {
  const reset = findValidReset(req.params.token);
  if (!reset) return res.status(410).render('auth/reset', { title: 'Nova senha', valid: false, token: '', errors: {} });
  const password = String(req.body.password || '');
  const confirm = String(req.body.password_confirm || '');
  const errors = {};
  const pwErr = passwordProblem(password);
  if (pwErr) errors.password = pwErr;
  else if (password !== confirm) errors.password_confirm = 'As senhas não conferem.';
  if (Object.keys(errors).length) {
    return res.status(422).render('auth/reset', { title: 'Nova senha', valid: true, token: req.params.token, errors });
  }
  const hash = await hashPassword(password);
  tx(() => {
    run("UPDATE teachers SET password_hash = ?, updated_at = datetime('now') WHERE id = ?", hash, reset.teacher_id);
    run("UPDATE password_resets SET used_at = datetime('now') WHERE token_hash = ?", reset.token_hash);
    // Encerra todas as sessões abertas com a senha antiga
    run('DELETE FROM sessions WHERE teacher_id = ?', reset.teacher_id);
  });
  res.flash('success', 'Senha alterada com sucesso. Entre com a nova senha.');
  res.redirect('/entrar');
});

export default router;
