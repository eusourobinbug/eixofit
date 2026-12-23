/**
 * Testes dos fluxos críticos da EixoFit, contra um servidor real com banco
 * temporário: cadastro/login, isolamento entre professores, alunos, fichas,
 * PDF (acentos e várias páginas), link compartilhado, revogação e WhatsApp.
 *
 *   npm test
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractText, getDocumentProxy } from 'unpdf';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 3900 + Math.floor(Math.random() * 90);
const BASE = `http://127.0.0.1:${PORT}`;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'eixofit-test-'));
let server;

class Client {
  constructor() {
    this.cookies = new Map();
    this.csrf = null;
  }
  cookieHeader() {
    return [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
  }
  store(res) {
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(';');
      const i = pair.indexOf('=');
      const k = pair.slice(0, i);
      const v = pair.slice(i + 1);
      if (!v || /expires=Thu, 01 Jan 1970/i.test(c)) this.cookies.delete(k);
      else this.cookies.set(k, v);
    }
  }
  async request(method, url, { form, json, headers = {} } = {}) {
    const h = { cookie: this.cookieHeader(), ...headers };
    let body;
    if (form) {
      h['content-type'] = 'application/x-www-form-urlencoded';
      body = new URLSearchParams({ _csrf: this.csrf || '', ...form }).toString();
    }
    if (json) {
      h['content-type'] = 'application/json';
      h['x-csrf-token'] = this.csrf || '';
      body = JSON.stringify(json);
    }
    const res = await fetch(BASE + url, { method, headers: h, body, redirect: 'manual' });
    this.store(res);
    return res;
  }
  async get(url) {
    const res = await this.request('GET', url);
    const type = res.headers.get('content-type') || '';
    if (type.includes('text/html')) {
      const html = await res.text();
      const m = html.match(/name="csrf-token" content="([^"]+)"/);
      if (m) this.csrf = m[1];
      return { res, html };
    }
    return { res, html: null };
  }
  post(url, form) {
    return this.request('POST', url, { form });
  }
}

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`${BASE}/healthz`);
      if (r.ok) return;
    } catch {
      /* aguardando */
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('Servidor não iniciou');
}

async function signup(name, email) {
  const c = new Client();
  await c.get('/cadastro');
  const res = await c.post('/cadastro', { name, email, password: 'senha-forte-123', password_confirm: 'senha-forte-123' });
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('location'), '/painel');
  return c;
}

async function createStudent(c, overrides = {}) {
  await c.get('/alunos/novo');
  const fd = new FormData();
  const fields = {
    _csrf: c.csrf,
    full_name: 'José Conceição Araújo',
    phone: '(11) 98765-4321',
    email: 'jose@example.com',
    goal: 'Hipertrofia',
    level: 'iniciante',
    status: 'ativo',
    private_notes: 'NOTA-PRIVADA-SECRETA',
    restrictions: 'RESTRICAO-SAUDE-SECRETA',
    ...overrides,
  };
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  const res = await fetch(`${BASE}/alunos`, { method: 'POST', body: fd, headers: { cookie: c.cookieHeader() }, redirect: 'manual' });
  c.store(res);
  assert.equal(res.status, 302, 'cadastro do aluno deve redirecionar');
  const id = Number(res.headers.get('location').split('/').pop());
  assert.ok(id > 0);
  return id;
}

async function createPlan(c, studentId) {
  await c.get(`/fichas/nova?aluno=${studentId}`);
  const res = await c.post('/fichas', { student_id: String(studentId), name: 'Ficha Ação', goal: '', start_date: '2026-11-01', review_date: '2026-12-15' });
  assert.equal(res.status, 302);
  const m = res.headers.get('location').match(/\/fichas\/(\d+)\/editar/);
  assert.ok(m);
  return Number(m[1]);
}

