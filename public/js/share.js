// EixoFit — compartilhamento da ficha (WhatsApp e PDF)
(function () {
  'use strict';

  // ---------- Mensagem do WhatsApp ----------
  const waText = document.getElementById('wa-text');
  const waOpen = document.getElementById('wa-open');
  if (waText && waOpen) {
    const phone = String(waOpen.dataset.phone || '').replace(/\D/g, '');
    const update = () => {
      // encodeURIComponent trata acentos, emojis, quebras de linha e o caractere &
      waOpen.href = `https://wa.me/${phone}?text=${encodeURIComponent(waText.value)}`;
    };
    waText.addEventListener('input', update);
    update();
    waOpen.addEventListener('click', () => {
      setTimeout(() => waOpen.closest('dialog')?.close(), 300);
    });
  }

  // ---------- Compartilhar o arquivo PDF ----------
  const box = document.getElementById('pdf-share');
  if (!box) return;
  const btn = document.getElementById('native-share-btn');
  const hint = document.getElementById('native-share-hint');
  const fallback = document.getElementById('share-fallback');
  const errorEl = document.getElementById('native-share-error');
  const url = box.dataset.pdfUrl;
  const name = box.dataset.pdfName || 'ficha-eixofit.pdf';

  /** Verifica se o navegador consegue compartilhar ARQUIVOS (não só links). */
  function supportsFileShare() {
    try {
      if (!navigator.share || !navigator.canShare || typeof File === 'undefined') return false;
      const probe = new File([new Blob(['%PDF-1.4'], { type: 'application/pdf' })], 'teste.pdf', { type: 'application/pdf' });
      return navigator.canShare({ files: [probe] });
    } catch {
      return false;
    }
  }

  if (!supportsFileShare()) {
    // Sem suporte: mantém visível "Baixar PDF" + orientação para anexar no WhatsApp
    return;
  }

  btn.hidden = false;
  hint.hidden = false;
  fallback.querySelector('p').hidden = true;

  // Baixa o PDF antecipadamente para que o toque no botão abra o menu na hora
  let filePromise = null;
  function loadFile() {
    if (!filePromise) {
      filePromise = fetch(url, { credentials: 'same-origin' })
        .then((r) => {
          if (!r.ok) throw new Error('Falha ao gerar o PDF');
          return r.blob();
        })
        .then((blob) => new File([blob], name, { type: 'application/pdf' }))
        .catch((err) => {
          filePromise = null;
          throw err;
        });
    }
    return filePromise;
  }
  loadFile().catch(() => {});

  btn.addEventListener('click', async () => {
    errorEl.hidden = true;
    btn.disabled = true;
    btn.classList.add('is-loading');
    try {
      const file = await loadFile();
      if (!navigator.canShare({ files: [file] })) throw new Error('unsupported');
      await navigator.share({ files: [file], title: box.dataset.title || 'Ficha de treino' });
    } catch (err) {
      if (err && err.name === 'AbortError') return; // usuário cancelou
      errorEl.textContent = 'Não foi possível compartilhar o arquivo neste aparelho. Baixe o PDF e anexe na conversa do aluno pelo WhatsApp.';
      errorEl.hidden = false;
      fallback.querySelector('p').hidden = false;
    } finally {
      btn.disabled = false;
      btn.classList.remove('is-loading');
    }
  });
})();
