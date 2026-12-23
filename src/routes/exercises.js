import { Router } from 'express';
import { all, get, run } from '../db/index.js';
import { requireAuth } from '../middleware/auth.js';
import { clean, likePattern, MUSCLE_GROUPS, normalizeUrl, nullable, searchKey } from '../lib/text.js';

const router = Router();
router.use(['/exercicios', '/api/exercicios'], requireAuth);

function findExercise(teacherId, id) {
  const eid = Number(id);
  if (!Number.isInteger(eid) || eid <= 0) return null;
  return get('SELECT * FROM exercises WHERE id = ? AND teacher_id = ? AND archived_at IS NULL', eid, teacherId) || null;
}

function validateExercise(body) {
  const values = {
    name: clean(body.name, 120),
    muscle_group: clean(body.muscle_group, 60),
    equipment: clean(body.equipment, 120),
    instructions: clean(body.instructions, 3000),
    video_url: clean(body.video_url, 500),
  };
  const errors = {};
  if (!values.name) errors.name = 'Informe o nome do exercício.';
  if (!MUSCLE_GROUPS.includes(values.muscle_group)) errors.muscle_group = 'Selecione o grupo muscular.';
  const url = normalizeUrl(values.video_url);
  if (!url.ok) errors.video_url = 'Link inválido. Use um endereço que comece com http:// ou https://.';
  else values.video_url_normalized = url.value;
  return { values, errors };
}

function listExercises(teacherId, q, group) {
  const where = ['teacher_id = ?', 'archived_at IS NULL'];
  const params = [teacherId];
  if (q) {
    where.push("search_name LIKE ? ESCAPE '\\'");
    params.push(likePattern(q));
  }
  if (group && MUSCLE_GROUPS.includes(group)) {
    where.push('muscle_group = ?');
    params.push(group);
  }
  return all(
    `SELECT id, name, muscle_group, equipment, instructions, video_url, is_custom
       FROM exercises WHERE ${where.join(' AND ')} ORDER BY name COLLATE NOCASE LIMIT 500`,
    ...params
  );
}

function insertExercise(teacherId, values) {
  const { lastInsertRowid } = run(
    `INSERT INTO exercises (teacher_id, name, search_name, muscle_group, equipment, instructions, video_url, is_custom)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
    teacherId,
    values.name,
    searchKey(values.name),
    values.muscle_group,
    nullable(values.equipment),
    nullable(values.instructions),
    values.video_url_normalized
  );
  return Number(lastInsertRowid);
}

// ---------- Páginas ----------
router.get('/exercicios', (req, res) => {
  const q = clean(req.query.q, 100);
  const group = clean(req.query.grupo, 60);
  res.render('exercises/index', {
    title: 'Biblioteca de exercícios',
    exercises: listExercises(req.teacher.id, q, group),
    q,
    group,
    groups: MUSCLE_GROUPS,
  });
});

router.get('/exercicios/novo', (req, res) => {
  res.render('exercises/form', { title: 'Novo exercício', exercise: null, values: {}, errors: {}, groups: MUSCLE_GROUPS });
});

router.post('/exercicios', (req, res) => {
  const { values, errors } = validateExercise(req.body);
  if (Object.keys(errors).length) {
    return res.status(422).render('exercises/form', { title: 'Novo exercício', exercise: null, values, errors, groups: MUSCLE_GROUPS });
  }
  insertExercise(req.teacher.id, values);
  res.flash('success', 'Exercício adicionado à biblioteca.');
  res.redirect(`/exercicios?grupo=${encodeURIComponent(values.muscle_group)}`);
});

router.get('/exercicios/:id/editar', (req, res, next) => {
  const exercise = findExercise(req.teacher.id, req.params.id);
  if (!exercise) return next();
  res.render('exercises/form', { title: 'Editar exercício', exercise, values: exercise, errors: {}, groups: MUSCLE_GROUPS });
});

router.post('/exercicios/:id', (req, res, next) => {
  const exercise = findExercise(req.teacher.id, req.params.id);
  if (!exercise) return next();
  const { values, errors } = validateExercise(req.body);
  if (Object.keys(errors).length) {
    return res.status(422).render('exercises/form', { title: 'Editar exercício', exercise, values, errors, groups: MUSCLE_GROUPS });
  }
  run(
    `UPDATE exercises SET name = ?, search_name = ?, muscle_group = ?, equipment = ?, instructions = ?, video_url = ?,
            updated_at = datetime('now') WHERE id = ? AND teacher_id = ?`,
    values.name,
    searchKey(values.name),
    values.muscle_group,
    nullable(values.equipment),
    nullable(values.instructions),
    values.video_url_normalized,
    exercise.id,
    req.teacher.id
  );
  res.flash('success', 'Exercício atualizado. As fichas já montadas não foram alteradas.');
  res.redirect('/exercicios');
});

router.post('/exercicios/:id/remover', (req, res, next) => {
  const exercise = findExercise(req.teacher.id, req.params.id);
  if (!exercise) return next();
  run("UPDATE exercises SET archived_at = datetime('now') WHERE id = ? AND teacher_id = ?", exercise.id, req.teacher.id);
  res.flash('success', `"${exercise.name}" foi removido da biblioteca. As fichas que já o utilizam continuam iguais.`);
  res.redirect('/exercicios');
});

// ---------- API usada pelo editor de fichas ----------
router.get('/api/exercicios', (req, res) => {
  res.json({ exercises: listExercises(req.teacher.id, clean(req.query.q, 100), clean(req.query.grupo, 60)), groups: MUSCLE_GROUPS });
});

router.post('/api/exercicios', (req, res) => {
  const { values, errors } = validateExercise(req.body || {});
  if (Object.keys(errors).length) return res.status(422).json({ errors });
  const id = insertExercise(req.teacher.id, values);
  res.status(201).json({ exercise: get('SELECT id, name, muscle_group, equipment, instructions, video_url FROM exercises WHERE id = ?', id) });
});

export default router;
