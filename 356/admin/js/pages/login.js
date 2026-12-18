(function (global) {
  const DW = (global.DW = global.DW || {});
  DW.Pages = DW.Pages || {};

  DW.Pages.LoginView = {
    render: function (container, ctx) {
      let email = '';
      let password = '';
      let submitting = false;
      let localError = '';

      function draw() {
        const displayError = localError || ctx.externalError || '';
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

              <form id="dw-login-form" class="mt-6 space-y-4">
                <label class="block space-y-1.5">
                  <span class="text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">Email address</span>
                  <input
                    type="email"
                    id="dw-login-email"
                    required
                    autocomplete="username"
                    value="${DW.escapeHtml(email)}"
                    placeholder="admin@dailyword.org"
                    class="h-11 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3.5 text-sm text-[#23150E] placeholder-[#9A897E] focus:border-[#8B3A0E] focus:bg-white focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:placeholder-[#6B7280] dark:focus:border-[#FB923C]"
                  />
                </label>

                <label class="block space-y-1.5">
                  <span class="text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">Password</span>
                  <input
                    type="password"
                    id="dw-login-password"
                    required
                    autocomplete="current-password"
                    value="${DW.escapeHtml(password)}"
                    placeholder="Enter password"
                    class="h-11 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3.5 text-sm text-[#23150E] placeholder-[#9A897E] focus:border-[#8B3A0E] focus:bg-white focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:placeholder-[#6B7280] dark:focus:border-[#FB923C]"
                  />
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
                  ${submitting ? 'disabled' : ''}
                  class="mt-2 inline-flex h-11 w-full items-center justify-center rounded-xl bg-[#8B3A0E] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#702D09] disabled:opacity-60 dark:bg-[#EA6A2C] dark:hover:bg-[#F27B40]"
                >${submitting ? 'Signing in…' : 'Sign in'}</button>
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
        const passInput = document.getElementById('dw-login-password');
        const form = document.getElementById('dw-login-form');

        if (themeBtn) {
          themeBtn.addEventListener('click', function () {
            ctx.onToggleTheme();
          });
        }
        if (emailInput) {
          emailInput.addEventListener('input', function (e) {
            email = e.target.value;
          });
        }
        if (passInput) {
          passInput.addEventListener('input', function (e) {
            password = e.target.value;
          });
        }
        if (form) {
          form.addEventListener('submit', async function (e) {
            e.preventDefault();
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
              await ctx.onSignIn(email.trim(), password);
            } catch (err) {
              localError = err instanceof Error ? err.message : 'Unable to sign in.';
              submitting = false;
              draw();
            }
          });
        }
      }

      draw();
    },
  };
})(window);
