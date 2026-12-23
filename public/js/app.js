// EixoFit — comportamentos comuns da interface
(function () {
  'use strict';

  window.EixoFit = window.EixoFit || {};

  /** Diálogo de confirmação acessível (usa <dialog>, com fallback para confirm()). */
  function confirmAction(message, okLabel) {
    const dialog = document.getElementById('confirm-dialog');
    if (!dialog || typeof dialog.showModal !== 'function') return Promise.resolve(window.confirm(message));
    document.getElementById('confirm-message').textContent = message;
    document.getElementById('confirm-ok').textContent = okLabel || 'Confirmar';
    dialog.returnValue = '';
    dialog.showModal();
    return new Promise((resolve) => {
      dialog.addEventListener('close', () => resolve(dialog.returnValue === 'ok'), { once: true });
    });
  }
  window.EixoFit.confirm = confirmAction;

  function toast(message, type) {
    const el = document.createElement('div');
    el.className = `toast toast-${type || 'success'}`;
    el.setAttribute('role', type === 'error' ? 'alert' : 'status');
    el.textContent = message;
    document.body.appendChild(el);
    requestAnimationFrame(() => el.classList.add('show'));
    setTimeout(() => {
      el.classList.remove('show');
      setTimeout(() => el.remove(), 300);
    }, 3200);
  }
  window.EixoFit.toast = toast;

  document.addEventListener('submit', async (event) => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) return;
    if (form.dataset.confirm && form.dataset.confirmed !== '1') {
      event.preventDefault();
      const ok = await confirmAction(form.dataset.confirm);
      if (ok) {
        form.dataset.confirmed = '1';
        form.requestSubmit ? form.requestSubmit() : form.submit();
      }
      return;
    }
    // Estado de carregamento: evita envio duplo
    const button = event.submitter || form.querySelector('[type="submit"]');
    if (button && !button.disabled) {
      setTimeout(() => {
        button.disabled = true;
        button.classList.add('is-loading');
      }, 0);
    }
  });

  document.addEventListener('click', async (event) => {
    const target = event.target.closest('[data-dismiss], [data-copy], [data-open-dialog], [data-close]');
    if (!target) return;
    if (target.hasAttribute('data-dismiss')) target.parentElement.remove();
    if (target.hasAttribute('data-open-dialog')) {
      const dialog = document.querySelector(target.dataset.openDialog);
      if (dialog) dialog.showModal();
    }
    if (target.hasAttribute('data-close')) target.closest('dialog')?.close();
    if (target.hasAttribute('data-copy')) {
      const input = document.querySelector(target.dataset.copy);
      if (!input) return;
      try {
        await navigator.clipboard.writeText(input.value);
        toast('Link copiado!');
      } catch {
        input.select();
        document.execCommand('copy');
        toast('Link copiado!');
      }
    }
  });

  document.addEventListener('change', (event) => {
    if (event.target.matches('[data-autosubmit]')) event.target.form.submit();
  });

  // Fecha diálogos ao clicar fora
  document.addEventListener('click', (event) => {
    if (event.target instanceof HTMLDialogElement && event.target.id !== 'confirm-dialog') event.target.close();
  });

  // Restaura botões se a página voltar do cache (botão "voltar" do navegador)
  window.addEventListener('pageshow', () => {
    document.querySelectorAll('.is-loading').forEach((b) => {
      b.disabled = false;
      b.classList.remove('is-loading');
    });
  });
})();
