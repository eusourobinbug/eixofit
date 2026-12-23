/**
 * Cria uma conta de DEMONSTRAÇÃO com dados FICTÍCIOS.
 *
 * Os dados ficam marcados com is_demo = 1 (professor e alunos) e aparecem na
 * interface com o selo "fictício". Nada aqui toca contas reais.
 *
 *   npm run seed:demo           → cria (ou recria) a conta demo
 *   npm run seed:demo -- --remove → remove a conta demo e todos os seus dados
 */
import { config } from '../src/config.js';
import { get, migrate, openDb, run, tx } from '../src/db/index.js';
import { hashPassword } from '../src/lib/security.js';
import { seedLibraryForTeacher } from '../src/lib/exerciseLibrary.js';
import { addDaysIso, searchKey, todayIso } from '../src/lib/text.js';
import { createPlan } from '../src/models/plans.js';

// Credenciais apenas para uso local da conta de demonstração.
export const DEMO_EMAIL = 'demo@eixofit.local';
export const DEMO_PASSWORD = 'demo-eixofit-2026';

openDb();
migrate({ silent: true });

const existing = get('SELECT id FROM teachers WHERE email = ? AND is_demo = 1', DEMO_EMAIL);
if (existing) {
  run('DELETE FROM teachers WHERE id = ?', existing.id); // cascata remove alunos, fichas e links
}
if (process.argv.includes('--remove')) {
  console.log(existing ? 'Conta de demonstração removida.' : 'Nenhuma conta de demonstração encontrada.');
  process.exit(0);
}
if (get('SELECT id FROM teachers WHERE email = ? AND is_demo = 0', DEMO_EMAIL)) {
  console.error(`Já existe uma conta real com o e-mail ${DEMO_EMAIL}. Nada foi alterado.`);
  process.exit(1);
}

const hash = await hashPassword(DEMO_PASSWORD);
const today = todayIso();

