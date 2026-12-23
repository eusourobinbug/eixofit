import { Router } from 'express';
import { all, get, run, tx } from '../db/index.js';
import { requireAuth } from '../middleware/auth.js';
import { normalizePhone } from '../lib/phone.js';
import { clean, isEmail, LEVELS, likePattern, nullable, searchKey } from '../lib/text.js';
import { firstFile, removeImage, saveImage, withUpload } from '../lib/uploads.js';
import { revokeShareLinks } from '../models/plans.js';

const router = Router();
router.use('/alunos', requireAuth);

export function findStudent(teacherId, id) {
  const sid = Number(id);
  if (!Number.isInteger(sid) || sid <= 0) return null;
  return get('SELECT * FROM students WHERE id = ? AND teacher_id = ?', sid, teacherId) || null;
}

function validateStudent(body) {
  const values = {
    full_name: clean(body.full_name, 120),
    phone_input: clean(body.phone, 30),
    email: clean(body.email, 200).toLowerCase(),
    goal: clean(body.goal, 300),
    level: clean(body.level, 20),
    private_notes: clean(body.private_notes, 4000),
    restrictions: clean(body.restrictions, 4000),
    status: body.status === 'inativo' ? 'inativo' : 'ativo',
  };
  const errors = {};
  if (!values.full_name) errors.full_name = 'Informe o nome completo.';
  values.phone = normalizePhone(values.phone_input);
  if (!values.phone_input) errors.phone = 'Informe o telefone com DDD (ex.: +55 11 98765-4321).';
  else if (!values.phone) errors.phone = 'Telefone inválido. Use DDD e número, com o código do país (ex.: +55 11 98765-4321).';
  if (values.email && !isEmail(values.email)) errors.email = 'E-mail inválido.';
  if (!values.goal) errors.goal = 'Informe o objetivo do treinamento.';
  if (!LEVELS[values.level]) errors.level = 'Selecione o nível.';
  return { values, errors };
}

// ---------- Lista ----------
router.get('/alunos', (req, res) => {
  const q = clean(req.query.q, 100);
  const view = ['ativos', 'inativos', 'arquivados'].includes(req.query.ver) ? req.query.ver : 'todos';
  const where = ['teacher_id = ?'];
  const params = [req.teacher.id];
  if (view === 'arquivados') where.push('archived_at IS NOT NULL');
  else where.push('archived_at IS NULL');
  if (view === 'ativos') where.push("status = 'ativo'");
  if (view === 'inativos') where.push("status = 'inativo'");
  if (q) {
    where.push("search_name LIKE ? ESCAPE '\\'");
    params.push(likePattern(q));
  }
  const students = all(
    `SELECT s.id, s.full_name, s.goal, s.level, s.status, s.photo_file, s.archived_at, s.is_demo, s.phone,
            (SELECT COUNT(*) FROM plans p WHERE p.student_id = s.id AND p.status = 'ativa') AS active_plans
       FROM students s WHERE ${where.join(' AND ')}
      ORDER BY s.full_name COLLATE NOCASE LIMIT 500`,
    ...params
  );
  res.render('students/index', { title: 'Alunos', students, q, view });
});

// ---------- Cadastro ----------
router.get('/alunos/novo', (req, res) => {
  res.render('students/form', { title: 'Cadastrar aluno', student: null, values: { level: 'iniciante', status: 'ativo' }, errors: {} });
});

