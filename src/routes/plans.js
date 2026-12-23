import { Router } from 'express';
import { all, get, run, tx } from '../db/index.js';
import { config } from '../config.js';
import { requireAuth } from '../middleware/auth.js';
import { clean, firstName, isIsoDate, todayIso, addDaysIso } from '../lib/text.js';
import { formatPhone } from '../lib/phone.js';
import { sendPdf, studentFacingView, pdfFileName } from '../lib/pdf.js';
import {
  activeShareLink,
  copyPlan,
  createPlan,
  createShareLink,
  findPlan,
  loadFullPlan,
  revokeShareLinks,
  savePlan,
  validatePlanInput,
} from '../models/plans.js';
import { findStudent } from './students.js';

const router = Router();
router.use(['/fichas', '/modelos', '/api/fichas'], requireAuth);

const DEFAULT_GENERAL_NOTES = '';

export function shareUrl(token) {
  return `${config.appUrl}/f/${token}`;
}

export function buildWhatsAppMessage({ studentName, planName, link, teacherName }) {
  return (
    `Olá, ${firstName(studentName)}! 💪\n\n` +
    'Seu treino está pronto na EixoFit!\n\n' +
    `📋 Treino: ${planName}\n` +
    '🔗 Acesse sua ficha e baixe o PDF:\n' +
    `${link}\n\n` +
    'Qualquer dúvida sobre os exercícios, fale comigo.\n\n' +
    `${teacherName}`
  );
}

function backTo(plan) {
  return plan.is_template ? '/modelos' : `/alunos/${plan.student_id}`;
}

// ---------- Lista de fichas ----------
router.get('/fichas', (req, res) => {
  const view = req.query.ver === 'arquivadas' ? 'arquivadas' : 'ativas';
  const plans = all(
    `SELECT p.id, p.name, p.goal, p.start_date, p.review_date, p.status, p.updated_at,
            s.id AS student_id, s.full_name AS student_name
       FROM plans p JOIN students s ON s.id = p.student_id
      WHERE p.teacher_id = ? AND p.is_template = 0 AND p.status = ? AND s.archived_at IS NULL
      ORDER BY ${view === 'ativas' ? "COALESCE(p.review_date, '9999-12-31') ASC," : ''} p.updated_at DESC
      LIMIT 500`,
    req.teacher.id,
    view === 'ativas' ? 'ativa' : 'arquivada'
  );
  res.render('plans/index', { title: 'Fichas', plans, view });
});

// ---------- Nova ficha ----------
router.get('/fichas/nova', (req, res) => {
  const students = all(
    "SELECT id, full_name, goal FROM students WHERE teacher_id = ? AND archived_at IS NULL ORDER BY status = 'ativo' DESC, full_name COLLATE NOCASE",
    req.teacher.id
  );
  const templates = all('SELECT id, name FROM plans WHERE teacher_id = ? AND is_template = 1 ORDER BY name COLLATE NOCASE', req.teacher.id);
  const today = todayIso();
  res.render('plans/new', {
    title: 'Criar treino',
    students,
    templates,
    values: {
      student_id: req.query.aluno || '',
      template_id: req.query.modelo || '',
      start_date: today,
      review_date: addDaysIso(today, 42),
    },
    errors: {},
  });
});

router.post('/fichas', (req, res) => {
  const tid = req.teacher.id;
  const values = {
    student_id: clean(req.body.student_id, 20),
    template_id: clean(req.body.template_id, 20),
    name: clean(req.body.name, 120),
    goal: clean(req.body.goal, 300),
    start_date: clean(req.body.start_date, 10),
    review_date: clean(req.body.review_date, 10),
  };
  const errors = {};
  const student = findStudent(tid, values.student_id);
  if (!student || student.archived_at) errors.student_id = 'Selecione um aluno.';
  const template = values.template_id ? findPlan(tid, values.template_id) : null;
  if (values.template_id && (!template || !template.is_template)) errors.template_id = 'Modelo não encontrado.';
  if (values.start_date && !isIsoDate(values.start_date)) errors.start_date = 'Data inválida.';
  if (values.review_date && !isIsoDate(values.review_date)) errors.review_date = 'Data inválida.';
  if (!errors.start_date && !errors.review_date && values.start_date && values.review_date && values.review_date < values.start_date) {
    errors.review_date = 'A revisão deve ser depois do início.';
  }
  if (Object.keys(errors).length) {
    const students = all("SELECT id, full_name, goal FROM students WHERE teacher_id = ? AND archived_at IS NULL ORDER BY full_name COLLATE NOCASE", tid);
    const templates = all('SELECT id, name FROM plans WHERE teacher_id = ? AND is_template = 1 ORDER BY name COLLATE NOCASE', tid);
    return res.status(422).render('plans/new', { title: 'Criar treino', students, templates, values, errors });
  }

  let planId;
  if (template) {
    planId = tx(() => {
      const id = copyPlan(tid, template.id, { studentId: student.id, isTemplate: false, name: values.name || template.name });
      run(
        `UPDATE plans SET goal = COALESCE(?, goal), start_date = ?, review_date = ? WHERE id = ?`,
        values.goal || null,
        values.start_date || null,
        values.review_date || null,
        id
      );
      return id;
    });
  } else {
    planId = createPlan({
      teacherId: tid,
      studentId: student.id,
      data: {
        name: values.name || 'Treino',
        goal: values.goal || student.goal,
        start_date: values.start_date || null,
        review_date: values.review_date || null,
        general_notes: DEFAULT_GENERAL_NOTES,
        days: [{ name: 'Treino A', notes: null, exercises: [] }],
      },
    });
  }
  res.redirect(`/fichas/${planId}/editar`);
});

