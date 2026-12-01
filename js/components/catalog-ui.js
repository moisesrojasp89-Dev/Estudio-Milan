/**
 * js/components/catalog-ui.js — Módulos Interactivos Modern Web 2026
 * Implementa:
 * - animate-to-from-top-layer (canTransitionDisplay + closeTopLayer con data-closing)
 * - same-document-transitions (document.startViewTransition con gestión de foco)
 * - Conmutador Editorial Light / Velvet Noir Dark Mode
 * - Navegación de estanterías horizontales (scroll-snap)
 */
export function canTransitionDisplay() {
  if (
    typeof window === 'undefined' ||
    typeof document === 'undefined' ||
    !document.body ||
    !window.CSS ||
    !window.CSS.supports ||
    !window.CSS.supports('transition-behavior', 'allow-discrete')
  ) {
    return false;
  }
  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  getComputedStyle(probe).display;
  probe.style.display = 'none';
  const ok = getComputedStyle(probe).display === 'block';
  probe.remove();
  return ok;
}

let topLayerExitSupported;
export function supportsTopLayerExit() {
  return (topLayerExitSupported ??= Boolean(
    typeof window !== 'undefined' &&
    window.CSS &&
    window.CSS.supports &&
    window.CSS.supports('overlay', 'auto') &&
    canTransitionDisplay()
  ));
}

export function closeTopLayer(el) {
  if (!el || !el.open) return;
  if (supportsTopLayerExit()) {
    el.close();
    return;
  }
  if ('closing' in el.dataset) return;
  el.dataset.closing = '';
  const cleanup = () => {
    delete el.dataset.closing;
  };
  el.addEventListener('close', cleanup, { once: true });

  const anims = [
    ...el.getAnimations(),
    ...el.getAnimations({ pseudoElement: '::backdrop' }),
  ];
  if (!anims.length) {
    cleanup();
    el.close();
    return;
  }
  Promise.race([
    Promise.allSettled(anims.map((a) => a.finished)),
    new Promise((resolve) => setTimeout(resolve, 220)),
  ]).then(() => {
    if (!('closing' in el.dataset)) return;
    cleanup();
    if (el.open) el.close();
  });
}

export function bindDialogTopLayer(dialog, closeControls, options) {
  if (!dialog || dialog.dataset.dialogBound === 'true') return;
  dialog.dataset.dialogBound = 'true';

  const scrollAllowSelector =
    (options && options.scrollAllowSelector) || '.pd-scroll, .pde-scroll, .bag-list';
  const lockNonScrollChildren = Boolean(options && options.lockNonScrollChildren);

  const outsideDialog = (point) => {
    if (!point) return true;
    const rect = dialog.getBoundingClientRect();
    return (
      point.clientX < rect.left ||
      point.clientX > rect.right ||
      point.clientY < rect.top ||
      point.clientY > rect.bottom
    );
  };

  dialog.addEventListener('cancel', (event) => {
    if (supportsTopLayerExit()) return;
    event.preventDefault();
    closeTopLayer(dialog);
  });

  // Fallback táctil ligero para iOS Safari < 26: frena arrastre sobre ::backdrop sin bloquear scrollers internos.
  dialog.addEventListener(
    'touchmove',
    (event) => {
      if (
        typeof Element !== 'undefined' &&
        event.target instanceof Element &&
        event.target.closest(scrollAllowSelector)
      ) {
        return;
      }
      if (lockNonScrollChildren) {
        event.preventDefault();
        return;
      }
      const touch = event.touches && event.touches[0];
      if (touch && !outsideDialog(touch) && dialog.scrollHeight > dialog.clientHeight) {
        return;
      }
      if (event.target === dialog || !touch || outsideDialog(touch)) {
        event.preventDefault();
      }
    },
    { passive: false }
  );

  const controls =
    typeof closeControls === 'string'
      ? Array.from(dialog.querySelectorAll(closeControls))
      : Array.isArray(closeControls)
        ? closeControls.filter(Boolean)
        : closeControls
          ? [closeControls]
          : [];

  controls.forEach((btn) => {
    btn.addEventListener('click', (event) => {
      event.preventDefault();
      closeTopLayer(dialog);
    });
  });

  if (typeof HTMLDialogElement !== 'undefined' && !('closedBy' in HTMLDialogElement.prototype)) {
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', (event) => {
      pressedOutside = outsideDialog(event);
    });
    dialog.addEventListener('pointerup', (event) => {
      if (pressedOutside && outsideDialog(event)) closeTopLayer(dialog);
      pressedOutside = false;
    });
  }
}

export function runWithViewTransition(updateDomFn, focusTargetId) {
  const reduced = Boolean(
    typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
  const applyFocus = () => {
    if (!focusTargetId || typeof document === 'undefined') return;
    const target = document.getElementById(focusTargetId);
    if (target) {
      target.focus({ preventScroll: true });
    }
  };
  if (reduced || typeof document === 'undefined' || typeof document.startViewTransition !== 'function') {
    updateDomFn();
    applyFocus();
    return;
  }
  try {
    const transition = document.startViewTransition(() => {
      updateDomFn();
    });
    if (transition && transition.ready) transition.ready.catch(() => {});
    if (transition && transition.updateCallbackDone) transition.updateCallbackDone.catch(() => {});
    if (transition && transition.finished) {
      transition.finished.then(applyFocus).catch(() => {});
    } else {
      applyFocus();
    }
  } catch {
    updateDomFn();
    applyFocus();
  }
}

export function initThemeToggle() {
  const buttons = Array.from(document.querySelectorAll('#theme-toggle-btn, [data-theme-toggle]'));
  const root = document.documentElement;
  const syncThemeBtns = (isDark) => {
    const label = isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro';
    buttons.forEach((btn) => {
      btn.setAttribute('aria-label', label);
      btn.setAttribute('title', label);
      btn.setAttribute('aria-pressed', String(isDark));
      if (btn.hasAttribute('data-theme-toggle')) {
        btn.textContent = isDark ? 'Modo claro' : 'Modo noche';
      }
    });
  };
  try {
    const saved = sessionStorage.getItem('karamel_theme');
    if (saved === 'dark') {
      root.setAttribute('data-theme', 'dark');
      syncThemeBtns(true);
    } else {
      syncThemeBtns(false);
    }
  } catch {
    syncThemeBtns(root.getAttribute('data-theme') === 'dark');
  }

  buttons.forEach((btn) => {
    if (btn.dataset.themeBound === 'true') return;
    btn.dataset.themeBound = 'true';
    btn.addEventListener('click', () => {
      const isDark = root.getAttribute('data-theme') === 'dark';
      const nextDark = !isDark;
      if (nextDark) {
        root.setAttribute('data-theme', 'dark');
      } else {
        root.removeAttribute('data-theme');
      }
      syncThemeBtns(nextDark);
      try {
        sessionStorage.setItem('karamel_theme', nextDark ? 'dark' : 'light');
      } catch {
        // Ignorar si Web Storage está bloqueado
      }
    });
  });
}

export function bindShelfCarouselControls(container) {
  if (!container) return;
  container.addEventListener('click', (e) => {
    const navBtn = e.target.closest('[data-shelf-scroll]');
    if (!navBtn) return;
    const shelf = navBtn.closest('.category-shelf');
    const track = shelf ? shelf.querySelector('.shelf-carousel') : null;
    if (!track) return;
    const dir = navBtn.getAttribute('data-shelf-scroll') === 'prev' ? -1 : 1;
    track.scrollBy({ left: dir * 240, behavior: 'smooth' });
  });
}
