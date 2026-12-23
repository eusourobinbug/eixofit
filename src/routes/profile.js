import { Router } from 'express';
import { get, run } from '../db/index.js';
import { requireAuth } from '../middleware/auth.js';
import { normalizePhone } from '../lib/phone.js';
import { hashPassword, verifyPassword } from '../lib/security.js';
import { clean, nullable } from '../lib/text.js';
import { firstFile, removeImage, saveImage, withUpload } from '../lib/uploads.js';
import { sha256 } from '../lib/security.js';
import { SESSION_COOKIE } from '../middleware/auth.js';

const router = Router();
router.use('/perfil', requireAuth);

router.get('/perfil', (req, res) => {
  res.render('profile/edit', { title: 'Perfil e configurações', values: req.teacher, errors: {}, pwErrors: {} });
});

router.post('/perfil', withUpload(['photo', 'logo']), (req, res) => {
  const t = req.teacher;
  const values = {
    ...t,
    name: clean(req.body.name, 120),
    phone_input: clean(req.body.phone, 30),
    professional_registry: clean(req.body.professional_registry, 60),
  };
  const errors = {};
  if (!values.name) errors.name = 'Informe seu nome.';
  let phone = null;
  if (values.phone_input) {
    phone = normalizePhone(values.phone_input);
    if (!phone) errors.phone = 'Telefone inválido. Use DDD e número, com código do país.';
  }
  if (req.uploadError) errors.photo = req.uploadError;

  const saved = {};
  if (!Object.keys(errors).length) {
    for (const field of ['photo', 'logo']) {
      const file = firstFile(req, field);
      if (!file) continue;
      const r = saveImage(file);
      if (r.error) errors[field] = r.error;
      else saved[field] = r.file;
    }
  }
  if (Object.keys(errors).length) {
    for (const f of Object.values(saved)) removeImage(f);
    return res.status(422).render('profile/edit', {
      title: 'Perfil e configurações',
      values: { ...values, phone: values.phone_input },
      errors,
      pwErrors: {},
    });
  }

  let photo = t.photo_file;
  let logo = t.logo_file;
  if (saved.photo) {
    removeImage(photo);
    photo = saved.photo;
  } else if (req.body.remove_photo === '1') {
    removeImage(photo);
    photo = null;
  }
  if (saved.logo) {
    removeImage(logo);
    logo = saved.logo;
  } else if (req.body.remove_logo === '1') {
    removeImage(logo);
    logo = null;
  }
  run(
    `UPDATE teachers SET name = ?, phone = ?, professional_registry = ?, photo_file = ?, logo_file = ?, updated_at = datetime('now')
      WHERE id = ?`,
    values.name,
    phone,
    nullable(values.professional_registry),
    photo,
    logo,
    t.id
  );
  res.flash('success', 'Perfil atualizado.');
  res.redirect('/perfil');
});

router.post('/perfil/senha', async (req, res) => {
  const current = String(req.body.current_password || '');
  const password = String(req.body.password || '');
  const confirm = String(req.body.password_confirm || '');
  const row = get('SELECT password_hash FROM teachers WHERE id = ?', req.teacher.id);
  const pwErrors = {};
  if (!(await verifyPassword(current, row.password_hash))) pwErrors.current_password = 'Senha atual incorreta.';
  if (password.length < 8) pwErrors.password = 'A nova senha deve ter pelo menos 8 caracteres.';
  else if (password !== confirm) pwErrors.password_confirm = 'As senhas não conferem.';
  if (Object.keys(pwErrors).length) {
    return res.status(422).render('profile/edit', { title: 'Perfil e configurações', values: req.teacher, errors: {}, pwErrors });
  }
  run("UPDATE teachers SET password_hash = ?, updated_at = datetime('now') WHERE id = ?", await hashPassword(password), req.teacher.id);
  // Mantém a sessão atual e encerra as demais
  run('DELETE FROM sessions WHERE teacher_id = ? AND token_hash <> ?', req.teacher.id, sha256(req.cookies[SESSION_COOKIE]));
  res.flash('success', 'Senha alterada. As outras sessões abertas foram encerradas.');
  res.redirect('/perfil');
});

export default router;