function bigPlanPayload() {
  const names = ['Supino reto com halteres', 'Agachamento búlgaro', 'Elevação lateral', 'Rosca martelo', 'Tríceps francês', 'Panturrilha em pé'];
  return {
    name: 'Hipertrofia — Fase 1 (ABC)',
    goal: 'Ganho de massa muscular, ênfase em força',
    start_date: '2026-11-01',
    review_date: '2026-12-15',
    general_notes: 'Aquecimento obrigatório. Hidratação: beba água! Atenção à execução.',
    days: ['Treino A — Peito', 'Treino B — Costas', 'Treino C — Pernas'].map((dayName, d) => ({
      name: dayName,
      notes: 'Cadência 2-0-2, ação controlada.',
      exercises: Array.from({ length: 14 }, (_, i) => ({
        name: `${names[i % names.length]} ${d + 1}.${i + 1}`,
        sets: '4',
        reps: i % 3 === 0 ? '30s' : '10-12',
        load: i % 4 === 0 ? 'Peso corporal' : i % 4 === 1 ? 'A definir' : '20 kg',
        rest: '60s',
        notes: i % 2 === 0 ? 'Observação específica com acentuação: não arqueie a lombar, mantenha a postura e respire corretamente durante toda a execução do movimento.' : '',
        video_url: i % 5 === 0 ? 'https://www.youtube.com/watch?v=exemplo' : '',
      })),
    })),
  };
}

