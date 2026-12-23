import PDFDocument from 'pdfkit';
import { formatDate, formatDateTime } from './text.js';
import { uploadPath } from './uploads.js';

/**
 * Gera o PDF (A4) de uma ficha. Recebe apenas dados destinados ao aluno —
 * nunca observações privadas ou restrições do cadastro.
 *
 * view = { name, goal, start_date, review_date, general_notes, student_name,
 *          days: [{ name, notes, exercises: [...] }],
 *          teacher: { name, professional_registry, logo_file } }
 */

const COLORS = {
  brand: '#0f766e',
  brandDark: '#134e4a',
  accent: '#ea580c',
  text: '#111827',
  muted: '#4b5563',
  line: '#d1d5db',
  zebra: '#f3f4f6',
  headBg: '#e6f4f1',
};

// Fontes padrão do PDF (Helvetica) usam a codificação WinAnsi, que cobre todos
// os acentos do português. Caracteres fora dela (ex.: emojis) são removidos.
const WIN_ANSI_EXTRA = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ');
export function pdfSafe(value) {
  let out = '';
  for (const ch of String(value ?? '').normalize('NFC')) {
    const code = ch.codePointAt(0);
    if (ch === '\n' || ch === '\t') out += ch;
    else if ((code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff) || WIN_ANSI_EXTRA.has(ch)) out += ch;
    else if (code === 0x2212) out += '-';
    else if (ch === '→' || ch === '➜' || ch === '⇒') out += '->';
    else if (ch === '←') out += '<-';
    else if (ch === '✓' || ch === '✔') out += 'OK';
  }
  return out.replace(/[ \t]+\n/g, '\n').trim();
}

const PAGE = { margin: 40, footer: 34 };

function videoLabel(url) {
  try {
    return `Ver vídeo demonstrativo (${new URL(url).hostname.replace(/^www\./, '')})`;
  } catch {
    return 'Ver vídeo demonstrativo';
  }
}

