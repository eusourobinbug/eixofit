import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { config } from '../config.js';
import { randomToken } from './security.js';
import { verifyCsrf } from '../middleware/csrf.js';

const MAX_BYTES = 3 * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES, files: 3, fields: 40 },
});

/**
 * Middleware para formulários com arquivo: faz o parse multipart e só depois
 * verifica o token CSRF (que vem no corpo do formulário).
 */
export function withUpload(fields) {
  const parser = upload.fields(fields.map((name) => ({ name, maxCount: 1 })));
  return (req, res, next) => {
    parser(req, res, (err) => {
      if (err) {
        req.uploadError =
          err.code === 'LIMIT_FILE_SIZE' ? 'A imagem deve ter no máximo 3 MB.' : 'Não foi possível receber o arquivo enviado.';
      }
      verifyCsrf(req, res, next);
    });
  };
}

function detectImageType(buffer) {
  if (buffer.length > 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return 'png';
  if (buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'jpg';
  return null;
}

/**
 * Valida (PNG ou JPEG, conferindo os bytes iniciais) e salva a imagem em
 * diretório privado, fora da pasta pública. Retorna o nome do arquivo.
 */
export function saveImage(file) {
  if (!file) return { file: null };
  const type = detectImageType(file.buffer);
  if (!type) return { error: 'Envie uma imagem PNG ou JPG.' };
  fs.mkdirSync(config.uploadDir, { recursive: true });
  const name = `${randomToken(18)}.${type}`;
  fs.writeFileSync(path.join(config.uploadDir, name), file.buffer);
  return { file: name };
}

export function uploadPath(name) {
  if (!name || !/^[A-Za-z0-9_-]+\.(png|jpg)$/.test(name)) return null;
  const p = path.join(config.uploadDir, name);
  return fs.existsSync(p) ? p : null;
}

export function removeImage(name) {
  const p = uploadPath(name);
  if (p) fs.rmSync(p, { force: true });
}

export function firstFile(req, field) {
  return req.files?.[field]?.[0] || null;
}