before(async () => {
  server = spawn(process.execPath, ['src/server.js'], {
    cwd: ROOT,
    env: {
      ...process.env,
      EIXOFIT_SKIP_DOTENV: '1',
      NODE_ENV: 'test',
      PORT: String(PORT),
      APP_URL: BASE,
      DATABASE_PATH: path.join(TMP, 'test.db'),
      UPLOAD_DIR: path.join(TMP, 'uploads'),
      DEV_MAIL_DIR: path.join(TMP, 'mail'),
      SMTP_HOST: '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  server.stderr.on('data', (d) => process.stderr.write(`[server] ${d}`));
  await waitForServer();
});

after(async () => {
  if (server && server.exitCode === null) {
    const exited = new Promise((r) => server.once('exit', r));
    server.kill();
    await exited;
  }
  try {
    fs.rmSync(TMP, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  } catch {
    /* Windows pode manter o arquivo bloqueado por instantes; é só uma pasta temporária */
  }
});

// ---------------------------------------------------------------------------

test('cadastro, login, logout e senha errada', async () => {
  const c = await signup('Professora Márcia', 'marcia@example.com');
  let { res, html } = await c.get('/painel');
  assert.equal(res.status, 200);
  assert.match(html, /Olá, Márcia!/);
  assert.match(html, /Alunos ativos/);

  // e-mail duplicado
  const dup = new Client();
  await dup.get('/cadastro');
  const r1 = await dup.post('/cadastro', { name: 'X', email: 'MARCIA@example.com', password: 'senha-forte-123', password_confirm: 'senha-forte-123' });
  assert.equal(r1.status, 422);

  // campos obrigatórios
  const r2 = await dup.post('/cadastro', { name: '', email: 'invalido', password: '123', password_confirm: '123' });
  assert.equal(r2.status, 422);

  // logout
  const out = await c.post('/sair', {});
  assert.equal(out.status, 302);
  ({ res } = await c.get('/painel'));
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('location'), '/entrar');

  // senha errada / certa
  await c.get('/entrar');
  const bad = await c.post('/entrar', { email: 'marcia@example.com', password: 'errada-123' });
  assert.equal(bad.status, 401);
  const ok = await c.post('/entrar', { email: 'marcia@example.com', password: 'senha-forte-123' });
  assert.equal(ok.status, 302);
  ({ res } = await c.get('/painel'));
  assert.equal(res.status, 200);
});

test('POST sem token CSRF é recusado', async () => {
  const c = await signup('Prof CSRF', 'csrf@example.com');
  const res = await c.request('POST', '/sair', { form: {}, headers: {} });
  assert.equal(res.status, 302); // com token válido funciona
  const c2 = await signup('Prof CSRF2', 'csrf2@example.com');
  c2.csrf = 'token-invalido-aaaaaaaaaaaaaaaaaaaaaa';
  const bad = await c2.post('/sair', {});
  assert.equal(bad.status, 403);
  // multipart em rota sem upload também é recusado
  const fd = new FormData();
  fd.append('x', '1');
  const mp = await fetch(`${BASE}/sair`, { method: 'POST', body: fd, headers: { cookie: c2.cookieHeader() }, redirect: 'manual' });
  assert.equal(mp.status, 415);
});

test('recuperação de senha: e-mail salvo localmente, link de uso único', async () => {
  const c = await signup('Prof Reset', 'reset@example.com');
  const anon = new Client();
  await anon.get('/recuperar-senha');
  const r = await anon.post('/recuperar-senha', { email: 'reset@example.com' });
  assert.equal(r.status, 200);
  const r2 = await anon.post('/recuperar-senha', { email: 'naoexiste@example.com' });
  assert.equal(r2.status, 200); // mesma resposta, sem revelar contas
  const files = fs.readdirSync(path.join(TMP, 'mail'));
  assert.equal(files.length, 1);
  const mail = fs.readFileSync(path.join(TMP, 'mail', files[0]), 'utf8');
  const link = mail.match(/\/redefinir-senha\/([A-Za-z0-9_-]+)/)[0];
  await anon.get(link);
  const ok = await anon.post(link, { password: 'nova-senha-456', password_confirm: 'nova-senha-456' });
  assert.equal(ok.status, 302);
  // sessão antiga encerrada
  const { res } = await c.get('/painel');
  assert.equal(res.status, 302);
  // link não pode ser reutilizado
  const again = await anon.post(link, { password: 'outra-senha-789', password_confirm: 'outra-senha-789' });
  assert.equal(again.status, 410);
  await anon.get('/entrar');
  const login = await anon.post('/entrar', { email: 'reset@example.com', password: 'nova-senha-456' });
  assert.equal(login.status, 302);
});

test('cadastro de aluno: validação, telefone normalizado, pesquisa e arquivamento', async () => {
  const c = await signup('Prof Alunos', 'alunos@example.com');
  // validação de obrigatórios
  await c.get('/alunos/novo');
  const fd = new FormData();
  fd.append('_csrf', c.csrf);
  fd.append('full_name', '');
  fd.append('phone', '123');
  const bad = await fetch(`${BASE}/alunos`, { method: 'POST', body: fd, headers: { cookie: c.cookieHeader() }, redirect: 'manual' });
  assert.equal(bad.status, 422);
  const badHtml = await bad.text();
  assert.match(badHtml, /Informe o nome completo/);
  assert.match(badHtml, /Telefone inválido/);

  const id = await createStudent(c);
  let { html } = await c.get(`/alunos/${id}`);
  assert.match(html, /José Conceição Araújo/);
  assert.match(html, /\+55 \(11\) 98765-4321/);

  // pesquisa sem acento encontra nome acentuado
  ({ html } = await c.get('/alunos?q=conceicao'));
  assert.match(html, /José Conceição Araújo/);
  ({ html } = await c.get('/alunos?q=inexistente'));
  assert.doesNotMatch(html, /José Conceição Araújo/);

  // edição
  await c.get(`/alunos/${id}/editar`);
  const fd2 = new FormData();
  for (const [k, v] of Object.entries({ _csrf: c.csrf, full_name: 'José C. Araújo', phone: '+55 21 3333-4444', goal: 'Força', level: 'avancado', status: 'inativo' })) fd2.append(k, v);
  const ed = await fetch(`${BASE}/alunos/${id}`, { method: 'POST', body: fd2, headers: { cookie: c.cookieHeader() }, redirect: 'manual' });
  assert.equal(ed.status, 302);
  ({ html } = await c.get(`/alunos/${id}`));
  assert.match(html, /José C\. Araújo/);
  assert.match(html, /\+55 \(21\) 3333-4444/);
  assert.match(html, /Inativo/);

  // arquivar e restaurar
  const ar = await c.post(`/alunos/${id}/arquivar`, {});
  assert.equal(ar.status, 302);
  ({ html } = await c.get('/alunos'));
  assert.doesNotMatch(html, /<strong>José C\. Araújo/);
  ({ html } = await c.get('/alunos?ver=arquivados'));
  assert.match(html, /José C\. Araújo/);
  await c.post(`/alunos/${id}/restaurar`, {});
  ({ html } = await c.get('/alunos'));
  assert.match(html, /José C\. Araújo/);
});

test('ficha: criação, edição, persistência, duplicação independente e modelo', async () => {
  const c = await signup('Prof Fichas', 'fichas@example.com');
  const studentId = await createStudent(c);
  const planId = await createPlan(c, studentId);
  await c.get(`/fichas/${planId}/editar`);

  // biblioteca disponível via API
  const lib = await c.request('GET', '/api/exercicios?q=agachamento', { headers: { accept: 'application/json' } });
  const libData = await lib.json();
  assert.ok(libData.exercises.length >= 3);
  const libEx = libData.exercises[0];

  // validação no servidor
  const invalid = await c.request('PUT', `/api/fichas/${planId}`, { json: { name: '', days: [{ name: 'A', exercises: [{ name: '' , video_url: 'javascript:alert(1)'}] }] } });
  assert.equal(invalid.status, 422);
  const invData = await invalid.json();
  assert.ok(invData.errors.some((e) => /nome da ficha/.test(e)));
  assert.ok(invData.errors.some((e) => /link de vídeo/.test(e)));

  const payload = {
    name: 'Força — Ciclo 1',
    goal: 'Força máxima',
    start_date: '2026-11-01',
    review_date: '2026-12-01',
    general_notes: 'Descanse bem entre os treinos.',
    days: [
      { name: 'Treino A', notes: '', exercises: [
        { source_exercise_id: libEx.id, name: libEx.name, sets: '5', reps: '5', load: 'A definir', rest: '2 min', notes: 'Técnica perfeita', video_url: 'youtube.com/watch?v=abc' },
        { name: 'Prancha', sets: '3', reps: '40s', load: 'Peso corporal', rest: '30s' },
      ] },
      { name: 'Superiores', exercises: [{ name: 'Supino', sets: '4', reps: '8', load: '40 kg', rest: '90s' }] },
    ],
  };
  const save = await c.request('PUT', `/api/fichas/${planId}`, { json: payload });
  assert.equal(save.status, 200);

  // persistência: reabrir o editor e conferir os dados
  let { html } = await c.get(`/fichas/${planId}/editar`);
  const data = JSON.parse(html.match(/<script type="application\/json" id="plan-data">(.*?)<\/script>/s)[1]);
  assert.equal(data.name, 'Força — Ciclo 1');
  assert.equal(data.days.length, 2);
  assert.equal(data.days[0].exercises[0].load, 'A definir');
  assert.equal(data.days[0].exercises[0].video_url, 'https://youtube.com/watch?v=abc');
  assert.equal(data.days[0].exercises[1].load, 'Peso corporal');
  assert.equal(data.days[1].name, 'Superiores');

  // reordenar (troca de posição) e remover
  payload.days[0].exercises.reverse();
  payload.days.pop();
  await c.request('PUT', `/api/fichas/${planId}`, { json: payload });
  ({ html } = await c.get(`/fichas/${planId}/editar`));
  const data2 = JSON.parse(html.match(/id="plan-data">(.*?)<\/script>/s)[1]);
  assert.equal(data2.days.length, 1);
  assert.equal(data2.days[0].exercises[0].name, 'Prancha');

  // duplicar: alterar a cópia não altera a original
  await c.get(`/fichas/${planId}`);
  const dup = await c.post(`/fichas/${planId}/duplicar`, { student_id: String(studentId) });
  const copyId = Number(dup.headers.get('location').match(/\/fichas\/(\d+)/)[1]);
  assert.notEqual(copyId, planId);
  await c.get(`/fichas/${copyId}/editar`);
  const changed = structuredClone(payload);
  changed.name = 'Cópia alterada';
  changed.days[0].exercises[0].sets = '99';
  await c.request('PUT', `/api/fichas/${copyId}`, { json: changed });
  ({ html } = await c.get(`/fichas/${planId}/editar`));
  const orig = JSON.parse(html.match(/id="plan-data">(.*?)<\/script>/s)[1]);
  assert.equal(orig.name, 'Força — Ciclo 1');
  assert.notEqual(orig.days[0].exercises[0].sets, '99');

  // editar exercício da biblioteca não altera a ficha
  await c.get(`/exercicios/${libEx.id}/editar`);
  await c.post(`/exercicios/${libEx.id}`, { name: 'NOME ALTERADO NA BIBLIOTECA', muscle_group: 'Quadríceps', equipment: '', instructions: '', video_url: '' });
  ({ html } = await c.get(`/fichas/${planId}`));
  assert.doesNotMatch(html, /NOME ALTERADO NA BIBLIOTECA/);
  assert.match(html, new RegExp(libEx.name));

  // salvar como modelo e criar ficha a partir dele
  await c.get(`/fichas/${planId}`);
  await c.post(`/fichas/${planId}/modelo`, { name: 'Modelo Força' });
  ({ html } = await c.get('/modelos'));
  assert.match(html, /Modelo Força/);
  const tplId = Number(html.match(/href="\/fichas\/(\d+)">\s*<strong>Modelo Força/)[1]);
  await c.get('/fichas/nova');
  const fromTpl = await c.post('/fichas', { student_id: String(studentId), template_id: String(tplId), name: '', start_date: '', review_date: '' });
  const fromTplId = Number(fromTpl.headers.get('location').match(/\/fichas\/(\d+)/)[1]);
  ({ html } = await c.get(`/fichas/${fromTplId}`));
  assert.match(html, /Prancha/);

  // arquivar ficha → vai para o histórico
  await c.post(`/fichas/${planId}/arquivar`, {});
  ({ html } = await c.get(`/alunos/${studentId}`));
  const hist = html.split('Histórico de fichas')[1];
  assert.match(hist, /Força — Ciclo 1/);

  // painel calcula indicadores reais
  ({ html } = await c.get('/painel'));
  assert.match(html, /Alunos ativos<\/span>\s*<span class="stat-value">1</);
  assert.match(html, /Fichas ativas<\/span>\s*<span class="stat-value">2</);
});

test('isolamento: um professor não acessa dados de outro', async () => {
  const a = await signup('Prof A', 'a@example.com');
  const b = await signup('Prof B', 'b@example.com');
  const studentId = await createStudent(a, { full_name: 'Aluno Exclusivo de A' });
  const planId = await createPlan(a, studentId);

  // B não vê o aluno de A em listas
  let { html } = await b.get('/alunos');
  assert.doesNotMatch(html, /Aluno Exclusivo de A/);
  ({ html } = await b.get('/painel'));
  assert.doesNotMatch(html, /Aluno Exclusivo de A/);

  // B recebe 404 em todas as rotas do recurso de A
  for (const url of [`/alunos/${studentId}`, `/alunos/${studentId}/editar`, `/fichas/${planId}`, `/fichas/${planId}/editar`, `/fichas/${planId}/pdf`, `/arquivos/alunos/${studentId}/foto`]) {
    const { res } = await b.get(url);
    assert.equal(res.status, 404, `B não deve acessar ${url}`);
  }
  await b.get('/painel');
  const put = await b.request('PUT', `/api/fichas/${planId}`, { json: { name: 'invadido', days: [{ name: 'A', exercises: [] }] } });
  assert.equal(put.status, 404);
  for (const url of [`/alunos/${studentId}/arquivar`, `/fichas/${planId}/arquivar`, `/fichas/${planId}/link`, `/fichas/${planId}/duplicar`]) {
    const r = await b.post(url, {});
    assert.equal(r.status, 404, `B não deve executar ${url}`);
  }
  // B não pode criar ficha para aluno de A
  await b.get('/fichas/nova');
  const cr = await b.post('/fichas', { student_id: String(studentId), name: 'x' });
  assert.equal(cr.status, 422);

  // sem login, rotas privadas redirecionam / API retorna 401
  const anon = new Client();
  const { res } = await anon.get(`/fichas/${planId}/pdf`);
  assert.equal(res.status, 302);
  const api = await anon.request('GET', '/api/exercicios', { headers: { accept: 'application/json' } });
  assert.equal(api.status, 401);

  // A continua com acesso
  ({ html } = await a.get(`/fichas/${planId}`));
  assert.match(html, /Ficha Ação/);
});

test('PDF: A4, acentos, várias páginas, links, sem dados privados', async () => {
  const c = await signup('Profª Conceição Araújo', 'pdf@example.com');
  const studentId = await createStudent(c);
  const planId = await createPlan(c, studentId);
  await c.get(`/fichas/${planId}/editar`);
  const save = await c.request('PUT', `/api/fichas/${planId}`, { json: bigPlanPayload() });
  assert.equal(save.status, 200);

  const res = await c.request('GET', `/fichas/${planId}/pdf?download=1`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'application/pdf');
  assert.match(res.headers.get('content-disposition'), /attachment; filename="eixofit-.*\.pdf"/);
  const buf = new Uint8Array(await res.arrayBuffer());
  fs.mkdirSync(path.join(ROOT, 'test-output'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'test-output', 'ficha-teste.pdf'), buf);

  const pdf = await getDocumentProxy(buf.slice());
  assert.ok(pdf.numPages >= 3, `esperado várias páginas, obtido ${pdf.numPages}`);
  const page1 = await pdf.getPage(1);
  const [, , w, h] = page1.view;
  assert.ok(Math.abs(w - 595.28) < 1 && Math.abs(h - 841.89) < 1, 'formato A4');

  const { text } = await extractText(pdf, { mergePages: false });
  const all = text.join('\n');
  for (const s of ['EixoFit', 'Profª Conceição Araújo', 'José Conceição Araújo', 'Hipertrofia — Fase 1 (ABC)', 'Ganho de massa muscular, ênfase em força', '01/11/2026', '15/12/2026', 'Treino A — Peito', 'Treino C — Pernas', 'Agachamento búlgaro', 'Elevação lateral', 'Tríceps francês', 'Peso corporal', 'A definir', 'Orientações do professor', 'Hidratação', 'Gerado em', `Página 1 de ${pdf.numPages}`]) {
    assert.ok(all.includes(s), `PDF deve conter "${s}"`);
  }
  assert.ok(!all.includes('NOTA-PRIVADA-SECRETA'), 'PDF não pode conter observações privadas');
  assert.ok(!all.includes('RESTRICAO-SAUDE-SECRETA'), 'PDF não pode conter restrições');
  assert.ok(text.slice(1).some((t) => t.includes('(continuação)')), 'treinos longos continuam na página seguinte');

  // links clicáveis
  let links = 0;
  for (let i = 1; i <= pdf.numPages; i++) {
    const ann = await (await pdf.getPage(i)).getAnnotations();
    links += ann.filter((a) => a.subtype === 'Link' && /youtube\.com/.test(a.url || '')).length;
  }
  assert.ok(links >= 3, `esperado links de vídeo clicáveis, obtido ${links}`);

  // nenhuma linha de exercício cortada: cada nome aparece inteiro numa única página
  for (let d = 1; d <= 3; d++) {
    for (let i = 1; i <= 14; i++) {
      const label = `${d}.${i}`;
      const pages = text.filter((t) => new RegExp(` ${label.replace('.', '\\.')}(\\s|$)`).test(t));
      assert.equal(pages.length, 1, `exercício ${label} deve aparecer em exatamente uma página`);
    }
  }
});

test('link compartilhado: página pública, PDF, revogação e substituição', async () => {
  const c = await signup('Prof Link', 'link@example.com');
  const studentId = await createStudent(c);
  const planId = await createPlan(c, studentId);
  await c.get(`/fichas/${planId}/editar`);
  await c.request('PUT', `/api/fichas/${planId}`, { json: bigPlanPayload() });

  let { html } = await c.get(`/fichas/${planId}`);
  assert.match(html, /Qualquer pessoa que receber o link poderá visualizar/);
  assert.match(html, /Ativar link/);
  await c.post(`/fichas/${planId}/link`, {});
  ({ html } = await c.get(`/fichas/${planId}`));
  const url = html.match(/id="share-url" readonly value="([^"]+)"/)[1];
  const token = url.split('/f/')[1];
  assert.match(token, /^[A-Za-z0-9_-]{43}$/, 'token aleatório de 256 bits');
  assert.doesNotMatch(url, /jose|conceicao|98765|\/\d+$/i, 'URL sem nome, telefone ou id sequencial');

  // mensagem do WhatsApp preparada
  const waHref = html.match(/id="wa-open" href="([^"]+)"/)[1].replace(/&amp;/g, '&');
  const wa = new URL(waHref);
  assert.equal(wa.origin + wa.pathname, 'https://wa.me/5511987654321');
  const msg = wa.searchParams.get('text');
  assert.ok(msg.startsWith('Olá, José! 💪'));
  assert.ok(msg.includes('Seu treino está pronto na EixoFit!'));
  assert.ok(msg.includes('📋 Treino: Hipertrofia — Fase 1 (ABC)'));
  assert.ok(msg.includes(`🔗 Acesse sua ficha e baixe o PDF:\n${url}`));
  assert.ok(msg.trim().endsWith('Prof Link'));
  assert.match(waHref, /%F0%9F%92%AA/, 'emoji codificado na URL');
  assert.match(waHref, /%0A/, 'quebras de linha codificadas');

  // fallback de download presente no HTML (exibido quando não há suporte a compartilhar arquivos)
  assert.match(html, /Baixe o PDF e anexe na conversa do aluno pelo WhatsApp/);
  assert.match(html, /id="native-share-btn"[^>]*hidden/);

  // página pública sem login
  const anon = new Client();
  let r = await anon.get(`/f/${token}`);
  assert.equal(r.res.status, 200);
  assert.match(r.html, /Hipertrofia — Fase 1 \(ABC\)/);
  assert.match(r.html, /Baixar PDF/);
  assert.doesNotMatch(r.html, /NOTA-PRIVADA-SECRETA|RESTRICAO-SAUDE-SECRETA|98765|jose@example/);
  assert.equal(r.res.headers.get('referrer-policy'), 'no-referrer');
  let pdf = await anon.request('GET', `/f/${token}/pdf?download=1`);
  assert.equal(pdf.status, 200);
  assert.equal(pdf.headers.get('content-type'), 'application/pdf');

  // substituir: link antigo para de funcionar
  await c.get(`/fichas/${planId}`);
  await c.post(`/fichas/${planId}/link/substituir`, {});
  ({ html } = await c.get(`/fichas/${planId}`));
  const token2 = html.match(/id="share-url" readonly value="[^"]+\/f\/([^"]+)"/)[1];
  assert.notEqual(token2, token);
  r = await anon.get(`/f/${token}`);
  assert.equal(r.res.status, 404);
  assert.equal((await anon.request('GET', `/f/${token}/pdf`)).status, 404);
  r = await anon.get(`/f/${token2}`);
  assert.equal(r.res.status, 200);

  // revogar
  await c.post(`/fichas/${planId}/link/revogar`, {});
  r = await anon.get(`/f/${token2}`);
  assert.equal(r.res.status, 404);
  assert.match(r.html, /Ficha indisponível/);
  assert.equal((await anon.request('GET', `/f/${token2}/pdf`)).status, 404);

  // token inventado
  r = await anon.get('/f/' + 'a'.repeat(43));
  assert.equal(r.res.status, 404);
});