// ---------- Modelos ----------
router.get('/modelos', (req, res) => {
  const templates = all(
    `SELECT p.id, p.name, p.goal, p.updated_at,
            (SELECT COUNT(*) FROM plan_days d WHERE d.plan_id = p.id) AS days_count
       FROM plans p WHERE p.teacher_id = ? AND p.is_template = 1 ORDER BY p.name COLLATE NOCASE`,
    req.teacher.id
  );
  res.render('plans/templates', { title: 'Modelos de treino', templates });
});

router.post('/modelos', (req, res) => {
  const id = createPlan({
    teacherId: req.teacher.id,
    isTemplate: true,
    data: { name: clean(req.body.name, 120) || 'Novo modelo', goal: null, general_notes: null, days: [{ name: 'Treino A', exercises: [] }] },
  });
  res.redirect(`/fichas/${id}/editar`);
});

// ---------- Editor ----------
router.get('/fichas/:id/editar', (req, res, next) => {
  const plan = loadFullPlan(req.teacher.id, req.params.id);
  if (!plan) return next();
  if (plan.status === 'arquivada') {
    res.flash('error', 'Reative a ficha antes de editá-la.');
    return res.redirect(`/fichas/${plan.id}`);
  }
  const editorData = {
    id: plan.id,
    is_template: Boolean(plan.is_template),
    name: plan.name,
    goal: plan.goal || '',
    start_date: plan.start_date || '',
    review_date: plan.review_date || '',
    general_notes: plan.general_notes || '',
    days: plan.days.map((d) => ({
      name: d.name,
      notes: d.notes || '',
      exercises: d.exercises.map((e) => ({
        source_exercise_id: e.source_exercise_id,
        name: e.name,
        sets: e.sets || '',
        reps: e.reps || '',
        load: e.load || '',
        rest: e.rest || '',
        notes: e.notes || '',
        video_url: e.video_url || '',
      })),
    })),
  };
  res.render('plans/editor', { title: `Editar: ${plan.name}`, plan, editorData, backUrl: backTo(plan) });
});

router.put('/api/fichas/:id', (req, res) => {
  const plan = findPlan(req.teacher.id, req.params.id);
  if (!plan) return res.status(404).json({ error: 'Ficha não encontrada.' });
  if (plan.status === 'arquivada') return res.status(409).json({ error: 'Esta ficha está arquivada. Reative-a para editar.' });
  const { errors, data } = validatePlanInput(req.body, { teacherId: req.teacher.id, isTemplate: Boolean(plan.is_template) });
  if (errors.length) return res.status(422).json({ errors });
  savePlan(plan.id, data);
  res.json({ ok: true, updated_at: new Date().toISOString() });
});

// ---------- Visualização (como o aluno recebe) + compartilhamento ----------
router.get('/fichas/:id', (req, res, next) => {
  const plan = loadFullPlan(req.teacher.id, req.params.id);
  if (!plan) return next();
  const view = studentFacingView(plan, req.teacher);
  const link = plan.is_template ? null : activeShareLink(plan.id);
  const url = link ? shareUrl(link.token) : null;
  const students = all(
    'SELECT id, full_name FROM students WHERE teacher_id = ? AND archived_at IS NULL ORDER BY full_name COLLATE NOCASE',
    req.teacher.id
  );
  res.render('plans/show', {
    title: plan.name,
    plan,
    view,
    shareLink: link,
    shareUrl: url,
    whatsappMessage: url
      ? buildWhatsAppMessage({ studentName: plan.student_name, planName: plan.name, link: url, teacherName: req.teacher.name })
      : '',
    studentPhoneDigits: plan.student_phone || '',
    studentPhoneLabel: formatPhone(plan.student_phone || ''),
    pdfName: pdfFileName(view),
    students,
    backUrl: backTo(plan),
  });
});

router.get('/fichas/:id/pdf', (req, res, next) => {
  const plan = loadFullPlan(req.teacher.id, req.params.id);
  if (!plan) return next();
  sendPdf(res, studentFacingView(plan, req.teacher), { download: req.query.download === '1' });
});

