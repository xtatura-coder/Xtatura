(() => {
  'use strict';

  const root = document.documentElement;
  const page = document.body;
  const storageKeys = { theme: 'xtatura-site-theme', notifications: 'xtatura-site-notifications' };
  const readPreference = (key, fallback) => {
    try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; }
  };
  const savePreference = (key, value) => {
    try { localStorage.setItem(key, value); return true; } catch { return false; }
  };
  const canonical = document.querySelector('link[rel="canonical"]');
  const officialUrl = () => canonical?.href || new URL('/', location.origin).href;
  const siteTitle = document.querySelector('meta[property="og:site_name"]')?.content || document.title || 'Xtatura';
  const siteAccent = getComputedStyle(page).getPropertyValue('--site-accent').trim() || '#8b5a3c';

  let theme = readPreference(storageKeys.theme, root.dataset.theme || 'dark');
  theme = theme === 'light' ? 'light' : 'dark';
  root.dataset.theme = theme;
  let notificationPreference = readPreference(storageKeys.notifications, 'off') === 'on';

  const header = document.querySelector('header');
  if (header) {
    const isHome = page.dataset.homeMenu === 'true';
    const homeNavigation = isHome ? `
          <nav class="home-menu-links" aria-label="Secções e páginas">
            <a href="/#sobre">Sobre mim</a>
            <a href="/#perspectiva">Perspectiva</a>
            <a href="/projectos">Projectos</a>
            <a href="/#presenca">Onde partilho ideias</a>
            <details class="home-menu-group">
              <summary>Associados</summary>
              <div class="home-menu-submenu">
                <a class="home-menu-subitem" href="/associados">Associados</a>
                <a class="home-menu-subitem" href="/associados/solexpress" aria-label="Programa de associados Sol Express">Associados Sol Express</a>
              </div>
            </details>
          </nav>
          <div class="site-tool-divider"></div>` : '';
    const menuIcon = isHome
      ? '<span class="home-menu-mark" aria-hidden="true"><i></i><i></i></span>'
      : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg><span>Menu</span>';
    header.insertAdjacentHTML('beforeend', `
      <details class="site-tools">
        <summary aria-label="${isHome ? 'Abrir menu principal' : 'Abrir ferramentas do site'}" title="${isHome ? 'Menu principal' : 'Menu do site'}">
          ${menuIcon}
        </summary>
        <div class="site-tools-panel" aria-label="Preferências e ferramentas">
          ${homeNavigation}
          <div class="site-tool-row">
            <svg class="site-tool-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.2 15.4A8.6 8.6 0 0 1 8.6 3.8 8.7 8.7 0 1 0 20.2 15.4Z"/></svg>
            <span class="site-tool-row-label">Mudar modo</span>
            <button class="site-switch" type="button" role="switch" aria-label="Mudar modo claro ou escuro" data-theme-switch></button>
          </div>
          <div class="site-tool-row">
            <svg class="site-tool-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>
            <span class="site-tool-row-label">Notificações do site</span>
            <button class="site-switch" type="button" role="switch" aria-label="Guardar preferência de notificações do site" data-notifications-switch></button>
          </div>
          <p class="site-menu-note">Preferências guardadas neste dispositivo.</p>
          <p class="site-menu-feedback" data-settings-feedback role="status" aria-live="polite"></p>
          <div class="site-tool-divider"></div>
          <button class="site-menu-action" type="button" data-open-share>Partilhar site</button>
          <button class="site-menu-action" type="button" data-open-qr>Gerar QR Code</button>
        </div>
      </details>`);
  }

  document.body.insertAdjacentHTML('beforeend', `
    <dialog class="site-dialog" data-share-dialog aria-labelledby="share-title">
      <div class="site-dialog-head"><h2 id="share-title">Partilhar site</h2><button class="site-dialog-close" type="button" aria-label="Fechar" data-close-dialog>×</button></div>
      <div class="site-share-options">
        <a class="site-share-option" data-share-whatsapp href="#" target="_blank" rel="noopener noreferrer">WhatsApp</a>
        <a class="site-share-option" data-share-facebook href="#" target="_blank" rel="noopener noreferrer">Facebook</a>
        <button class="site-share-option" type="button" data-share-native>Outras aplicações</button>
        <button class="site-share-option" type="button" data-copy-link>Copiar link</button>
      </div>
      <p class="site-feedback" data-share-feedback role="status" aria-live="polite"></p>
    </dialog>
    <dialog class="site-dialog" data-qr-dialog aria-labelledby="qr-title">
      <div class="site-dialog-head"><h2 id="qr-title">QR Code do site</h2><button class="site-dialog-close" type="button" aria-label="Fechar" data-close-dialog>×</button></div>
      <div class="site-qr-wrap">
        <canvas class="site-qr-canvas" data-qr-canvas width="360" height="360" aria-label="QR Code para o endereço oficial desta página"></canvas>
        <p class="site-qr-caption" data-qr-url></p>
        <div class="site-qr-actions">
          <button class="site-share-option" type="button" data-download-qr>Descarregar PNG</button>
          <button class="site-share-option" type="button" data-share-qr>Partilhar</button>
        </div>
      </div>
      <p class="site-feedback" data-qr-feedback role="status" aria-live="polite"></p>
    </dialog>`);

  document.querySelectorAll('a[href]').forEach(link => {
    link.target = '_blank';
    link.relList.add('noopener', 'noreferrer');
  });

  const menu = document.querySelector('.site-tools');
  document.querySelectorAll('.home-menu-links a').forEach(link => link.addEventListener('click', () => { if (menu) menu.open = false; }));
  const themeSwitch = document.querySelector('[data-theme-switch]');
  const notificationsSwitch = document.querySelector('[data-notifications-switch]');
  const settingsFeedback = document.querySelector('[data-settings-feedback]');
  const shareDialog = document.querySelector('[data-share-dialog]');
  const qrDialog = document.querySelector('[data-qr-dialog]');
  const shareFeedback = document.querySelector('[data-share-feedback]');
  const qrFeedback = document.querySelector('[data-qr-feedback]');
  const qrCanvas = document.querySelector('[data-qr-canvas]');
  let lastDialogTrigger = null;

  function updateTheme(save = true) {
    root.dataset.theme = theme;
    if (themeSwitch) themeSwitch.setAttribute('aria-checked', String(theme === 'dark'));
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) themeMeta.content = theme === 'dark' ? '#050505' : '#f7f5f2';
    if (save && !savePreference(storageKeys.theme, theme)) {
      announce(settingsFeedback, 'O modo foi alterado, mas não pôde ser guardado neste dispositivo.', 'error');
    } else if (save) {
      announce(settingsFeedback, `Modo ${theme === 'dark' ? 'escuro' : 'claro'} guardado.`, 'success');
    }
  }
  function updateNotifications(save = true) {
    if (notificationsSwitch) notificationsSwitch.setAttribute('aria-checked', String(notificationPreference));
    if (save && !savePreference(storageKeys.notifications, notificationPreference ? 'on' : 'off')) {
      announce(settingsFeedback, 'A preferência mudou, mas não pôde ser guardada neste dispositivo.', 'error');
    } else if (save) {
      announce(settingsFeedback, 'Preferência de notificações guardada neste dispositivo.', 'success');
    }
  }
  function announce(node, message, state = '') {
    if (!node) return;
    node.textContent = message;
    if (state) node.dataset.state = state; else delete node.dataset.state;
  }
  function openDialog(dialog, trigger) {
    lastDialogTrigger = trigger || null;
    if (menu) menu.open = false;
    if (typeof dialog?.showModal === 'function') dialog.showModal();
    else dialog?.setAttribute('open', '');
  }
  function closeDialog(dialog) {
    if (typeof dialog?.close === 'function' && dialog.open) dialog.close();
    else dialog?.removeAttribute('open');
    lastDialogTrigger?.focus?.();
  }
  function setShareLinks() {
    const url = officialUrl();
    const text = `${siteTitle} — ${url}`;
    const whatsapp = document.querySelector('[data-share-whatsapp]');
    const facebook = document.querySelector('[data-share-facebook]');
    if (whatsapp) whatsapp.href = `https://wa.me/?text=${encodeURIComponent(text)}`;
    if (facebook) facebook.href = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`;
  }
  async function copyText(text) {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }
    const field = document.createElement('textarea');
    field.value = text;
    field.setAttribute('readonly', '');
    field.style.position = 'fixed';
    field.style.opacity = '0';
    document.body.appendChild(field);
    field.select();
    const copied = document.execCommand('copy');
    field.remove();
    if (!copied) throw new Error('A cópia não foi aceite pelo navegador.');
  }
  async function sharePage() {
    const url = officialUrl();
    if (!navigator.share) {
      announce(shareFeedback, 'A partilha nativa não está disponível neste navegador. Copie o link.', 'error');
      return;
    }
    try {
      await navigator.share({ title: siteTitle, text: siteTitle, url });
      announce(shareFeedback, 'Partilha concluída.', 'success');
    } catch (error) {
      if (error?.name === 'AbortError') announce(shareFeedback, 'Partilha cancelada.', '');
      else announce(shareFeedback, 'Não foi possível partilhar. Copie o link.', 'error');
    }
  }
  function drawQr() {
    if (!qrCanvas) throw new Error('Não foi possível abrir a área de QR Code.');
    if (typeof window.qrcode !== 'function') throw new Error('O gerador QR local não carregou. Recarregue a página e tente novamente.');
    const url = officialUrl();
    const qr = window.qrcode(0, 'M');
    qr.addData(url, 'Byte');
    qr.make();
    const count = qr.getModuleCount();
    const quiet = 4;
    const moduleSize = 8;
    const fullSize = (count + quiet * 2) * moduleSize;
    qrCanvas.width = fullSize;
    qrCanvas.height = fullSize;
    const context = qrCanvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('O navegador não disponibilizou canvas para gerar o QR Code.');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, fullSize, fullSize);
    context.fillStyle = '#000000';
    for (let row = 0; row < count; row += 1) {
      for (let col = 0; col < count; col += 1) {
        if (qr.isDark(row, col)) context.fillRect((col + quiet) * moduleSize, (row + quiet) * moduleSize, moduleSize, moduleSize);
      }
    }
    const caption = document.querySelector('[data-qr-url]');
    if (caption) caption.textContent = url;
    qrCanvas.setAttribute('aria-label', `QR Code para ${url}`);
  }
  function canvasBlob(canvas) {
    return new Promise((resolve, reject) => {
      if (!canvas?.toBlob) { reject(new Error('Este navegador não permite exportar PNG.')); return; }
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Não foi possível criar o PNG.')), 'image/png');
    });
  }

  themeSwitch?.addEventListener('click', () => { theme = theme === 'dark' ? 'light' : 'dark'; updateTheme(); });
  notificationsSwitch?.addEventListener('click', () => { notificationPreference = !notificationPreference; updateNotifications(); });
  document.querySelector('[data-open-share]')?.addEventListener('click', event => {
    setShareLinks(); announce(shareFeedback, ''); openDialog(shareDialog, event.currentTarget);
  });
  document.querySelector('[data-open-qr]')?.addEventListener('click', event => {
    try { drawQr(); announce(qrFeedback, 'QR Code gerado neste dispositivo.', 'success'); openDialog(qrDialog, event.currentTarget); }
    catch (error) { announce(settingsFeedback, error.message || 'Falha ao gerar o QR Code.', 'error'); }
  });
  document.querySelectorAll('[data-close-dialog]').forEach(button => button.addEventListener('click', () => closeDialog(button.closest('dialog'))));
  [shareDialog, qrDialog].forEach(dialog => dialog?.addEventListener('click', event => { if (event.target === dialog) closeDialog(dialog); }));
  document.querySelector('[data-share-native]')?.addEventListener('click', sharePage);
  document.querySelector('[data-copy-link]')?.addEventListener('click', async () => {
    try { await copyText(officialUrl()); announce(shareFeedback, 'Link copiado.', 'success'); }
    catch (error) { announce(shareFeedback, error.message || 'Não foi possível copiar o link.', 'error'); }
  });
  document.querySelector('[data-download-qr]')?.addEventListener('click', async () => {
    try {
      const blob = await canvasBlob(qrCanvas);
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = 'xtatura-qr.png';
      link.click();
      URL.revokeObjectURL(objectUrl);
      announce(qrFeedback, 'QR Code descarregado em PNG.', 'success');
    } catch (error) { announce(qrFeedback, error.message || 'Não foi possível descarregar o PNG.', 'error'); }
  });
  document.querySelector('[data-share-qr]')?.addEventListener('click', async () => {
    try {
      const blob = await canvasBlob(qrCanvas);
      if (navigator.share && typeof File === 'function') {
        const file = new File([blob], 'xtatura-qr.png', { type: 'image/png' });
        if (!navigator.canShare || navigator.canShare({ files: [file] })) {
          await navigator.share({ title: 'QR Code Xtatura', text: officialUrl(), files: [file] });
          announce(qrFeedback, 'QR Code partilhado.', 'success');
          return;
        }
      }
      if (navigator.share) {
        await navigator.share({ title: siteTitle, text: 'Aceda ao site Xtatura:', url: officialUrl() });
        announce(qrFeedback, 'Link oficial partilhado. Este navegador não permitiu anexar a imagem PNG.', 'success');
      } else {
        await copyText(officialUrl());
        announce(qrFeedback, 'Este navegador não partilha ficheiros; o link oficial foi copiado.', 'success');
      }
    } catch (error) {
      if (error?.name === 'AbortError') announce(qrFeedback, 'Partilha cancelada.', '');
      else announce(qrFeedback, error.message || 'Não foi possível partilhar o QR Code.', 'error');
    }
  });
  document.querySelectorAll('.button,.whatsapp,.site-menu-action,.site-share-option').forEach(button => {
    button.addEventListener('click', () => {
      button.classList.remove('site-bounce');
      requestAnimationFrame(() => button.classList.add('site-bounce'));
      window.setTimeout(() => button.classList.remove('site-bounce'), 520);
    });
  });

  updateTheme(false);
  updateNotifications(false);
  const portrait = document.querySelector('.portrait-parallax');
  if (portrait && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    let parallaxQueued = false;
    const updatePortraitParallax = () => {
      if (parallaxQueued) return;
      parallaxQueued = true;
      requestAnimationFrame(() => {
        const rect = portrait.getBoundingClientRect();
        const centerOffset = rect.top + rect.height / 2 - window.innerHeight / 2;
        const shift = Math.max(-14, Math.min(14, -centerOffset * 0.028));
        portrait.style.setProperty('--portrait-parallax', `${shift.toFixed(2)}px`);
        parallaxQueued = false;
      });
    };
    window.addEventListener('scroll', updatePortraitParallax, { passive: true });
    window.addEventListener('resize', updatePortraitParallax);
    updatePortraitParallax();
  }

  const revealTargets = [...document.querySelectorAll('h1,h2,.project,.metric,.program,.benefit,.button,.whatsapp')]
    .filter(element => !(page.dataset.homeMenu === 'true' && element.matches('.home-hero h1')));
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches && 'IntersectionObserver' in window) {
    revealTargets.forEach(element => {
      element.classList.add('site-reveal');
      if (element.matches('.project,.metric,.program,.benefit')) element.classList.add('site-pop');
    });
    document.querySelectorAll('.projects,.metrics,.benefits').forEach(group => {
      group.querySelectorAll('.project,.metric,.benefit').forEach((element, index) => element.style.setProperty('--reveal-delay', `${index * 0.3}s`));
    });
    document.querySelectorAll('.button,.whatsapp').forEach((element, index) => element.style.setProperty('--reveal-delay', `${index * 0.2}s`));
    const observer = new IntersectionObserver(entries => entries.forEach(entry => {
      if (entry.isIntersecting) { entry.target.classList.add('site-revealed'); observer.unobserve(entry.target); }
    }), { threshold: 0.12 });
    revealTargets.forEach(element => observer.observe(element));
  }
  setShareLinks();
})();
