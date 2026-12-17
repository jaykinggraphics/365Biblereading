(function (global) {
  const DW = (global.DW = global.DW || {});
  DW.Pages = DW.Pages || {};

  const PRESETS = [
    {
      id: 'verse',
      label: 'Bible Verse of the Day',
      title: 'Bible Verse of the Day is Ready',
      body: "Open Daily Word to read today's Scripture, reflect, and share.",
      url: '/index.html',
    },
    {
      id: 'study',
      label: "Today's Study",
      title: "Today's Bible Study is Live",
      body: 'Continue your 365-day Bible reading journey with today’s study and reflection.',
      url: '/pages/day.html',
    },
    {
      id: 'quiz',
      label: 'Daily Quiz',
      title: "Today's Bible Quiz is Open",
      body: 'Test your understanding of today’s Bible chapter.',
      url: '/pages/quiz.html',
    },
  ];

  const SETUP_SQL_SNIPPET = `create table if not exists public.daily_word_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_id uuid references auth.users(id) on delete set null,
  user_email text,
  user_agent text,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.daily_word_push_subscriptions enable row level security;

create policy "Anyone can subscribe push endpoint"
  on public.daily_word_push_subscriptions
  for insert to anon, authenticated
  with check (true);

create policy "Anyone can update own push endpoint"
  on public.daily_word_push_subscriptions
  for update to anon, authenticated
  using (true) with check (true);

create policy "Admins can manage push subscriptions"
  on public.daily_word_push_subscriptions
  for all to authenticated
  using (
    exists (
      select 1 from public.daily_word_admins a
      where a.user_id = auth.uid() and a.active = true
    )
  );`;

  DW.Pages.NotificationsPage = {
    mount: function (container, ctx) {
      let alive = true;
      let loading = true;
      let subscriberCount = null;
      let tableMissing = false;
      let vapidPublicKey = '';
      let savingVapid = false;
      let sending = false;
      let sendTitle = PRESETS[0].title;
      let sendBody = PRESETS[0].body;
      let sendUrl = PRESETS[0].url;
      let statusLine = '';

      async function loadState() {
        loading = true;
        render();
        try {
          const [keyRes, countRes] = await Promise.all([
            DW.sb
              .from('daily_word_site_settings')
              .select('setting_value')
              .eq('setting_key', 'web_push_vapid_public_key')
              .maybeSingle(),
            DW.sb
              .from('daily_word_push_subscriptions')
              .select('*', { count: 'exact', head: true })
              .eq('enabled', true),
          ]);

          if (!alive) return;

          if (!keyRes.error && keyRes.data) {
            vapidPublicKey = String(keyRes.data.setting_value || '').trim();
          }

          if (countRes.error) {
            tableMissing = true;
            subscriberCount = 0;
            statusLine =
              'Supabase table `daily_word_push_subscriptions` is not created yet. Run the SQL in `supabase/push_notifications_setup.sql` once.';
          } else {
            tableMissing = false;
            subscriberCount = countRes.count || 0;
            statusLine = `${subscriberCount} subscribed device${subscriberCount === 1 ? '' : 's'} ready to receive notifications.`;
          }
        } catch (err) {
          if (!alive) return;
          statusLine = `Could not check notification status: ${err instanceof Error ? err.message : 'Error'}`;
        } finally {
          loading = false;
          render();
        }
      }

      async function saveVapidKey() {
        const cleanKey = vapidPublicKey.trim();
        if (!cleanKey) {
          ctx.onNotice('Enter your Web Push VAPID Public Key first.', true);
          return;
        }
        savingVapid = true;
        render();
        try {
          const { error } = await DW.sb.from('daily_word_site_settings').upsert(
            [
              {
                setting_key: 'web_push_vapid_public_key',
                setting_value: cleanKey,
                updated_by: ctx.adminUserId,
                updated_at: new Date().toISOString(),
              },
            ],
            { onConflict: 'setting_key' }
          );
          if (error) throw error;
          ctx.onNotice('VAPID Public Key saved. Visitors can now subscribe for notifications.');
        } catch (err) {
          ctx.onNotice(
            `Could not save VAPID Public Key: ${err instanceof Error ? err.message : 'Error'}`,
            true
          );
        } finally {
          savingVapid = false;
          render();
        }
      }

      async function sendNotification() {
        const title = sendTitle.trim();
        const body = sendBody.trim();
        const url = sendUrl.trim() || '/';
        if (!title || !body) {
          ctx.onNotice('Enter both a notification title and message.', true);
          return;
        }
        sending = true;
        render();
        try {
          const { data, error } = await DW.sb.functions.invoke('send-push', {
            body: { title: title, body: body, url: url },
          });
          if (error) throw error;
          if (data && data.error) throw new Error(String(data.error));

          const sentCount = Number((data && data.sent) || 0);
          const failedCount = Number((data && data.failed) || 0);
          ctx.onAskConfirm({
            title: 'Notification broadcast complete',
            message: `Delivered to ${sentCount} device${sentCount === 1 ? '' : 's'}${failedCount ? ` (${failedCount} expired/removed)` : ''}.`,
            tone: 'success',
            hideCancel: true,
            acceptLabel: 'OK',
            onConfirm: async function () {},
          });
          await loadState();
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Unable to send notification.';
          ctx.onNotice(
            `Could not invoke Supabase Edge Function 'send-push': ${msg}. Deploy supabase/functions/send-push first.`,
            true
          );
        } finally {
          sending = false;
          render();
        }
      }

      function render() {
        if (!alive) return;
        const busy = sending || savingVapid;

        container.innerHTML = `
          <div class="max-w-4xl space-y-5">
            <section class="rounded-2xl border border-[#EAE0D8] bg-white p-5 dark:border-[#262932] dark:bg-[#16181D] sm:p-6">
              <div class="flex flex-wrap items-start justify-between gap-3 border-b border-[#F1E7DF] pb-4 dark:border-[#23262F]">
                <div>
                  <h2 class="font-display text-lg font-bold text-[#542407] dark:text-[#F4F5F7]">
                    Send Push Notification
                  </h2>
                  <p class="mt-1 text-sm text-[#756358] dark:text-[#9CA3AF]">
                    Broadcast real notification-bar alerts to subscribed phones and computers via Supabase Edge Functions.
                  </p>
                </div>
                <div class="flex items-center gap-2">
                  <span class="inline-flex items-center gap-1.5 rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 py-1.5 text-xs font-semibold tabular-nums text-[#542407] dark:border-[#262932] dark:bg-[#101115] dark:text-[#FB923C]">
                    ${DW.icon('bell', 'h-3.5 w-3.5')}
                    <span>${loading ? '…' : `${subscriberCount || 0} subscribers`}</span>
                  </span>
                  <button
                    type="button"
                    id="dw-push-refresh"
                    ${loading || busy ? 'disabled' : ''}
                    class="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] text-[#542407] hover:bg-[#F3ECE6] disabled:opacity-45 dark:border-[#262932] dark:bg-[#101115] dark:text-[#F4F5F7]"
                    title="Refresh subscriber count"
                  >
                    ${DW.icon('refresh-cw', 'h-3.5 w-3.5')}
                  </button>
                </div>
              </div>

              <div class="mt-4 flex flex-wrap gap-2">
                ${PRESETS.map(function (p) {
                  return `
                    <button
                      type="button"
                      data-push-preset="${p.id}"
                      ${busy ? 'disabled' : ''}
                      class="rounded-lg border border-[#E7DCD4] bg-[#FAF6F3] px-3 py-1.5 text-xs font-semibold text-[#542407] transition-colors hover:border-[#8B3A0E] hover:bg-[#F3ECE6] dark:border-[#262932] dark:bg-[#101115] dark:text-[#F4F5F7] dark:hover:border-[#FB923C]"
                    >
                      Use: ${DW.escapeHtml(p.label)}
                    </button>
                  `;
                }).join('')}
              </div>

              <div class="mt-4 space-y-3">
                <div>
                  <label class="mb-1 block text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">
                    Notification title
                  </label>
                  <input
                    type="text"
                    id="dw-push-title"
                    value="${DW.escapeHtml(sendTitle)}"
                    placeholder="e.g. Bible Verse of the Day is Ready"
                    ${busy ? 'disabled' : ''}
                    class="h-10 w-full rounded-xl border border-[#E7DCD4] bg-white px-3.5 text-sm text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:focus:border-[#FB923C]"
                  />
                </div>

                <div>
                  <label class="mb-1 block text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">
                    Message body
                  </label>
                  <textarea
                    id="dw-push-body"
                    rows="3"
                    placeholder="Short message shown in the notification bar…"
                    ${busy ? 'disabled' : ''}
                    class="w-full rounded-xl border border-[#E7DCD4] bg-white p-3 text-sm text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:focus:border-[#FB923C]"
                  >${DW.escapeHtml(sendBody)}</textarea>
                </div>

                <div>
                  <label class="mb-1 block text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">
                    Page opened when tapped
                  </label>
                  <input
                    type="text"
                    id="dw-push-url"
                    value="${DW.escapeHtml(sendUrl)}"
                    placeholder="/index.html or /pages/day.html"
                    ${busy ? 'disabled' : ''}
                    class="h-10 w-full rounded-xl border border-[#E7DCD4] bg-white px-3.5 text-sm text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:focus:border-[#FB923C]"
                  />
                </div>
              </div>

              <div class="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#F1E7DF] pt-4 dark:border-[#23262F]">
                <p class="text-xs text-[#756358] dark:text-[#9CA3AF]">
                  ${DW.escapeHtml(statusLine)}
                </p>
                <button
                  type="button"
                  id="dw-push-send"
                  ${busy ? 'disabled' : ''}
                  class="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#8B3A0E] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#702D09] disabled:opacity-50 dark:bg-[#EA6A2C] dark:hover:bg-[#F27B40]"
                >
                  ${DW.icon('send', 'h-4 w-4')}
                  <span>${sending ? 'Sending…' : 'Send notification now'}</span>
                </button>
              </div>
            </section>

            <section class="rounded-2xl border border-[#EAE0D8] bg-white p-5 dark:border-[#262932] dark:bg-[#16181D] sm:p-6">
              <div class="border-b border-[#F1E7DF] pb-4 dark:border-[#23262F]">
                <h3 class="font-display text-base font-bold text-[#542407] dark:text-[#F4F5F7]">
                  Supabase Web Push Setup
                </h3>
                <p class="mt-1 text-xs text-[#756358] dark:text-[#9CA3AF]">
                  Powered by your Supabase project (Postgres + Edge Function <code class="font-mono">send-push</code> + optional <code class="font-mono">pg_cron</code> daily schedule).
                </p>
              </div>

              <div class="mt-4 space-y-4">
                <div>
                  <label class="mb-1 block text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">
                    VAPID Public Key (stored in Supabase site settings)
                  </label>
                  <div class="flex flex-col gap-2 sm:flex-row">
                    <input
                      type="text"
                      id="dw-push-vapid"
                      value="${DW.escapeHtml(vapidPublicKey)}"
                      placeholder="Paste your Web Push VAPID Public Key (starts with B...)"
                      ${busy ? 'disabled' : ''}
                      class="h-10 flex-1 rounded-xl border border-[#E7DCD4] bg-white px-3.5 font-mono text-xs text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:focus:border-[#FB923C]"
                    />
                    <button
                      type="button"
                      id="dw-push-save-vapid"
                      ${busy ? 'disabled' : ''}
                      class="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-4 text-xs font-semibold text-[#542407] hover:bg-[#F3ECE6] disabled:opacity-50 dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7]"
                    >
                      ${DW.icon('key', 'h-3.5 w-3.5')}
                      <span>${savingVapid ? 'Saving…' : 'Save key'}</span>
                    </button>
                  </div>
                </div>

                <div class="rounded-xl border border-[#EFE5DD] bg-[#FAF6F3] p-4 text-xs leading-relaxed text-[#5D4B41] dark:border-[#262932] dark:bg-[#101115] dark:text-[#C5B3A7]">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <strong class="text-[#23150E] dark:text-[#F4F5F7]">
                      One-time Supabase deployment steps${tableMissing ? ' (Action required)' : ''}:
                    </strong>
                    <button
                      type="button"
                      id="dw-push-copy-sql"
                      class="inline-flex items-center gap-1 rounded-lg border border-[#E7DCD4] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#542407] hover:bg-[#F3ECE6] dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#F4F5F7]"
                    >
                      ${DW.icon('copy', 'h-3 w-3')}
                      <span>Copy SQL setup</span>
                    </button>
                  </div>
                  <ol class="mt-2 list-decimal space-y-1 pl-4">
                    <li>Run <code class="font-mono">supabase/push_notifications_setup.sql</code> in your Supabase SQL Editor to create <code class="font-mono">daily_word_push_subscriptions</code>.</li>
                    <li>Generate a VAPID keypair (<code class="font-mono">npx web-push generate-vapid-keys</code>), paste the Public Key above, and set <code class="font-mono">VAPID_PUBLIC_KEY</code>, <code class="font-mono">VAPID_PRIVATE_KEY</code>, and <code class="font-mono">VAPID_SUBJECT</code> in Supabase Edge Function Secrets. For Android APK background alerts, also set <code class="font-mono">FIREBASE_SERVICE_ACCOUNT_JSON</code>.</li>
                    <li>Deploy <code class="font-mono">supabase/functions/send-push/index.ts</code> via Supabase CLI (<code class="font-mono">supabase functions deploy send-push</code>).</li>
                  </ol>
                </div>
              </div>
            </section>
          </div>
        `;

        DW.renderIcons();

        const refreshBtn = document.getElementById('dw-push-refresh');
        if (refreshBtn) refreshBtn.addEventListener('click', loadState);

        container.querySelectorAll('[data-push-preset]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            const id = btn.getAttribute('data-push-preset');
            const preset = PRESETS.find(function (p) { return p.id === id; });
            if (!preset) return;
            sendTitle = preset.title;
            sendBody = preset.body;
            sendUrl = preset.url;
            render();
          });
        });

        const titleInput = document.getElementById('dw-push-title');
        const bodyInput = document.getElementById('dw-push-body');
        const urlInput = document.getElementById('dw-push-url');
        const vapidInput = document.getElementById('dw-push-vapid');

        if (titleInput) titleInput.addEventListener('input', function () { sendTitle = titleInput.value; });
        if (bodyInput) bodyInput.addEventListener('input', function () { sendBody = bodyInput.value; });
        if (urlInput) urlInput.addEventListener('input', function () { sendUrl = urlInput.value; });
        if (vapidInput) vapidInput.addEventListener('input', function () { vapidPublicKey = vapidInput.value; });

        const saveVapidBtn = document.getElementById('dw-push-save-vapid');
        if (saveVapidBtn) saveVapidBtn.addEventListener('click', saveVapidKey);

        const copySqlBtn = document.getElementById('dw-push-copy-sql');
        if (copySqlBtn) {
          copySqlBtn.addEventListener('click', function () {
            if (navigator.clipboard && navigator.clipboard.writeText) {
              navigator.clipboard.writeText(SETUP_SQL_SNIPPET).then(function () {
                ctx.onNotice('Supabase SQL copied to clipboard.');
              });
            }
          });
        }

        const sendBtn = document.getElementById('dw-push-send');
        if (sendBtn) {
          sendBtn.addEventListener('click', function () {
            ctx.onAskConfirm({
              title: 'Send push notification?',
              message: `Send "${sendTitle.trim()}" to all subscribed devices now?`,
              tone: 'primary',
              acceptLabel: 'Send now',
              cancelLabel: 'Cancel',
              onConfirm: sendNotification,
            });
          });
        }
      }

      loadState();

      return {
        unmount: function () {
          alive = false;
        },
      };
    },
  };
})(window);
