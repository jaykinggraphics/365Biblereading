/* Daily Word Admin PWA registration and verified-admin install control. */
(function () {
  'use strict';

  const APP_ROOT_ID = 'app-root';
  let deferredInstallPrompt = null;
  let installButton = null;
  let observer = null;

  function isStandalone() {
    return window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true;
  }

  function isAdminWorkspaceVisible() {
    return Boolean(document.querySelector('#app-root #dw-sidebar-slot'));
  }

  function removeInstallButton() {
    if (installButton) {
      installButton.remove();
      installButton = null;
    }
  }

  function createInstallButton() {
    if (installButton || isStandalone() || !isAdminWorkspaceVisible()) return;

    installButton = document.createElement('button');
    installButton.type = 'button';
    installButton.id = 'dw-admin-install-app';
    installButton.textContent = 'Install Admin App';
    installButton.setAttribute('aria-label', 'Install Daily Word Admin application');
    installButton.style.cssText = [
      'position:fixed',
      'right:16px',
      'bottom:16px',
      'z-index:9998',
      'border:0',
      'border-radius:8px',
      'padding:12px 16px',
      'background:#78370f',
      'color:#fff',
      'font:600 13px/1.2 system-ui,sans-serif',
      'box-shadow:0 8px 24px rgba(35,21,14,.22)',
      'cursor:pointer'
    ].join(';');

    installButton.addEventListener('click', async function () {
      if (!isAdminWorkspaceVisible()) {
        removeInstallButton();
        return;
      }

      if (!deferredInstallPrompt) {
        window.alert(
          'To install Daily Word Admin, open your browser menu and choose "Install app" or "Add to Home screen".'
        );
        return;
      }

      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice.catch(() => null);
      deferredInstallPrompt = null;
      removeInstallButton();
    });

    document.body.appendChild(installButton);
  }

  function syncInstallControl() {
    if (!isAdminWorkspaceVisible() || isStandalone()) {
      removeInstallButton();
      return;
    }
    createInstallButton();
  }

  window.addEventListener('beforeinstallprompt', function (event) {
    event.preventDefault();
    deferredInstallPrompt = event;
    syncInstallControl();
  });

  window.addEventListener('appinstalled', function () {
    deferredInstallPrompt = null;
    removeInstallButton();
  });

  function start() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/admin/admin-sw.js', {
        scope: '/admin/'
      }).catch(function (error) {
        console.warn('Daily Word Admin PWA registration failed:', error);
      });
    }

    const root = document.getElementById(APP_ROOT_ID);
    if (root && 'MutationObserver' in window) {
      observer = new MutationObserver(syncInstallControl);
      observer.observe(root, { childList: true, subtree: true });
    }
    syncInstallControl();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
})();
