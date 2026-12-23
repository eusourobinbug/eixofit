import { Router } from 'express';
import { config } from '../config.js';
import { all, get } from '../db/index.js';
import { requireAuth } from '../middleware/auth.js';
import { addDaysIso, likePattern, todayIso } from '../lib/text.js';

const router = Router();

router.get('/painel', requireAuth, (req, res) => {
  const tid = req.teacher.id;
  const today = todayIso();
  const soon = addDaysIso(today, config.reviewSoonDays);
  const q = String(req.query.q || '').slice(0, 100);

  const activeStudents = get(
    "SELECT COUNT(*) AS n FROM students WHERE teacher_id = ? AND archived_at IS NULL AND status = 'ativo'",
    tid
  ).n;
  const activePlans = get(
    `SELECT COUNT(*) AS n FROM plans p JOIN students s ON s.id = p.student_id
      WHERE p.teacher_id = ? AND p.is_template = 0 AND p.status = 'ativa' AND s.archived_at IS NULL`,
    tid
  ).n;
  const reviews = all(
    `SELECT p.id, p.name, p.review_date, s.full_name AS student_name, s.id AS student_id
       FROM plans p JOIN students s ON s.id = p.student_id
      WHERE p.teacher_id = ? AND p.is_template = 0 AND p.status = 'ativa' AND s.archived_at IS NULL
        AND p.review_date IS NOT NULL AND p.review_date <= ?
      ORDER BY p.review_date ASC LIMIT 20`,
    tid,
    soon
  );
  const overdue = reviews.filter((r) => r.review_date < today).length;

  const students = all(
    `SELECT s.id, s.full_name, s.goal, s.level, s.status, s.photo_file, s.is_demo,
            (SELECT COUNT(*) FROM plans p WHERE p.student_id = s.id AND p.status = 'ativa') AS active_plans
       FROM students s
      WHERE s.teacher_id = ? AND s.archived_at IS NULL AND (? = '' OR s.search_name LIKE ? ESCAPE '\\')
      ORDER BY s.status = 'ativo' DESC, s.full_name COLLATE NOCASE
      LIMIT 12`,
    tid,
    q.trim(),
    likePattern(q)
  );

  res.render('dashboard', {
    title: 'Painel',
    stats: { activeStudents, activePlans, reviewsCount: reviews.length, overdue },
    reviews,
    students,
    q,
  });
});

export default router;
