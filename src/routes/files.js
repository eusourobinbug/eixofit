import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { uploadPath } from '../lib/uploads.js';
import { findStudent } from './students.js';

/** Arquivos privados: só o professor dono consegue acessar. */
const router = Router();
router.use('/arquivos', requireAuth);

function send(res, name, next) {
  const file = uploadPath(name);
  if (!file) return next();
  res.sendFile(file, { headers: { 'Cache-Control': 'private, max-age=300' } });
}

router.get('/arquivos/alunos/:id/foto', (req, res, next) => {
  const student = findStudent(req.teacher.id, req.params.id);
  if (!student) return next();
  send(res, student.photo_file, next);
});

router.get('/arquivos/perfil/foto', (req, res, next) => send(res, req.teacher.photo_file, next));
router.get('/arquivos/perfil/logo', (req, res, next) => send(res, req.teacher.logo_file, next));

export default router;
