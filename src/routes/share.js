import { Router } from 'express';
import { get } from '../db/index.js';
import { findSharedPlan } from '../models/plans.js';
import { pdfFileName, sendPdf, studentFacingView } from '../lib/pdf.js';
import { uploadPath } from '../lib/uploads.js';

/** Página pública de leitura da ficha (sem login), acessada pelo token. */
const router = Router();

function resolve(req) {
  const plan = findSharedPlan(req.params.token);
  if (!plan) return null;
  const teacher = get('SELECT id, name, professional_registry, logo_file FROM teachers WHERE id = ?', plan.teacher_id);
  return { plan, teacher, view: studentFacingView(plan, teacher) };
}

function notFound(res) {
  res.status(404).render('share/unavailable', { title: 'Ficha indisponível' });
}

router.use('/f/:token', (req, res, next) => {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  next();
});

router.get('/f/:token', (req, res) => {
  const found = resolve(req);
  if (!found) return notFound(res);
  res.render('share/view', {
    title: found.view.name,
    view: found.view,
    token: req.params.token,
    hasLogo: Boolean(uploadPath(found.teacher.logo_file)),
    pdfName: pdfFileName(found.view),
  });
});

router.get('/f/:token/pdf', (req, res) => {
  const found = resolve(req);
  if (!found) return notFound(res);
  sendPdf(res, found.view, { download: req.query.download === '1' });
});

router.get('/f/:token/logo', (req, res) => {
  const found = resolve(req);
  const file = found && uploadPath(found.teacher.logo_file);
  if (!file) return res.status(404).end();
  res.sendFile(file, { headers: { 'Cache-Control': 'private, max-age=300' } });
});

export default router;
