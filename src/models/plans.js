import { all, get, run, tx } from '../db/index.js';
import { clean, isIsoDate, nullable, normalizeUrl } from '../lib/text.js';
import { randomToken } from '../lib/security.js';

/** Busca uma ficha garantindo que pertence ao professor. */
export function findPlan(teacherId, planId) {
  const id = Number(planId);
  if (!Number.isInteger(id) || id <= 0) return null;
  return (
    get(
      `SELECT p.*, s.full_name AS student_name, s.phone AS student_phone, s.archived_at AS student_archived_at
         FROM plans p LEFT JOIN students s ON s.id = p.student_id
        WHERE p.id = ? AND p.teacher_id = ?`,
      id,
      teacherId
    ) || null
  );
}

/** Carrega divisões e exercícios de uma ficha. */
export function loadPlanContent(planId) {
  const days = all('SELECT id, name, notes, position FROM plan_days WHERE plan_id = ? ORDER BY position, id', planId);
  const exercises = all(
    `SELECT e.* FROM plan_exercises e JOIN plan_days d ON d.id = e.day_id
      WHERE d.plan_id = ? ORDER BY e.position, e.id`,
    planId
  );
  const byDay = new Map(days.map((d) => [d.id, { ...d, exercises: [] }]));
  for (const ex of exercises) byDay.get(ex.day_id)?.exercises.push({ ...ex });
  return [...byDay.values()];
}

export function loadFullPlan(teacherId, planId) {
  const plan = findPlan(teacherId, planId);
  if (!plan) return null;
  return { ...plan, days: loadPlanContent(plan.id) };
}

const LIMITS = { name: 120, goal: 300, notes: 4000, dayName: 60, dayNotes: 1000, exName: 120, short: 60, exNotes: 1000 };

/**
 * Valida o conteúdo enviado pelo editor. Retorna { errors, data }.
 * data = { name, goal, start_date, review_date, general_notes, days: [...] }
 */
export function validatePlanInput(input, { teacherId, isTemplate }) {
  const errors = [];
  const name = clean(input?.name, LIMITS.name);
  if (!name) errors.push('Informe o nome da ficha.');
  const start = clean(input?.start_date, 10) || null;
  const review = clean(input?.review_date, 10) || null;
  if (!isTemplate) {
    if (start && !isIsoDate(start)) errors.push('Data de início inválida.');
    if (review && !isIsoDate(review)) errors.push('Data de revisão inválida.');
    if (start && review && isIsoDate(start) && isIsoDate(review) && review < start) {
      errors.push('A data de revisão deve ser igual ou posterior à data de início.');
    }
  }
  const rawDays = Array.isArray(input?.days) ? input.days.slice(0, 12) : [];
  if (!rawDays.length) errors.push('Adicione pelo menos um treino (ex.: Treino A).');

  const ownedIds = new Set(
    all('SELECT id FROM exercises WHERE teacher_id = ?', teacherId).map((r) => r.id)
  );

  const days = rawDays.map((d, di) => {
    const dayName = clean(d?.name, LIMITS.dayName) || `Treino ${String.fromCharCode(65 + di)}`;
    const rawEx = Array.isArray(d?.exercises) ? d.exercises.slice(0, 40) : [];
    const exercises = rawEx.map((e, ei) => {
      const exName = clean(e?.name, LIMITS.exName);
      if (!exName) errors.push(`${dayName}: o exercício ${ei + 1} está sem nome.`);
      const url = normalizeUrl(e?.video_url);
      if (!url.ok) errors.push(`${dayName}: o link de vídeo de "${exName || `exercício ${ei + 1}`}" não é válido (use http:// ou https://).`);
      const sourceId = Number(e?.source_exercise_id);
      return {
        name: exName,
        source_exercise_id: Number.isInteger(sourceId) && ownedIds.has(sourceId) ? sourceId : null,
        sets: nullable(e?.sets, LIMITS.short),
        reps: nullable(e?.reps, LIMITS.short),
        load: nullable(e?.load, LIMITS.short),
        rest: nullable(e?.rest, LIMITS.short),
        notes: nullable(e?.notes, LIMITS.exNotes),
        video_url: url.ok ? url.value : null,
      };
    });
    return { name: dayName, notes: nullable(d?.notes, LIMITS.dayNotes), exercises };
  });

  return {
    errors,
    data: {
      name,
      goal: nullable(input?.goal, LIMITS.goal),
      start_date: isTemplate ? null : start,
      review_date: isTemplate ? null : review,
      general_notes: nullable(input?.general_notes, LIMITS.notes),
      days,
    },
  };
}