export function generatePlanPdf(view, { compress = true } = {}) {
  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: PAGE.margin, bottom: PAGE.margin + PAGE.footer, left: PAGE.margin, right: PAGE.margin },
    bufferPages: true,
    compress,
    info: {
      Title: pdfSafe(`${view.name} — ${view.student_name}`),
      Author: pdfSafe(view.teacher.name),
      Creator: 'EixoFit',
      Producer: 'EixoFit',
    },
    lang: 'pt-BR',
  });

  const left = PAGE.margin;
  const width = doc.page.width - PAGE.margin * 2;
  const bottomLimit = () => doc.page.height - doc.page.margins.bottom;
  const generatedAt = formatDateTime(new Date());

  // ---------- Cabeçalho ----------
  function drawBrand(y, small = false) {
    const size = small ? 14 : 20;
    // Marca simples: quadrado arredondado com eixo vertical
    doc.save();
    doc.roundedRect(left, y, size, size, 4).fill(COLORS.brand);
    doc.rect(left + size / 2 - 1, y + 3, 2, size - 6).fill('#ffffff');
    doc.rect(left + 4, y + size / 2 - 1, size - 8, 2).fill('#ffffff');
    doc.restore();
    doc.font('Helvetica-Bold').fontSize(small ? 11 : 16).fillColor(COLORS.brandDark)
      .text('EixoFit', left + size + 6, y + (small ? 1.5 : 2), { lineBreak: false });
  }

  function drawHeader() {
    const top = PAGE.margin;
    drawBrand(top);
    const logo = uploadPath(view.teacher.logo_file);
    let textRight = left + width;
    if (logo) {
      try {
        doc.image(logo, left + width - 110, top - 4, { fit: [110, 46], align: 'right', valign: 'center' });
        textRight = left + width - 120;
      } catch {
        /* logo inválida: ignora */
      }
    }
    const teacherLines = [pdfSafe(view.teacher.name)];
    if (view.teacher.professional_registry) teacherLines.push(pdfSafe(view.teacher.professional_registry));
    doc.font('Helvetica-Bold').fontSize(10).fillColor(COLORS.text);
    const textWidth = 220;
    doc.text(teacherLines[0], textRight - textWidth, top, { width: textWidth, align: 'right' });
    if (teacherLines[1]) {
      doc.font('Helvetica').fontSize(9).fillColor(COLORS.muted)
        .text(teacherLines[1], textRight - textWidth, doc.y, { width: textWidth, align: 'right' });
    }
    doc.y = Math.max(doc.y, top + 50);
    doc.moveTo(left, doc.y).lineTo(left + width, doc.y).lineWidth(1.2).strokeColor(COLORS.brand).stroke();
    doc.y += 14;

    doc.font('Helvetica-Bold').fontSize(20).fillColor(COLORS.text).text(pdfSafe(view.name), left, doc.y, { width });
    doc.moveDown(0.3);
    const meta = [
      ['Aluno(a)', view.student_name],
      ['Objetivo', view.goal],
    ];
    for (const [label, value] of meta) {
      if (!value) continue;
      doc.font('Helvetica-Bold').fontSize(11).fillColor(COLORS.muted).text(`${label}: `, left, doc.y, { continued: true, width });
      doc.font('Helvetica').fillColor(COLORS.text).text(pdfSafe(value));
    }
    const dates = [];
    if (view.start_date) dates.push(`Início: ${formatDate(view.start_date)}`);
    if (view.review_date) dates.push(`Revisão: ${formatDate(view.review_date)}`);
    if (dates.length) {
      doc.font('Helvetica').fontSize(11).fillColor(COLORS.text).text(dates.join('     '), left, doc.y, { width });
    }
    doc.y += 10;
  }

  // ---------- Tabela de exercícios ----------
  const cols = [
    { key: 'idx', label: '#', w: 22, align: 'center' },
    { key: 'name', label: 'Exercício', w: 0, align: 'left' },
    { key: 'sets', label: 'Séries', w: 48, align: 'center' },
    { key: 'reps', label: 'Reps/Duração', w: 78, align: 'center' },
    { key: 'load', label: 'Carga', w: 72, align: 'center' },
    { key: 'rest', label: 'Descanso', w: 60, align: 'center' },
  ];
  cols[1].w = width - cols.reduce((s, c) => s + c.w, 0);
  const PAD = 5;
  const HEAD_H = 20;

  function drawTableHead() {
    const y = doc.y;
    doc.rect(left, y, width, HEAD_H).fill(COLORS.headBg);
    let x = left;
    doc.font('Helvetica-Bold').fontSize(9).fillColor(COLORS.brandDark);
    for (const c of cols) {
      doc.text(c.label, x + 2, y + 6, { width: c.w - 4, align: c.align, lineBreak: false });
      x += c.w;
    }
    doc.y = y + HEAD_H;
  }

  function measureRow(ex) {
    const nameW = cols[1].w - PAD * 2;
    doc.font('Helvetica-Bold').fontSize(10.5);
    let h = doc.heightOfString(pdfSafe(ex.name), { width: nameW });
    if (ex.notes) {
      doc.font('Helvetica').fontSize(9);
      h += 2 + doc.heightOfString(pdfSafe(ex.notes), { width: nameW });
    }
    if (ex.video_url) {
      doc.font('Helvetica').fontSize(9);
      h += 2 + doc.heightOfString(videoLabel(ex.video_url), { width: nameW });
    }
    doc.font('Helvetica').fontSize(10);
    for (const c of cols.slice(2)) {
      h = Math.max(h, doc.heightOfString(pdfSafe(ex[c.key] || '-'), { width: c.w - 6 }));
    }
    return Math.max(h + PAD * 2, 24);
  }

  function drawRow(ex, index, zebra) {
    const y = doc.y;
    const h = measureRow(ex);
    if (zebra) doc.rect(left, y, width, h).fill(COLORS.zebra);
    let x = left;
    doc.font('Helvetica-Bold').fontSize(10).fillColor(COLORS.muted)
      .text(String(index + 1), x, y + PAD, { width: cols[0].w, align: 'center' });
    x += cols[0].w;
    const nameW = cols[1].w - PAD * 2;
    doc.font('Helvetica-Bold').fontSize(10.5).fillColor(COLORS.text).text(pdfSafe(ex.name), x + PAD, y + PAD, { width: nameW });
    if (ex.notes) {
      doc.font('Helvetica').fontSize(9).fillColor(COLORS.muted).text(pdfSafe(ex.notes), x + PAD, doc.y + 2, { width: nameW });
    }
    if (ex.video_url) {
      doc.font('Helvetica').fontSize(9).fillColor(COLORS.accent)
        .text(videoLabel(ex.video_url), x + PAD, doc.y + 2, { width: nameW, link: ex.video_url, underline: true });
    }
    x += cols[1].w;
    doc.font('Helvetica').fontSize(10).fillColor(COLORS.text);
    for (const c of cols.slice(2)) {
      doc.text(pdfSafe(ex[c.key] || '-'), x + 3, y + PAD, { width: c.w - 6, align: 'center' });
      x += c.w;
    }
    doc.moveTo(left, y + h).lineTo(left + width, y + h).lineWidth(0.5).strokeColor(COLORS.line).stroke();
    doc.y = y + h;
  }

  function ensureSpace(h) {
    if (doc.y + h > bottomLimit()) {
      doc.addPage();
      return true;
    }
    return false;
  }

  function drawDayTitle(day, continued = false) {
    doc.font('Helvetica-Bold').fontSize(14);
    const y = doc.y;
    doc.rect(left, y, 4, 18).fill(COLORS.accent);
    doc.fillColor(COLORS.brandDark).text(pdfSafe(day.name) + (continued ? ' (continuação)' : ''), left + 10, y + 2, { width: width - 10 });
    doc.y = Math.max(doc.y, y + 18) + 4;
    if (day.notes && !continued) {
      doc.font('Helvetica').fontSize(10).fillColor(COLORS.muted).text(pdfSafe(day.notes), left, doc.y, { width });
      doc.y += 4;
    }
  }

  function drawDay(day) {
    doc.font('Helvetica').fontSize(10);
    const notesH = day.notes ? doc.heightOfString(pdfSafe(day.notes), { width }) + 4 : 0;
    const firstRowH = day.exercises.length ? measureRow(day.exercises[0]) : 24;
    // Mantém o título junto do cabeçalho da tabela e da primeira linha
    ensureSpace(26 + notesH + HEAD_H + firstRowH);
    drawDayTitle(day);
    if (!day.exercises.length) {
      doc.font('Helvetica-Oblique').fontSize(10).fillColor(COLORS.muted).text('Nenhum exercício cadastrado neste treino.', left, doc.y, { width });
      doc.y += 14;
      return;
    }
    drawTableHead();
    day.exercises.forEach((ex, i) => {
      const h = measureRow(ex);
      // Nunca corta uma linha de exercício entre páginas
      if (doc.y + h > bottomLimit()) {
        doc.addPage();
        drawDayTitle(day, true);
        drawTableHead();
      }
      drawRow(ex, i, i % 2 === 1);
    });
    doc.y += 16;
  }

  function drawGeneralNotes() {
    if (!view.general_notes) return;
    ensureSpace(60);
    doc.font('Helvetica-Bold').fontSize(14).fillColor(COLORS.brandDark).text('Orientações do professor', left, doc.y, { width });
    doc.y += 4;
    const paragraphs = pdfSafe(view.general_notes).split(/\n{2,}/);
    doc.font('Helvetica').fontSize(10.5).fillColor(COLORS.text);
    for (const p of paragraphs) {
      const lines = p.split('\n');
      for (const line of lines) {
        const h = doc.heightOfString(line || ' ', { width });
        ensureSpace(h);
        doc.font('Helvetica').fontSize(10.5).fillColor(COLORS.text).text(line || ' ', left, doc.y, { width });
      }
      doc.y += 6;
    }
  }

  // ---------- Montagem ----------
  drawHeader();
  for (const day of view.days) drawDay(day);
  drawGeneralNotes();

  // Rodapé em todas as páginas
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    const savedBottom = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    const fy = doc.page.height - PAGE.margin - 12;
    doc.moveTo(left, fy - 6).lineTo(left + width, fy - 6).lineWidth(0.5).strokeColor(COLORS.line).stroke();
    drawBrand(fy - 1, true);
    doc.font('Helvetica').fontSize(8.5).fillColor(COLORS.muted)
      .text(`Gerado em ${generatedAt} · Página ${i - range.start + 1} de ${range.count}`, left, fy + 1, {
        width,
        align: 'right',
        lineBreak: false,
      });
    doc.page.margins.bottom = savedBottom;
  }

  doc.end();
  return doc;
}

