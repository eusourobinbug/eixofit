-- EixoFit — estrutura inicial do banco de dados (SQLite)

CREATE TABLE teachers (
  id                    INTEGER PRIMARY KEY,
  name                  TEXT    NOT NULL,
  email                 TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  password_hash         TEXT    NOT NULL,
  phone                 TEXT,
  professional_registry TEXT,
  photo_file            TEXT,
  logo_file             TEXT,
  is_demo               INTEGER NOT NULL DEFAULT 0,
  created_at            TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at            TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- Sessões: o navegador guarda apenas o token; o banco guarda o hash SHA-256.
CREATE TABLE sessions (
  token_hash  TEXT    PRIMARY KEY,
  teacher_id  INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  expires_at  TEXT    NOT NULL
);
CREATE INDEX idx_sessions_teacher ON sessions(teacher_id);

CREATE TABLE password_resets (
  token_hash  TEXT    PRIMARY KEY,
  teacher_id  INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  expires_at  TEXT    NOT NULL,
  used_at     TEXT,
  created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_password_resets_teacher ON password_resets(teacher_id);

CREATE TABLE students (
  id             INTEGER PRIMARY KEY,
  teacher_id     INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  full_name      TEXT    NOT NULL,
  search_name    TEXT    NOT NULL,
  photo_file     TEXT,
  phone          TEXT    NOT NULL,
  email          TEXT,
  goal           TEXT    NOT NULL,
  level          TEXT    NOT NULL CHECK (level IN ('iniciante', 'intermediario', 'avancado')),
  private_notes  TEXT,
  restrictions   TEXT,
  status         TEXT    NOT NULL DEFAULT 'ativo' CHECK (status IN ('ativo', 'inativo')),
  archived_at    TEXT,
  is_demo        INTEGER NOT NULL DEFAULT 0,
  created_at     TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at     TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_students_teacher ON students(teacher_id, archived_at);

-- Biblioteca de exercícios: cada professor tem a sua própria cópia editável.
CREATE TABLE exercises (
  id            INTEGER PRIMARY KEY,
  teacher_id    INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  name          TEXT    NOT NULL,
  search_name   TEXT    NOT NULL,
  muscle_group  TEXT    NOT NULL,
  equipment     TEXT,
  instructions  TEXT,
  video_url     TEXT,
  is_custom     INTEGER NOT NULL DEFAULT 0,
  archived_at   TEXT,
  created_at    TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_exercises_teacher ON exercises(teacher_id, archived_at, muscle_group);

-- Fichas de treino e modelos reutilizáveis (is_template = 1, sem aluno).
CREATE TABLE plans (
  id             INTEGER PRIMARY KEY,
  teacher_id     INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  student_id     INTEGER REFERENCES students(id) ON DELETE CASCADE,
  is_template    INTEGER NOT NULL DEFAULT 0,
  name           TEXT    NOT NULL,
  goal           TEXT,
  start_date     TEXT,
  review_date    TEXT,
  general_notes  TEXT,
  status         TEXT    NOT NULL DEFAULT 'ativa' CHECK (status IN ('ativa', 'arquivada')),
  archived_at    TEXT,
  created_at     TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at     TEXT    NOT NULL DEFAULT (datetime('now')),
  CHECK ((is_template = 1 AND student_id IS NULL) OR (is_template = 0 AND student_id IS NOT NULL))
);
CREATE INDEX idx_plans_teacher ON plans(teacher_id, is_template, status);
CREATE INDEX idx_plans_student ON plans(student_id);

-- Divisões da ficha (Treino A, B, C... ou nomes personalizados).
CREATE TABLE plan_days (
  id        INTEGER PRIMARY KEY,
  plan_id   INTEGER NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  position  INTEGER NOT NULL,
  name      TEXT    NOT NULL,
  notes     TEXT
);
CREATE INDEX idx_plan_days_plan ON plan_days(plan_id, position);

-- Exercícios da ficha: os valores são copiados da biblioteca, então editar
-- a biblioteca ou outra ficha nunca altera esta ficha.
CREATE TABLE plan_exercises (
  id                  INTEGER PRIMARY KEY,
  day_id              INTEGER NOT NULL REFERENCES plan_days(id) ON DELETE CASCADE,
  position            INTEGER NOT NULL,
  source_exercise_id  INTEGER REFERENCES exercises(id) ON DELETE SET NULL,
  name                TEXT    NOT NULL,
  sets                TEXT,
  reps                TEXT,
  load                TEXT,
  rest                TEXT,
  notes               TEXT,
  video_url           TEXT
);
CREATE INDEX idx_plan_exercises_day ON plan_exercises(day_id, position);

-- Links públicos de leitura da ficha (token aleatório, revogável).
CREATE TABLE share_links (
  id          INTEGER PRIMARY KEY,
  plan_id     INTEGER NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  token       TEXT    NOT NULL UNIQUE,
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  revoked_at  TEXT
);
CREATE INDEX idx_share_links_plan ON share_links(plan_id, revoked_at);