// ---------- Ações ----------
router.post('/fichas/:id/duplicar', (req, res, next) => {
  const plan = findPlan(req.teacher.id, req.params.id);
  if (!plan) return next();
  let studentId = plan.student_id;
  if (req.body.student_id) {
    const target = findStudent(req.teacher.id, req.body.student_id);
    if (!target || target.archived_at) {
      res.flash('error', 'Aluno de destino inválido.');
      return res.redirect(`/fichas/${plan.id}`);
    }
    studentId = target.id;
  }
  const isTemplate = Boolean(plan.is_template) && !req.body.student_id;
  const id = copyPlan(req.teacher.id, plan.id, {
    studentId: isTemplate ? null : studentId,
    isTemplate,
    name: `${plan.name} (cópia)`.slice(0, 120),
    keepDates: !isTemplate && !plan.is_template,
  });
  res.flash('success', 'Ficha duplicada. Esta é a cópia — as alterações aqui não afetam a original.');
  res.redirect(`/fichas/${id}/editar`);
});

router.post('/fichas/:id/modelo', (req, res, next) => {
  const plan = findPlan(req.teacher.id, req.params.id);
  if (!plan) return next();
  const name = clean(req.body.name, 120) || `Modelo — ${plan.name}`.slice(0, 120);
  copyPlan(req.teacher.id, plan.id, { studentId: null, isTemplate: true, name });
  res.flash('success', `Modelo "${name}" salvo. Use-o ao criar novos treinos.`);
  res.redirect(`/fichas/${plan.id}`);
});

router.post('/fichas/:id/arquivar', (req, res, next) => {
  const plan = findPlan(req.teacher.id, req.params.id);
  if (!plan || plan.is_template) return next();
  tx(() => {
    run("UPDATE plans SET status = 'arquivada', archived_at = datetime('now'), updated_at = datetime('now') WHERE id = ?", plan.id);
    revokeShareLinks(plan.id);
  });
  res.flash('success', 'Ficha arquivada e movida para o histórico. O link compartilhado foi desativado.');
  res.redirect(`/alunos/${plan.student_id}`);
});

router.post('/fichas/:id/reativar', (req, res, next) => {
  const plan = findPlan(req.teacher.id, req.params.id);
  if (!plan || plan.is_template) return next();
  run("UPDATE plans SET status = 'ativa', archived_at = NULL, updated_at = datetime('now') WHERE id = ?", plan.id);
  res.flash('success', 'Ficha reativada.');
  res.redirect(`/fichas/${plan.id}`);
});

router.post('/fichas/:id/excluir', (req, res, next) => {
  const plan = findPlan(req.teacher.id, req.params.id);
  if (!plan || !plan.is_template) return next(); // fichas de alunos são arquivadas, não excluídas
  run('DELETE FROM plans WHERE id = ? AND teacher_id = ?', plan.id, req.teacher.id);
  res.flash('success', 'Modelo excluído. As fichas criadas a partir dele não foram alteradas.');
  res.redirect('/modelos');
});

// ---------- Link de compartilhamento ----------
function sharablePlan(req) {
  const plan = findPlan(req.teacher.id, req.params.id);
  if (!plan || plan.is_template) return { error: 'not_found' };
  if (plan.status !== 'ativa') return { plan, error: 'Reative a ficha para compartilhá-la.' };
  if (plan.student_archived_at) return { plan, error: 'Restaure o aluno para compartilhar a ficha.' };
  return { plan };
}

router.post('/fichas/:id/link', (req, res, next) => {
  const { plan, error } = sharablePlan(req);
  if (error === 'not_found') return next();
  if (error) {
    res.flash('error', error);
  } else if (activeShareLink(plan.id)) {
    res.flash('success', 'O link já está ativo.');
  } else {
    createShareLink(plan.id);
    res.flash('success', 'Link ativado. Qualquer pessoa com o link poderá ver esta ficha.');
  }
  res.redirect(`/fichas/${plan.id}#compartilhar`);
});

router.post('/fichas/:id/link/substituir', (req, res, next) => {
  const { plan, error } = sharablePlan(req);
  if (error === 'not_found') return next();
  if (error) res.flash('error', error);
  else {
    createShareLink(plan.id);
    res.flash('success', 'Novo link gerado. O link anterior parou de funcionar.');
  }
  res.redirect(`/fichas/${plan.id}#compartilhar`);
});

router.post('/fichas/:id/link/revogar', (req, res, next) => {
  const plan = findPlan(req.teacher.id, req.params.id);
  if (!plan || plan.is_template) return next();
  revokeShareLinks(plan.id);
  res.flash('success', 'Link revogado. Quem tiver o link antigo não conseguirá mais acessar a ficha.');
  res.redirect(`/fichas/${plan.id}#compartilhar`);
});

export default router;