/** Monta somente os dados que o aluno pode ver (sem dados privados do cadastro). */
export function studentFacingView(plan, teacher) {
  return {
    name: plan.name,
    goal: plan.goal,
    start_date: plan.start_date,
    review_date: plan.review_date,
    general_notes: plan.general_notes,
    student_name: plan.student_name || 'Modelo (sem aluno)',
    days: plan.days.map((d) => ({
      name: d.name,
      notes: d.notes,
      exercises: d.exercises.map((e) => ({
        name: e.name,
        sets: e.sets,
        reps: e.reps,
        load: e.load,
        rest: e.rest,
        notes: e.notes,
        video_url: e.video_url,
      })),
    })),
    teacher: {
      name: teacher.name,
      professional_registry: teacher.professional_registry,
      logo_file: teacher.logo_file,
    },
  };
}

export function pdfFileName(view) {
  const base = `${view.name}-${view.student_name}`
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
    .slice(0, 80);
  return `eixofit-${base || 'ficha'}.pdf`;
}

export function sendPdf(res, view, { download = false } = {}) {
  const filename = pdfFileName(view);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `${download ? 'attachment' : 'inline'}; filename="${filename}"`);
  res.setHeader('Cache-Control', 'private, no-store');
  const doc = generatePlanPdf(view);
  doc.pipe(res);
}
