(function (global) {
  const DW = (global.DW = global.DW || {});
  DW.Pages = DW.Pages || {};

  function formatLoginError(err) {
    const raw = String((err && err.message) || err || '').trim();
    const lower = raw.toLowerCase();
    if (!raw) return 'Unable to sign in right now. Please try again.';
    if (lower.includes('invalid login credentials') || lower.includes('invalid_credentials')) {
      return 'Invalid email address or password.';
    }
    if (lower.includes('email not confirmed')) {
      return 'Please confirm your email address before signing in.';
    }
    if (lower.includes('rate limit') || lower.includes('too many requests') || lower.includes('429')) {
      return 'Too many sign-in attempts. Please wait a moment and try again.';
    }
    if (lower.includes('not authorised') || lower.includes('not authorized')) {
      return 'This account is not authorised to access administration.';
    }
    if (lower.includes('network') || lower.includes('failed to fetch')) {
      return 'Unable to reach the authentication service. Check your connection and try again.';
    }
    if (
      lower.includes('three hours of inactivity') ||
      lower.includes('session has expired') ||
      lower.includes('fingerprint') ||
      lower.includes('reactivate')
    ) {
      return raw;
    }
    return 'Unable to sign in with those credentials. Please check your details and try again.';
  }

  DW.Pages.LoginView = {
    render: function (container, ctx) {
      let email = '';
      let password = '';
      let showPassword = false;
      let submitting = false;
      let localError = '';
      let failedAttempts = 0;
      let lockUntil = 0;
      let lockTimer = null;

      function clearLockTimer() {
        if (lockTimer) {
          window.clearInterval(lockTimer);
          lockTimer = null;
        }
      }

      function getRemainingCooldownSeconds() {
        return Math.max(0, Math.ceil((lockUntil - Date.now()) / 1000));
      }

      function startCooldownWatch() {
        clearLockTimer();
        if (getRemainingCooldownSeconds() <= 0) return;
        lockTimer = window.setInterval(function () {
          const remaining = getRemainingCooldownSeconds();
          const btn = document.getElementById('dw-login-submit');
          const errBox = document.getElementById('dw-login-error');
          if (remaining <= 0) {
            clearLockTimer();
            localError = '';
            if (btn) {
              btn.disabled = false;
              btn.textContent = 'Sign in';
            }
            if (errBox) {
              errBox.className = 'hidden';
              errBox.textContent = '';
            }
            return;
          }
          if (btn) {
            btn.disabled = true;
            btn.textContent = `Wait ${remaining}s…`;
          }
          if (errBox) {
            errBox.className =
              'rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#991B1B] dark:border-[#EF4444]/30 dark:bg-[#EF4444]/12 dark:text-[#FCA5A5]';
            errBox.setAttribute('role', 'alert');
            errBox.textContent = `Too many failed sign-in attempts. Please wait ${remaining} seconds before trying again.`;
          }
        }, 1000);
      }

      function draw() {
        const cooldown = getRemainingCooldownSeconds();
        const displayError =
          cooldown > 0
            ? `Too many failed sign-in attempts. Please wait ${cooldown} seconds before trying again.`
            : localError || ctx.externalError || '';
        const submitDisabled = submitting || cooldown > 0;
        const submitLabel = submitting
          ? 'Signing in…'
          : cooldown > 0
            ? `Wait ${cooldown}s…`
            : 'Sign in';

        container.innerHTML = `
          <div class="relative flex min-h-screen flex-col items-center justify-center bg-[#F3ECE7] px-3.5 py-8 transition-colors dark:bg-[#0B0C0F] dark:bg-[radial-gradient(ellipse_at_top,_rgba(234,106,44,0.11),_transparent_58%)] sm:px-4 sm:py-10">
            <button
              type="button"
              id="dw-login-theme-toggle"
              aria-label="${ctx.theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}"
              class="absolute right-3.5 top-3.5 flex h-9 w-9 items-center justify-center rounded-xl border border-[#E7DCD4] bg-white text-[#542407] transition-colors hover:bg-[#FAF5F1] dark:border-[#262932] dark:bg-[#16181D] dark:text-[#FB923C] dark:hover:bg-[#22252D] sm:right-5 sm:top-5 sm:h-10 sm:w-10"
            >
              ${DW.icon(ctx.theme === 'dark' ? 'sun' : 'moon', 'h-4 w-4 sm:h-[18px] sm:w-[18px]')}
            </button>

            <div class="w-full max-w-md rounded-2xl border border-[#E7DCD4] bg-white p-5 shadow-sm dark:border-[#262932] dark:bg-[#16181D] dark:shadow-2xl dark:shadow-black/50 sm:rounded-3xl sm:p-10">
              <div class="flex items-center justify-between">
                <img src="assets/logo2.png" alt="Daily Word" class="block h-8 w-auto object-contain dark:hidden sm:h-10" />
                <img src="assets/logo1.png" alt="Daily Word" class="hidden h-8 w-auto object-contain dark:block sm:h-10" />
                <span class="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FAF3EE] text-[#8B3A0E] dark:bg-[#EA6A2C]/15 dark:text-[#FB923C] sm:h-9 sm:w-9">
                  ${DW.icon('lock', 'h-4 w-4')}
                </span>
              </div>

              <p class="mt-5 text-[11px] font-semibold tracking-wider text-[#8B3A0E] uppercase dark:text-[#FB923C] sm:mt-6 sm:text-xs">
                Secure Administration
              </p>
              <h1 class="mt-1 font-display text-xl font-bold text-[#23150E] dark:text-[#F4F5F7] sm:text-2xl">
                Welcome back
              </h1>
              <p class="mt-1 text-xs text-[#756358] dark:text-[#9CA3AF] sm:mt-1.5 sm:text-sm">
                Sign in with an authorised administrator account.
              </p>

              <form id="dw-login-form" method="post" action="#" autocomplete="on" class="mt-6 space-y-4">
                <div class="relative block space-y-1.5">
                  <label for="dw-login-email" class="block text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">Email address</label>
                  <input
                    type="email"
                    name="username"
                    id="dw-login-email"
                    required
                    maxlength="254"
                    inputmode="email"
                    autocapitalize="none"
                    autocorrect="off"
                    spellcheck="false"
                    enterkeyhint="next"
                    autocomplete="username"
                    placeholder="admin@dailyword.org"
                    class="h-11 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3.5 text-sm text-[#23150E] placeholder-[#9A897E] focus:border-[#8B3A0E] focus:bg-white focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:placeholder-[#6B7280] dark:focus:border-[#FB923C]"
                  />
                  <div
                    id="dw-login-autofill-menu"
                    hidden
                    role="listbox"
                    aria-label="Saved administrator accounts"
                    class="mt-1.5 overflow-hidden rounded-xl border border-[#E7DCD4] bg-white shadow-lg dark:border-[#2F333E] dark:bg-[#16181D]"
                  ></div>
                </div>

                <label class="block space-y-1.5">
                  <span class="text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">Password</span>
                  <div class="relative">
                    <input
                      type="${showPassword ? 'text' : 'password'}"
                      name="password"
                      id="dw-login-password"
                      required
                      maxlength="1024"
                      enterkeyhint="done"
                      autocomplete="current-password"
                      placeholder="Enter password"
                      class="h-11 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] pl-3.5 pr-11 text-sm text-[#23150E] placeholder-[#9A897E] focus:border-[#8B3A0E] focus:bg-white focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:placeholder-[#6B7280] dark:focus:border-[#FB923C]"
                    />
                    <button
                      type="button"
                      id="dw-login-toggle-password"
                      aria-label="${showPassword ? 'Hide password' : 'Show password'}"
                      aria-pressed="${showPassword ? 'true' : 'false'}"
                      class="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#756358] transition-colors hover:bg-[#EFE5DD] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:bg-[#22252D] dark:hover:text-[#F4F5F7]"
                    >
                      ${DW.icon(showPassword ? 'eye-off' : 'eye', 'h-4 w-4')}
                    </button>
                  </div>
                </label>

                ${
                  displayError
                    ? `<div id="dw-login-error" role="alert" class="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#991B1B] dark:border-[#EF4444]/30 dark:bg-[#EF4444]/12 dark:text-[#FCA5A5]">
                         ${DW.escapeHtml(displayError)}
                       </div>`
                    : `<div id="dw-login-error" class="hidden"></div>`
                }

                <button
                  type="submit"
                  id="dw-login-submit"
                  ${submitDisabled ? 'disabled' : ''}
                  class="mt-2 inline-flex h-11 w-full items-center justify-center rounded-xl bg-[#8B3A0E] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#702D09] disabled:opacity-60 dark:bg-[#EA6A2C] dark:hover:bg-[#F27B40]"
                >${DW.escapeHtml(submitLabel)}</button>
                ${
                  DW.Android &&
                  DW.Android.biometric &&
                  DW.Android.biometric.hasSavedLogin() &&
                  typeof ctx.onBiometricSignIn === 'function'
                    ? `<button
                        type="button"
                        id="dw-login-biometric"
                        ${submitDisabled ? 'disabled' : ''}
                        class="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-5 text-sm font-semibold text-[#542407] transition-colors hover:bg-[#F3ECE7] disabled:opacity-60 dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#FB923C] dark:hover:bg-[#1F2229]"
                      >
                        ${DW.icon('fingerprint', 'h-4 w-4')}
                        <span>Sign in with Fingerprint</span>
                      </button>`
                    : ''
                }
              </form>

              <p class="mt-5 text-center text-xs text-[#756358] dark:text-[#9CA3AF]">
                Administrator accounts are created privately. Public registration is disabled.
              </p>
            </div>
          </div>
        `;
        DW.renderIcons();

        const themeBtn = document.getElementById('dw-login-theme-toggle');
        const emailInput = document.getElementById('dw-login-email');
        const autofillMenu = document.getElementById('dw-login-autofill-menu');
        const passInput = document.getElementById('dw-login-password');
        const passToggleBtn = document.getElementById('dw-login-toggle-password');
        const form = document.getElementById('dw-login-form');

        function getAndroidAutofillAccounts() {
          if (
            DW.Android &&
            DW.Android.autofill &&
            typeof DW.Android.autofill.isSupported === 'function' &&
            DW.Android.autofill.isSupported()
          ) {
            return DW.Android.autofill.getSavedAccounts();
          }
          return [];
        }

        function hideAutofillMenu() {
          if (autofillMenu) {
            autofillMenu.hidden = true;
            autofillMenu.innerHTML = '';
          }
        }

        function renderAutofillMenu() {
          if (!autofillMenu || !emailInput) return;
          const accounts = getAndroidAutofillAccounts();
          if (!accounts.length) {
            hideAutofillMenu();
            return;
          }
          autofillMenu.innerHTML = `
            <div class="border-b border-[#EFE5DD] bg-[#FAF6F3] px-3 py-1.5 text-[11px] font-semibold tracking-wide text-[#756358] uppercase dark:border-[#262932] dark:bg-[#101115] dark:text-[#9CA3AF]">
              Saved accounts — tap to autofill
            </div>
            <div class="divide-y divide-[#EFE5DD] dark:divide-[#262932]">
              ${accounts
                .map(function (acc, idx) {
                  const idSafe = DW.escapeHtml(acc.identifier);
                  const labelText = acc.label && acc.label !== acc.identifier ? acc.label : '';
                  return `
                    <div class="flex items-center justify-between gap-2 px-3 py-2.5 hover:bg-[#FAF6F3] dark:hover:bg-[#1F2229]">
                      <button
                        type="button"
                        data-autofill-pick="${idx}"
                        class="flex min-w-0 flex-1 flex-col text-left"
                      >
                        <span class="truncate text-sm font-semibold text-[#23150E] dark:text-[#F4F5F7]">${idSafe}</span>
                        ${
                          labelText
                            ? `<span class="truncate text-xs text-[#756358] dark:text-[#9CA3AF]">${DW.escapeHtml(labelText)}</span>`
                            : `<span class="text-xs text-[#756358] dark:text-[#9CA3AF]">Tap to fill email &amp; password</span>`
                        }
                      </button>
                      <button
                        type="button"
                        data-autofill-remove="${idx}"
                        aria-label="Remove saved account ${idSafe}"
                        class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs text-[#756358] hover:bg-[#EFE5DD] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:bg-[#2A2D36] dark:hover:text-[#F4F5F7]"
                      >&times;</button>
                    </div>
                  `;
                })
                .join('')}
            </div>
          `;
          autofillMenu.hidden = false;

          autofillMenu.querySelectorAll('[data-autofill-pick]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              const chosen = accounts[Number(btn.getAttribute('data-autofill-pick'))];
              if (!chosen) return;
              email = chosen.identifier;
              password = chosen.password;
              if (emailInput) {
                emailInput.value = chosen.identifier;
                emailInput.dispatchEvent(new Event('input', { bubbles: true }));
                emailInput.dispatchEvent(new Event('change', { bubbles: true }));
              }
              if (passInput) {
                passInput.value = chosen.password;
                passInput.dispatchEvent(new Event('input', { bubbles: true }));
                passInput.dispatchEvent(new Event('change', { bubbles: true }));
              }
              localError = '';
              hideAutofillMenu();
            });
          });

          autofillMenu.querySelectorAll('[data-autofill-remove]').forEach(function (btn) {
            btn.addEventListener('click', function (ev) {
              ev.stopPropagation();
              const target = accounts[Number(btn.getAttribute('data-autofill-remove'))];
              if (target && DW.Android && DW.Android.autofill) {
                DW.Android.autofill.removeAccount(target.identifier);
              }
              renderAutofillMenu();
            });
          });
        }

        let requestedAdminCreds = false;
        async function tryAdminCredentialAutofill() {
          if (getAndroidAutofillAccounts().length > 0) {
            renderAutofillMenu();
            return;
          }
          if (requestedAdminCreds) return;
          requestedAdminCreds = true;
          if (
            typeof navigator === 'undefined' ||
            !navigator.credentials ||
            typeof navigator.credentials.get !== 'function' ||
            typeof window.PasswordCredential !== 'function'
          ) {
            return;
          }
          try {
            const cred = await navigator.credentials.get({ password: true, mediation: 'optional' });
            if (cred && cred.id) {
              if (emailInput && !emailInput.value.trim()) {
                email = cred.id;
                emailInput.value = cred.id;
                emailInput.dispatchEvent(new Event('input', { bubbles: true }));
                emailInput.dispatchEvent(new Event('change', { bubbles: true }));
              }
              if (passInput && !passInput.value && typeof cred.password === 'string' && cred.password) {
                password = cred.password;
                passInput.value = cred.password;
                passInput.dispatchEvent(new Event('input', { bubbles: true }));
                passInput.dispatchEvent(new Event('change', { bubbles: true }));
              }
            }
          } catch (_) {}
        }

        if (emailInput) {
          emailInput.value = email;
          emailInput.addEventListener('focus', tryAdminCredentialAutofill);
          emailInput.addEventListener('click', function () {
            if (getAndroidAutofillAccounts().length > 0) {
              renderAutofillMenu();
            }
          });
          emailInput.addEventListener('input', function (e) {
            email = e.target.value;
          });
          emailInput.addEventListener('keydown', function (ev) {
            if (ev.key === 'Escape') {
              hideAutofillMenu();
              return;
            }
            if (ev.key === 'Enter' && emailInput.value.trim() && passInput && !passInput.value) {
              ev.preventDefault();
              hideAutofillMenu();
              passInput.focus();
            }
          });
        }
        if (container) {
          container.addEventListener('pointerdown', function (ev) {
            const t = ev.target;
            if (!t || !autofillMenu || autofillMenu.hidden) return;
            if (t === emailInput || autofillMenu.contains(t)) return;
            hideAutofillMenu();
          });
        }
        if (passInput) {
          passInput.value = password;
          passInput.addEventListener('input', function (e) {
            password = e.target.value;
          });
        }
        if (passToggleBtn) {
          passToggleBtn.addEventListener('click', function () {
            showPassword = !showPassword;
            draw();
          });
        }
        if (themeBtn) {
          themeBtn.addEventListener('click', function () {
            clearLockTimer();
            ctx.onToggleTheme();
          });
        }
        if (form) {
          form.addEventListener('submit', async function (e) {
            e.preventDefault();
            if (submitting || getRemainingCooldownSeconds() > 0) return;

            const currentEmailVal = emailInput ? emailInput.value : email;
            const currentPassVal = passInput ? passInput.value : password;
            const cleanEmail = String(currentEmailVal || '').trim().toLowerCase();
            email = cleanEmail;
            password = String(currentPassVal || '');

            if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
              localError = 'Please enter a valid administrator email address.';
              draw();
              return;
            }
            if (!password) {
              localError = 'Please enter your password.';
              draw();
              return;
            }

            localError = '';
            submitting = true;
            const submitBtn = document.getElementById('dw-login-submit');
            const errBox = document.getElementById('dw-login-error');
            if (submitBtn) {
              submitBtn.disabled = true;
              submitBtn.textContent = 'Signing in…';
            }
            if (errBox) {
              errBox.className = 'hidden';
              errBox.textContent = '';
            }
            try {
              await ctx.onSignIn(cleanEmail, password);
              if (
                typeof navigator !== 'undefined' &&
                navigator.credentials &&
                typeof navigator.credentials.store === 'function' &&
                typeof window.PasswordCredential === 'function'
              ) {
                try {
                  await navigator.credentials.store(new window.PasswordCredential({
                    id: cleanEmail,
                    password: password,
                    name: cleanEmail
                  }));
                } catch (_) {}
              }
              password = '';
              failedAttempts = 0;
              lockUntil = 0;
              clearLockTimer();
            } catch (err) {
              failedAttempts += 1;
              if (failedAttempts >= 5) {
                const seconds = Math.min(60, 15 * (failedAttempts - 4));
                lockUntil = Date.now() + seconds * 1000;
              }
              localError = formatLoginError(err);
              submitting = false;
              draw();
              if (lockUntil > Date.now()) {
                startCooldownWatch();
              }
            }
          });
        }

        const bioBtn = document.getElementById('dw-login-biometric');
        if (bioBtn) {
          bioBtn.addEventListener('click', function () {
            if (submitting || getRemainingCooldownSeconds() > 0) return;
            localError = '';
            if (DW.Android && DW.Android.biometric) {
              DW.Android.biometric.authenticate();
            }
          });
        }

        if (!window.__dwAdminBioBound) {
          window.__dwAdminBioBound = true;
          window.addEventListener('dw:android-biometric-success', async function (evt) {
            const detail = (evt && evt.detail) || {};
            if (!detail.refreshToken || detail.encrypt || typeof ctx.onBiometricSignIn !== 'function') return;
            submitting = true;
            localError = '';
            draw();
            try {
              await ctx.onBiometricSignIn(detail.refreshToken);
            } catch (err) {
              localError = formatLoginError(err);
              submitting = false;
              draw();
            }
          });
          window.addEventListener('dw:android-biometric-error', function (evt) {
            const detail = (evt && evt.detail) || {};
            if (detail.message) {
              localError = String(detail.message);
              submitting = false;
              draw();
            }
          });
        }

        if (cooldown > 0) {
          startCooldownWatch();
        }
      }

      draw();
    },
  };
})(window);
