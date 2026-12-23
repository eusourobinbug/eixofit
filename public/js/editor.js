// EixoFit — editor de fichas
(function () {
  'use strict';

  const root = document.getElementById('editor');
  if (!root) return;

  const planId = root.dataset.planId;
  const isTemplate = root.dataset.template === '1';
  const csrf = document.querySelector('meta[name="csrf-token"]').content;
  const state = JSON.parse(document.getElementById('plan-data').textContent);
  if (!state.days.length) state.days.push({ name: 'Treino A', notes: '', exercises: [] });

  let activeDay = 0;
  let dirty = false;
  let saving = false;

  const statusEl = document.getElementById('save-status');
  const errorsEl = document.getElementById('editor-errors');
  const tabsEl = document.getElementById('day-tabs');
  const panelEl = document.getElementById('day-panel');
  const tplExercise = document.getElementById('tpl-exercise');
  const barTitle = document.getElementById('bar-title');

  // ---------- Estado / salvamento ----------
  function setStatus(text, kind) {
    statusEl.textContent = text;
    statusEl.className = `save-status ${kind || ''}`;
  }
  function markDirty() {
    if (!dirty) {
      dirty = true;
      setStatus('Alterações não salvas', 'is-dirty');
    }
  }

  function showErrors(list) {
    if (!list || !list.length) {
      errorsEl.hidden = true;
      errorsEl.innerHTML = '';
      return;
    }
    errorsEl.innerHTML = '';
    const p = document.createElement('p');
    p.textContent = 'Não foi possível salvar. Corrija os itens abaixo:';
    const ul = document.createElement('ul');
    list.forEach((msg) => {
      const li = document.createElement('li');
      li.textContent = msg;
      ul.appendChild(li);
    });
    errorsEl.append(p, ul);
    errorsEl.hidden = false;
    errorsEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function clientValidate() {
    const errs = [];
    if (!state.name.trim()) errs.push('Informe o nome da ficha.');
    if (!isTemplate && state.start_date && state.review_date && state.review_date < state.start_date) {
      errs.push('A data de revisão deve ser igual ou posterior à data de início.');
    }
    state.days.forEach((d) => {
      d.exercises.forEach((e, i) => {
        if (!e.name.trim()) errs.push(`${d.name || 'Treino'}: o exercício ${i + 1} está sem nome.`);
      });
    });
    return errs;
  }

  async function save() {
    if (saving) return false;
    const errs = clientValidate();
    if (errs.length) {
      showErrors(errs);
      setStatus('Revise os campos', 'is-error');
      return false;
    }
    saving = true;
    setStatus('Salvando…', 'is-saving');
    document.querySelectorAll('#save-btn, [data-save]').forEach((b) => b.classList.add('is-loading'));
    try {
      const res = await fetch(`/api/fichas/${planId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf, Accept: 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(state),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showErrors(data.errors || [data.error || 'Erro ao salvar. Tente novamente.']);
        setStatus('Erro ao salvar', 'is-error');
        return false;
      }
      showErrors(null);
      dirty = false;
      setStatus('Salvo ✓', 'is-saved');
      window.EixoFit.toast('Ficha salva!');
      return true;
    } catch {
      showErrors(['Sem conexão com o servidor. Suas alterações continuam nesta tela — tente salvar novamente.']);
      setStatus('Erro de conexão', 'is-error');
      return false;
    } finally {
      saving = false;
      document.querySelectorAll('#save-btn, [data-save]').forEach((b) => b.classList.remove('is-loading'));
    }
  }

  document.getElementById('save-btn').addEventListener('click', save);
  document.querySelectorAll('[data-save]').forEach((b) => b.addEventListener('click', save));
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      save();
    }
  });
  window.addEventListener('beforeunload', (e) => {
    if (dirty) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
  // Ao sair por um link do editor com alterações pendentes, pergunta antes
  document.querySelectorAll('[data-leave]').forEach((a) => {
    a.addEventListener('click', async (e) => {
      if (!dirty) return;
      e.preventDefault();
      const ok = await window.EixoFit.confirm('Você tem alterações não salvas. Deseja salvar antes de sair?', 'Salvar e sair');
      if (ok && (await save())) window.location.href = a.href;
    });
  });

  // ---------- Campos gerais ----------
  document.querySelectorAll('[data-bind]').forEach((input) => {
    const key = input.dataset.bind;
    input.value = state[key] || '';
    input.addEventListener('input', () => {
      state[key] = input.value;
      if (key === 'name') barTitle.textContent = input.value || 'Sem nome';
      markDirty();
    });
  });

  // ---------- Divisões (Treino A, B, C…) ----------
  function nextDayName() {
    const used = new Set(state.days.map((d) => d.name.trim().toUpperCase()));
    for (let i = 0; i < 26; i++) {
      const name = `Treino ${String.fromCharCode(65 + i)}`;
      if (!used.has(name.toUpperCase())) return name;
    }
    return `Treino ${state.days.length + 1}`;
  }

  function renderTabs() {
    tabsEl.innerHTML = '';
    state.days.forEach((day, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `day-tab${i === activeDay ? ' active' : ''}`;
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(i === activeDay));
      b.innerHTML = '<span class="day-tab-name"></span><span class="day-tab-count"></span>';
      b.querySelector('.day-tab-name').textContent = day.name || `Treino ${i + 1}`;
      b.querySelector('.day-tab-count').textContent = day.exercises.length;
      b.addEventListener('click', () => {
        activeDay = i;
        render();
      });
      tabsEl.appendChild(b);
    });
    if (state.days.length < 12) {
      const add = document.createElement('button');
      add.type = 'button';
      add.className = 'day-tab day-tab-add';
      add.textContent = '+ Adicionar treino';
      add.addEventListener('click', () => {
        state.days.push({ name: nextDayName(), notes: '', exercises: [] });
        activeDay = state.days.length - 1;
        markDirty();
        render();
        panelEl.querySelector('.day-name-input')?.focus();
      });
      tabsEl.appendChild(add);
    }
  }

  function renderPanel() {
    const day = state.days[activeDay];
    panelEl.innerHTML = '';

    const head = document.createElement('div');
    head.className = 'day-head';
    head.innerHTML = `
      <div class="field day-name-field">
        <label for="day-name">Nome do treino</label>
        <input id="day-name" class="day-name-input" maxlength="60" placeholder="Ex.: Treino A — Superiores">
      </div>
      <div class="day-actions">
        <button type="button" class="icon-btn" data-day="left" aria-label="Mover treino para a esquerda">◀</button>
        <button type="button" class="icon-btn" data-day="right" aria-label="Mover treino para a direita">▶</button>
        <button type="button" class="icon-btn icon-btn-danger" data-day="remove" aria-label="Remover este treino">✕</button>
      </div>
      <div class="field day-notes-field">
        <label for="day-notes">Observações deste treino <span class="optional">(opcional)</span></label>
        <input id="day-notes" maxlength="1000" placeholder="Ex.: aquecer 10 min na esteira antes">
      </div>`;
    const nameInput = head.querySelector('#day-name');
    nameInput.value = day.name;
    nameInput.addEventListener('input', () => {
      day.name = nameInput.value;
      tabsEl.children[activeDay].querySelector('.day-tab-name').textContent = day.name || `Treino ${activeDay + 1}`;
      markDirty();
    });
    const notesInput = head.querySelector('#day-notes');
    notesInput.value = day.notes || '';
    notesInput.addEventListener('input', () => {
      day.notes = notesInput.value;
      markDirty();
    });
    head.querySelector('[data-day="left"]').disabled = activeDay === 0;
    head.querySelector('[data-day="right"]').disabled = activeDay === state.days.length - 1;
    head.querySelector('[data-day="remove"]').disabled = state.days.length === 1;
    head.querySelector('[data-day="left"]').addEventListener('click', () => moveDay(-1));
    head.querySelector('[data-day="right"]').addEventListener('click', () => moveDay(1));
    head.querySelector('[data-day="remove"]').addEventListener('click', async () => {
      const msg = day.exercises.length
        ? `Remover "${day.name}" e seus ${day.exercises.length} exercício(s)? A remoção só é gravada quando você salvar.`
        : `Remover "${day.name}"?`;
      if (!(await window.EixoFit.confirm(msg, 'Remover'))) return;
      state.days.splice(activeDay, 1);
      activeDay = Math.max(0, activeDay - 1);
      markDirty();
      render();
    });
    panelEl.appendChild(head);

    const list = document.createElement('ol');
    list.className = 'ex-list';
    day.exercises.forEach((ex, i) => list.appendChild(renderExercise(day, ex, i)));
    panelEl.appendChild(list);

    if (!day.exercises.length) {
      const empty = document.createElement('p');
      empty.className = 'empty';
      empty.textContent = 'Nenhum exercício neste treino ainda.';
      panelEl.appendChild(empty);
    }

    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'btn btn-secondary btn-block btn-lg add-ex-btn';
    add.textContent = '+ Adicionar exercício';
    add.addEventListener('click', openLibrary);
    panelEl.appendChild(add);
  }

  function moveDay(delta) {
    const to = activeDay + delta;
    if (to < 0 || to >= state.days.length) return;
    const [d] = state.days.splice(activeDay, 1);
    state.days.splice(to, 0, d);
    activeDay = to;
    markDirty();
    render();
  }

  function renderExercise(day, ex, index) {
    const node = tplExercise.content.firstElementChild.cloneNode(true);
    const uid = `ex-${activeDay}-${index}-${Math.random().toString(36).slice(2, 7)}`;
    node.querySelector('.ex-index').textContent = index + 1;
    node.querySelectorAll('[data-field]').forEach((input) => {
      const field = input.dataset.field;
      input.id = `${uid}-${field}`;
      input.value = ex[field] || '';
      input.addEventListener('input', () => {
        ex[field] = input.value;
        markDirty();
      });
    });
    node.querySelectorAll('[data-for]').forEach((label) => {
      label.htmlFor = `${uid}-${label.dataset.for}`;
    });
    if (ex.notes || ex.video_url) node.querySelector('.ex-more').open = true;
    node.querySelectorAll('[data-load]').forEach((chip) => {
      chip.addEventListener('click', () => {
        ex.load = chip.dataset.load;
        node.querySelector('[data-field="load"]').value = ex.load;
        markDirty();
      });
    });
    const up = node.querySelector('[data-act="up"]');
    const down = node.querySelector('[data-act="down"]');
    up.disabled = index === 0;
    down.disabled = index === day.exercises.length - 1;
    up.addEventListener('click', () => moveExercise(day, index, -1));
    down.addEventListener('click', () => moveExercise(day, index, 1));
    node.querySelector('[data-act="remove"]').addEventListener('click', async () => {
      const label = ex.name ? `"${ex.name}"` : 'este exercício';
      if (!(await window.EixoFit.confirm(`Remover ${label} do treino?`, 'Remover'))) return;
      day.exercises.splice(index, 1);
      markDirty();
      render();
    });
    return node;
  }

  function moveExercise(day, index, delta) {
    const to = index + delta;
    if (to < 0 || to >= day.exercises.length) return;
    const [e] = day.exercises.splice(index, 1);
    day.exercises.splice(to, 0, e);
    markDirty();
    render();
    // Mantém o foco no exercício movido (acessibilidade)
    const btn = panelEl.querySelectorAll('.ex-card')[to]?.querySelector(delta < 0 ? '[data-act="up"]' : '[data-act="down"]');
    if (btn && !btn.disabled) btn.focus();
  }

  function render() {
    renderTabs();
    renderPanel();
  }

  function addExercise(ex) {
    const day = state.days[activeDay];
    day.exercises.push({
      source_exercise_id: ex.id || null,
      name: ex.name || '',
      sets: '3',
      reps: '',
      load: '',
      rest: '',
      notes: '',
      video_url: ex.video_url || '',
    });
    markDirty();
    render();
    const cards = panelEl.querySelectorAll('.ex-card');
    const last = cards[cards.length - 1];
    if (last) {
      last.scrollIntoView({ behavior: 'smooth', block: 'center' });
      last.querySelector(ex.name ? '[data-field="reps"]' : '[data-field="name"]')?.focus({ preventScroll: true });
    }
  }

  // ---------- Biblioteca (diálogo) ----------
  const dialog = document.getElementById('library-dialog');
  const qInput = document.getElementById('lib-q');
  const groupSelect = document.getElementById('lib-group');
  const results = document.getElementById('lib-results');
  const newForm = document.getElementById('lib-new-form');
  const newError = document.getElementById('ln-error');
  let groupsLoaded = false;
  let searchTimer = null;

  function switchTab(tab) {
    dialog.querySelectorAll('[data-libtab]').forEach((b) => b.classList.toggle('active', b.dataset.libtab === tab));
    dialog.querySelectorAll('[data-libpane]').forEach((p) => {
      p.hidden = p.dataset.libpane !== tab;
    });
    if (tab === 'new') {
      newForm.name.value = qInput.value;
      newForm.name.focus();
    } else qInput.focus();
  }
  dialog.querySelectorAll('[data-libtab]').forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.libtab)));

  async function search() {
    results.innerHTML = '<li class="muted small lib-loading">Carregando…</li>';
    try {
      const params = new URLSearchParams({ q: qInput.value, grupo: groupSelect.value });
      const res = await fetch(`/api/exercicios?${params}`, { credentials: 'same-origin', headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error();
      const data = await res.json();
      if (!groupsLoaded) {
        data.groups.forEach((g) => {
          groupSelect.add(new Option(g, g));
          newForm.muscle_group.add(new Option(g, g));
        });
        groupsLoaded = true;
      }
      results.innerHTML = '';
      if (!data.exercises.length) {
        const li = document.createElement('li');
        li.className = 'muted small';
        li.textContent = 'Nenhum exercício encontrado. Use “Cadastrar novo”.';
        results.appendChild(li);
      }
      data.exercises.forEach((ex) => {
        const li = document.createElement('li');
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'lib-item';
        b.innerHTML = '<span class="lib-item-name"></span><span class="lib-item-meta"></span><span class="lib-item-add">Adicionar</span>';
        b.querySelector('.lib-item-name').textContent = ex.name;
        b.querySelector('.lib-item-meta').textContent = [ex.muscle_group, ex.equipment].filter(Boolean).join(' · ');
        b.addEventListener('click', () => {
          addExercise(ex);
          window.EixoFit.toast(`${ex.name} adicionado`);
          dialog.close();
        });
        li.appendChild(b);
        results.appendChild(li);
      });
    } catch {
      results.innerHTML = '<li class="field-error">Não foi possível carregar a biblioteca. Verifique sua conexão.</li>';
    }
  }

  function openLibrary() {
    dialog.showModal();
    switchTab('search'); // foca a pesquisa depois de abrir o diálogo
    search();
  }
  qInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(search, 200);
  });
  groupSelect.addEventListener('change', search);
  document.getElementById('lib-blank').addEventListener('click', () => {
    addExercise({ name: qInput.value.trim() });
    dialog.close();
  });

  newForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    newError.hidden = true;
    const payload = Object.fromEntries(new FormData(newForm).entries());
    if (!payload.name.trim() || !payload.muscle_group) {
      newError.textContent = 'Informe o nome e o grupo muscular.';
      newError.hidden = false;
      return;
    }
    const btn = newForm.querySelector('[type="submit"]');
    btn.classList.add('is-loading');
    btn.disabled = true;
    try {
      const res = await fetch('/api/exercicios', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf, Accept: 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        newError.textContent = data.errors ? Object.values(data.errors).join(' ') : data.error || 'Erro ao salvar.';
        newError.hidden = false;
        return;
      }
      addExercise(data.exercise);
      newForm.reset();
      window.EixoFit.toast('Exercício salvo na biblioteca e adicionado');
      dialog.close();
    } catch {
      newError.textContent = 'Sem conexão com o servidor.';
      newError.hidden = false;
    } finally {
      btn.classList.remove('is-loading');
      btn.disabled = false;
    }
  });

  render();
})();