function insertContent(planId, days) {
  days.forEach((day, di) => {
    const { lastInsertRowid: dayId } = run(
      'INSERT INTO plan_days (plan_id, position, name, notes) VALUES (?, ?, ?, ?)',
      planId,
      di,
      day.name,
      day.notes ?? null
    );
    day.exercises.forEach((ex, ei) => {
      run(
        `INSERT INTO plan_exercises (day_id, position, source_exercise_id, name, sets, reps, load, rest, notes, video_url)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        dayId,
        ei,
        ex.source_exercise_id ?? null,
        ex.name,
        ex.sets ?? null,
        ex.reps ?? null,
        ex.load ?? null,
        ex.rest ?? null,
        ex.notes ?? null,
        ex.video_url ?? null
      );
    });
  });
}

/** Substitui todo o conteúdo da ficha (em transação). */
export function savePlan(planId, data) {
  tx(() => {
    run(
      `UPDATE plans SET name = ?, goal = ?, start_date = ?, review_date = ?, general_notes = ?, updated_at = datetime('now')
        WHERE id = ?`,
      data.name,
      data.goal,
      data.start_date,
      data.review_date,
      data.general_notes,
      planId
    );
    run('DELETE FROM plan_days WHERE plan_id = ?', planId);
    insertContent(planId, data.days);
  });
}

/** Cria uma nova ficha (ou modelo) copiando o conteúdo informado. */
export function createPlan({ teacherId, studentId = null, isTemplate = false, data }) {
  return tx(() => {
    const { lastInsertRowid } = run(
      `INSERT INTO plans (teacher_id, student_id, is_template, name, goal, start_date, review_date, general_notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      teacherId,
      isTemplate ? null : studentId,
      isTemplate ? 1 : 0,
      data.name,
      data.goal ?? null,
      isTemplate ? null : data.start_date ?? null,
      isTemplate ? null : data.review_date ?? null,
      data.general_notes ?? null
    );
    const id = Number(lastInsertRowid);
    insertContent(id, data.days || []);
    return id;
  });
}

/** Copia profunda: a nova ficha não compartilha linhas com a original. */
export function copyPlan(teacherId, planId, { studentId, isTemplate, name, keepDates = false }) {
  const source = loadFullPlan(teacherId, planId);
  if (!source) return null;
  return createPlan({
    teacherId,
    studentId,
    isTemplate,
    data: {
      name: name || source.name,
      goal: source.goal,
      start_date: keepDates ? source.start_date : null,
      review_date: keepDates ? source.review_date : null,
      general_notes: source.general_notes,
      days: source.days.map((d) => ({
        name: d.name,
        notes: d.notes,
        exercises: d.exercises.map((e) => ({ ...e })),
      })),
    },
  });
}

// ---------- Links de compartilhamento ----------

export function activeShareLink(planId) {
  return get('SELECT * FROM share_links WHERE plan_id = ? AND revoked_at IS NULL ORDER BY id DESC LIMIT 1', planId) || null;
}

export function revokeShareLinks(planId) {
  run("UPDATE share_links SET revoked_at = datetime('now') WHERE plan_id = ? AND revoked_at IS NULL", planId);
}

/** Cria um novo link (revogando qualquer link anterior da ficha). */
export function createShareLink(planId) {
  return tx(() => {
    revokeShareLinks(planId);
    const token = randomToken(32);
    run('INSERT INTO share_links (plan_id, token) VALUES (?, ?)', planId, token);
    return token;
  });
}

/** Resolve um token público. Só retorna fichas ativas de alunos não arquivados. */
export function findSharedPlan(token) {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{40,60}$/.test(token)) return null;
  const row = get(
    `SELECT p.id, p.teacher_id
       FROM share_links l
       JOIN plans p ON p.id = l.plan_id
       JOIN students s ON s.id = p.student_id
      WHERE l.token = ? AND l.revoked_at IS NULL
        AND p.is_template = 0 AND p.status = 'ativa' AND s.archived_at IS NULL`,
    token
  );
  if (!row) return null;
  return loadFullPlan(row.teacher_id, row.id);
}