tx(() => {
  const { lastInsertRowid } = run(
    `INSERT INTO teachers (name, email, password_hash, phone, professional_registry, is_demo)
     VALUES (?, ?, ?, ?, ?, 1)`,
    'Prof. Demonstração (fictício)',
    DEMO_EMAIL,
    hash,
    '5511900000000',
    'CREF 000000-G/SP (fictício)'
  );
  const teacherId = Number(lastInsertRowid);
  seedLibraryForTeacher(teacherId);

  const exId = (name) => get('SELECT id FROM exercises WHERE teacher_id = ? AND name = ?', teacherId, name)?.id ?? null;
  const ex = (name, sets, reps, load, rest, notes = null) => ({ source_exercise_id: exId(name), name, sets, reps, load, rest, notes, video_url: null });

  const students = [
    ['Ana Beatriz Conceição (fictícia)', '5511900000001', 'Hipertrofia e definição', 'intermediario', 'ativo', 'Prefere treinar de manhã.', 'Relata leve desconforto no ombro direito.'],
    ['João Márcio Araújo (fictício)', '5521900000002', 'Emagrecimento e condicionamento', 'iniciante', 'ativo', null, null],
    ['Luíza Gonçalves (fictícia)', '5531900000003', 'Preparação para corrida de 10 km', 'avancado', 'ativo', null, 'Asma controlada — sempre com bombinha.'],
    ['Sérgio Antônio Ribeiro (fictício)', '5541900000004', 'Saúde e mobilidade', 'iniciante', 'inativo', 'Pausou os treinos por viagem.', null],
  ];
  const ids = students.map(([name, phone, goal, level, status, notes, restr]) =>
    Number(
      run(
        `INSERT INTO students (teacher_id, full_name, search_name, phone, goal, level, status, private_notes, restrictions, is_demo)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        teacherId, name, searchKey(name), phone, goal, level, status, notes, restr
      ).lastInsertRowid
    )
  );

  // Ficha longa (várias páginas no PDF), com acentos
  createPlan({
    teacherId,
    studentId: ids[0],
    data: {
      name: 'Hipertrofia — Fase 1 (ABC)',
      goal: 'Ganho de massa muscular com ênfase em membros inferiores',
      start_date: addDaysIso(today, -38),
      review_date: addDaysIso(today, 4),
      general_notes:
        'Aquecimento: 8 a 10 minutos de bicicleta ou esteira em ritmo leve antes de cada treino.\n\n' +
        'Frequência: treinar de 4 a 5 vezes por semana, seguindo a sequência A → B → C.\n\n' +
        'Hidratação: leve uma garrafa de água e beba ao longo do treino.\n\n' +
        'Atenção: em caso de dor articular, interrompa o exercício e me avise.',
      days: [
        {
          name: 'Treino A — Peito, ombros e tríceps',
          notes: 'Cadência controlada: 2 segundos na descida.',
          exercises: [
            ex('Supino reto com halteres', '4', '10-12', '18 kg', '90s', 'Escápulas apoiadas no banco.'),
            ex('Supino inclinado com halteres', '3', '10-12', '14 kg', '90s'),
            ex('Crucifixo com halteres', '3', '12-15', '10 kg', '60s'),
            ex('Crossover na polia', '3', '15', 'A definir', '60s', 'Foco na contração no final do movimento.'),
            ex('Desenvolvimento com halteres', '3', '10', '12 kg', '90s'),
            ex('Elevação lateral', '4', '12-15', '6 kg', '45s', 'Não ultrapasse a linha dos ombros (atenção ao ombro direito).'),
            ex('Tríceps na polia (pulley)', '3', '12', '25 kg', '60s'),
            ex('Tríceps francês', '3', '10-12', '10 kg', '60s'),
            ex('Prancha frontal', '3', '40s', 'Peso corporal', '30s'),
          ],
        },
        {
          name: 'Treino B — Costas e bíceps',
          notes: null,
          exercises: [
            ex('Puxada frontal na polia', '4', '10-12', '45 kg', '90s'),
            ex('Remada baixa sentada', '4', '10-12', '40 kg', '90s'),
            ex('Remada unilateral com halter', '3', '10 cada lado', '16 kg', '60s'),
            ex('Pulldown com braços estendidos', '3', '12-15', '20 kg', '60s'),
            ex('Face pull', '3', '15', '15 kg', '45s'),
            ex('Rosca direta com barra', '3', '10-12', '20 kg', '60s'),
            ex('Rosca martelo', '3', '12', '10 kg', '60s'),
            ex('Rosca Scott', '3', '10', '15 kg', '60s'),
            ex('Dead bug', '3', '10 cada lado', 'Peso corporal', '30s'),
          ],
        },
        {
          name: 'Treino C — Pernas e glúteos',
          notes: 'Treino mais longo: reserve 70 minutos.',
          exercises: [
            ex('Agachamento livre', '4', '8-10', '40 kg', '2 min', 'Profundidade até onde mantiver a coluna neutra.'),
            ex('Leg press 45°', '4', '12', '120 kg', '90s'),
            ex('Cadeira extensora', '3', '12-15', '35 kg', '60s'),
            ex('Agachamento búlgaro', '3', '10 cada perna', '8 kg', '90s'),
            ex('Stiff com barra', '4', '10', '30 kg', '90s'),
            ex('Mesa flexora', '3', '12', '30 kg', '60s'),
            ex('Elevação de quadril (hip thrust)', '4', '10-12', '50 kg', '90s', 'Segure 1 segundo no topo.'),
            ex('Abdução de quadril na máquina', '3', '15-20', '40 kg', '45s'),
            ex('Caminhada lateral com elástico', '3', '20 passos', 'Elástico médio', '45s'),
            ex('Panturrilha em pé', '4', '15', '60 kg', '45s'),
            ex('Panturrilha sentado', '3', '20', '30 kg', '45s'),
            ex('Esteira', '1', '15 min', 'Ritmo moderado', '-', 'Finalize com caminhada leve.'),
          ],
        },
      ],
    },
  });

  // Ficha arquivada (histórico)
  const oldId = createPlan({
    teacherId,
    studentId: ids[0],
    data: {
      name: 'Adaptação — Full body',
      goal: 'Adaptação ao treinamento',
      start_date: addDaysIso(today, -100),
      review_date: addDaysIso(today, -39),
      general_notes: 'Fase de adaptação concluída.',
      days: [{ name: 'Treino único', exercises: [ex('Agachamento goblet', '3', '12', '12 kg', '60s'), ex('Flexão de braços', '3', '10', 'Peso corporal', '60s')] }],
    },
  });
  run("UPDATE plans SET status = 'arquivada', archived_at = datetime('now', '-38 days') WHERE id = ?", oldId);

  createPlan({
    teacherId,
    studentId: ids[1],
    data: {
      name: 'Condicionamento — Iniciante',
      goal: 'Emagrecimento',
      start_date: addDaysIso(today, -50),
      review_date: addDaysIso(today, -3),
      general_notes: 'Treinar 3 vezes por semana, com um dia de descanso entre os treinos.',
      days: [
        { name: 'Treino A', exercises: [ex('Bicicleta ergométrica', '1', '10 min', 'Leve', '-'), ex('Agachamento com peso corporal', '3', '15', 'Peso corporal', '45s'), ex('Remada baixa sentada', '3', '12', '25 kg', '60s'), ex('Flexão de braços', '3', '8', 'Peso corporal', '60s', 'Pode apoiar os joelhos.')] },
        { name: 'Treino B', exercises: [ex('Esteira', '1', '15 min', 'Caminhada rápida', '-'), ex('Leg press 45°', '3', '15', '60 kg', '60s'), ex('Puxada frontal na polia', '3', '12', '30 kg', '60s'), ex('Prancha frontal', '3', '20s', 'Peso corporal', '30s')] },
      ],
    },
  });

  createPlan({
    teacherId,
    studentId: ids[2],
    data: {
      name: 'Fortalecimento para corrida',
      goal: 'Prevenção de lesões e economia de corrida',
      start_date: addDaysIso(today, -10),
      review_date: addDaysIso(today, 32),
      general_notes: 'Fazer nos dias sem treino intervalado.',
      days: [{ name: 'Força para corredores', exercises: [ex('Agachamento búlgaro', '3', '8 cada perna', '12 kg', '90s'), ex('Levantamento terra romeno com halteres', '3', '10', '16 kg', '90s'), ex('Subida no banco (step up)', '3', '10 cada perna', '8 kg', '60s'), ex('Panturrilha em pé', '4', '15', 'Peso corporal', '45s'), ex('Prancha lateral', '3', '30s cada lado', 'Peso corporal', '30s')] }],
    },
  });

  createPlan({
    teacherId,
    isTemplate: true,
    data: {
      name: 'Modelo — Iniciante full body',
      goal: 'Adaptação',
      general_notes: 'Aquecer 5 a 10 minutos antes do treino.',
      days: [{ name: 'Treino A', exercises: [ex('Agachamento goblet', '3', '12', 'A definir', '60s'), ex('Remada baixa sentada', '3', '12', 'A definir', '60s'), ex('Flexão de braços', '3', '10', 'Peso corporal', '60s'), ex('Prancha frontal', '3', '30s', 'Peso corporal', '30s')] }],
    },
  });
});

console.log('Conta de demonstração criada (dados fictícios).');
console.log(`  Acesse: ${config.appUrl}/entrar`);
console.log(`  E-mail: ${DEMO_EMAIL}`);
console.log('  Senha:  veja DEMO_PASSWORD em scripts/seed-demo.js');