router.post('/alunos', withUpload(['photo']), (req, res) => {
  const { values, errors } = validateStudent(req.body);
  if (req.uploadError) errors.photo = req.uploadError;
  let photo = null;
  if (!Object.keys(errors).length && firstFile(req, 'photo')) {
    const saved = saveImage(firstFile(req, 'photo'));
    if (saved.error) errors.photo = saved.error;
    else photo = saved.file;
  }
  if (Object.keys(errors).length) {
    return res.status(422).render('students/form', { title: 'Cadastrar aluno', student: null, values: { ...values, phone: values.phone_input }, errors });
  }
  const { lastInsertRowid } = run(
    `INSERT INTO students (teacher_id, full_name, search_name, photo_file, phone, email, goal, level, private_notes, restrictions, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    req.teacher.id,
    values.full_name,
    searchKey(values.full_name),
    photo,
    values.phone,
    values.email || null,
    values.goal,
    values.level,
    nullable(values.private_notes),
    nullable(values.restrictions),
    values.status
  );
  res.flash('success', 'Aluno cadastrado com sucesso.');
  res.redirect(`/alunos/${lastInsertRowid}`);
});

// ---------- Detalhes e histórico ----------
router.get('/alunos/:id', (req, res, next) => {
  const student = findStudent(req.teacher.id, req.params.id);
  if (!student) return next();
  const plans = all(
    `SELECT p.id, p.name, p.goal, p.start_date, p.review_date, p.status, p.archived_at, p.updated_at, p.created_at,
            (SELECT COUNT(*) FROM plan_days d WHERE d.plan_id = p.id) AS days_count,
            (SELECT COUNT(*) FROM share_links l WHERE l.plan_id = p.id AND l.revoked_at IS NULL) AS shared
       FROM plans p WHERE p.student_id = ? AND p.teacher_id = ?
      ORDER BY p.created_at DESC, p.id DESC`,
    student.id,
    req.teacher.id
  );
  const templates = all('SELECT id, name FROM plans WHERE teacher_id = ? AND is_template = 1 ORDER BY name COLLATE NOCASE', req.teacher.id);
  res.render('students/show', {
    title: student.full_name,
    student,
    currentPlans: plans.filter((p) => p.status === 'ativa'),
    pastPlans: plans.filter((p) => p.status === 'arquivada'),
    templates,
  });
});

// ---------- Edição ----------
router.get('/alunos/:id/editar', (req, res, next) => {
  const student = findStudent(req.teacher.id, req.params.id);
  if (!student) return next();
  res.render('students/form', { title: 'Editar aluno', student, values: student, errors: {} });
});

router.post('/alunos/:id', withUpload(['photo']), (req, res, next) => {
  const student = findStudent(req.teacher.id, req.params.id);
  if (!student) return next();
  const { values, errors } = validateStudent(req.body);
  if (req.uploadError) errors.photo = req.uploadError;
  let photo = student.photo_file;
  let newPhoto = null;
  if (!Object.keys(errors).length && firstFile(req, 'photo')) {
    const saved = saveImage(firstFile(req, 'photo'));
    if (saved.error) errors.photo = saved.error;
    else newPhoto = saved.file;
  }
  if (Object.keys(errors).length) {
    return res.status(422).render('students/form', { title: 'Editar aluno', student, values: { ...values, phone: values.phone_input }, errors });
  }
  if (newPhoto) {
    removeImage(student.photo_file);
    photo = newPhoto;
  } else if (req.body.remove_photo === '1') {
    removeImage(student.photo_file);
    photo = null;
  }
  run(
    `UPDATE students SET full_name = ?, search_name = ?, photo_file = ?, phone = ?, email = ?, goal = ?, level = ?,
            private_notes = ?, restrictions = ?, status = ?, updated_at = datetime('now')
      WHERE id = ? AND teacher_id = ?`,
    values.full_name,
    searchKey(values.full_name),
    photo,
    values.phone,
    values.email || null,
    values.goal,
    values.level,
    nullable(values.private_notes),
    nullable(values.restrictions),
    values.status,
    student.id,
    req.teacher.id
  );
  res.flash('success', 'Dados do aluno atualizados.');
  res.redirect(`/alunos/${student.id}`);
});

// ---------- Arquivar / restaurar ----------
router.post('/alunos/:id/arquivar', (req, res, next) => {
  const student = findStudent(req.teacher.id, req.params.id);
  if (!student) return next();
  tx(() => {
    run("UPDATE students SET archived_at = datetime('now'), updated_at = datetime('now') WHERE id = ?", student.id);
    // Links públicos das fichas do aluno deixam de funcionar
    for (const p of all('SELECT id FROM plans WHERE student_id = ?', student.id)) revokeShareLinks(p.id);
  });
  res.flash('success', `${student.full_name} foi arquivado(a). Os links compartilhados das fichas foram desativados.`);
  res.redirect('/alunos');
});

router.post('/alunos/:id/restaurar', (req, res, next) => {
  const student = findStudent(req.teacher.id, req.params.id);
  if (!student) return next();
  run("UPDATE students SET archived_at = NULL, updated_at = datetime('now') WHERE id = ?", student.id);
  res.flash('success', `${student.full_name} foi restaurado(a).`);
  res.redirect(`/alunos/${student.id}`);
});

export default router;
