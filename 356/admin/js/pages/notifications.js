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


  const SITE_NOTIFICATION_PAGES = [{"url":"/index.html","label":"Homepage"},{"url":"/bible.html","label":"Bible Reader"},{"url":"/guide.html","label":"Getting Started Guide"},{"url":"/pages/dashboard.html","label":"Dashboard"},{"url":"/pages/month.html","label":"Reading Plan / Months"},{"url":"/pages/day.html","label":"Daily Bible Study"},{"url":"/pages/study.html","label":"Study"},{"url":"/pages/quiz.html","label":"Daily Quiz"},{"url":"/pages/attendance.html","label":"Attendance"},{"url":"/pages/notes.html","label":"My Notes"},{"url":"/pages/community.html","label":"Community"},{"url":"/pages/profile.html","label":"My Profile"},{"url":"/auth/login.html","label":"Login"},{"url":"/auth/register.html","label":"Register"},{"url":"/auth/reset-password.html","label":"Reset Password"},{"url":"/auth/new-password.html","label":"New Password"},{"url":"/auth/verify.html","label":"Verify Account"},{"url":"/auth/verify-otp.html","label":"Verify OTP"}];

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
      const broadcastMode = ctx.pageMode === 'broadcast';
      const setupMode = ctx.pageMode === 'setup';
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
      let bcTitle = 'Merry Christmas!';
      let bcBody = 'Wishing you joy, peace, and the blessings of Christ. Thank you for being part of Daily Word.';
      let bcImageUrl = '';
      let bcImageName = '';
      let bcSchedule = '';
      let bcClickAction = 'none';
      let bcTargetUrl = '/';
      let bcScheduled = [];
      let bcHistory = [];
      let bcTab = 'compose';
      let bcBusy = false;
      let emojiPickerOpenFor = '';
      const emojiCaret = Object.create(null);

      const MESSAGE_EMOJIS = ['😀','😃','😄','😁','😊','😍','🥰','😘','😇','🤗','😂','🤣','😉','😎','🥳','🤩','🙏','🙌','👏','💪','❤️','🧡','💛','💚','💙','💜','🤍','💕','💖','💯','✨','🌟','⭐','🔥','🎉','🎊','🎁','🎄','🎅','❄️','☃️','🌹','🌷','🌸','🌺','🌻','🌞','🌈','🕊️','🕯️','📖','📚','✝️','⛪','🛐','☀️','🌿','🍀','💐','💝','💫','✅','👍','👑','🫶','🤲','💌','🎶','🕊️'];
      function emojiPickerHtml(target) {
        const open = emojiPickerOpenFor === target;
        return '<div class="relative mt-2" data-emoji-picker-root="' + target + '"><button type="button" data-emoji-toggle="' + target + '" aria-expanded="' + open + '" class="inline-flex items-center gap-2 rounded-lg border border-[#D9B99F] bg-[#FFF8F1] px-3 py-1.5 text-xs font-semibold text-[#71340F] transition-colors hover:bg-[#F5E8DF] dark:border-[#68452F] dark:bg-[#24170F] dark:text-[#F6A477] dark:hover:bg-[#38261D]">😊 Add emoji</button>' +
          (open ? '<div data-emoji-panel class="absolute left-0 top-full z-50 mt-2 w-[min(320px,85vw)] rounded-xl border border-[#E7DCD4] bg-white p-3 shadow-xl dark:border-[#34343A] dark:bg-[#202127]"><div class="mb-2 flex items-center justify-between"><span class="text-xs font-bold text-[#542407] dark:text-white">Choose an emoji</span><button type="button" data-emoji-close class="rounded px-2 py-1 text-xs text-[#756358] hover:bg-[#F5E8DF]">Close</button></div><div class="grid grid-cols-8 gap-1">' + MESSAGE_EMOJIS.map(e => '<button type="button" data-emoji-insert="' + e + '" data-emoji-target="' + target + '" class="flex h-9 items-center justify-center rounded-lg text-xl transition-colors hover:bg-[#F5E8DF] focus:bg-[#F5E8DF] dark:hover:bg-[#38261D]" aria-label="Insert ' + e + '">' + e + '</button>').join('') + '</div></div>' : '') + '</div>';
      }
      function rememberEmojiCaret(target) {
        const field = document.getElementById(target);
        if (!field) return;
        emojiCaret[target] = {
          start: field.selectionStart == null ? field.value.length : field.selectionStart,
          end: field.selectionEnd == null ? (field.selectionStart == null ? field.value.length : field.selectionStart) : field.selectionEnd
        };
      }

      function insertMessageEmoji(target, emoji) {
        const field = document.getElementById(target);
        if (!field) return;
        const saved = emojiCaret[target];
        const start = saved ? saved.start : (field.selectionStart == null ? field.value.length : field.selectionStart);
        const end = saved ? saved.end : (field.selectionEnd == null ? start : field.selectionEnd);
        const value = field.value.slice(0, start) + emoji + field.value.slice(end);
        if (target === 'bc-body') bcBody = value;
        else if (target === 'bc-title') bcTitle = value;
        else if (target === 'dw-push-title') sendTitle = value;
        else sendBody = value;
        const cursor = start + emoji.length;
        emojiCaret[target] = { start: cursor, end: cursor };
        emojiPickerOpenFor = target;
        render();
        const updated = document.getElementById(target);
        if (updated) {
          updated.focus();
          updated.setSelectionRange(cursor, cursor);
        }
      }

      function closeEmojiPickerFromOutside(event) {
        const activeTarget = emojiPickerOpenFor;
        if (!activeTarget) return;
        const clickedRoot = event.target && event.target.closest
          ? event.target.closest('[data-emoji-picker-root]')
          : null;
        if (clickedRoot && clickedRoot.getAttribute('data-emoji-picker-root') === activeTarget) return;
        emojiPickerOpenFor = '';
        container.querySelectorAll('[data-emoji-picker-root]').forEach(function (root) {
          if (root.getAttribute('data-emoji-picker-root') !== activeTarget) return;
          const panel = root.querySelector('[data-emoji-panel]');
          if (panel) panel.remove();
          const toggle = root.querySelector('[data-emoji-toggle]');
          if (toggle) toggle.setAttribute('aria-expanded', 'false');
        });
      }

      async function openSubscribersModal() {
        const existing = document.getElementById('dw-subscribers-modal');
        if (existing) existing.remove();
        container.insertAdjacentHTML('beforeend', '<div id="dw-subscribers-modal" class="fixed inset-0 z-[100] flex items-center justify-center bg-black/55 p-3 backdrop-blur-sm" role="dialog" aria-modal="true"><div class="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E7DCD4] bg-white shadow-2xl dark:border-[#34343A] dark:bg-[#17191F]"><div class="flex items-center justify-between border-b border-[#F1E7DF] px-5 py-4 dark:border-[#2A2D35]"><div><h2 class="text-base font-bold text-[#542407] dark:text-white">Subscribed Devices</h2><p class="mt-1 text-xs text-[#756358] dark:text-[#A9AAB1]">People and devices currently enabled to receive push notifications.</p></div><button type="button" id="dw-subscribers-close" class="h-9 w-9 rounded-lg hover:bg-[#F5EAE2]" aria-label="Close subscribers list">×</button></div><div id="dw-subscribers-list" class="min-h-28 flex-1 space-y-2 overflow-y-auto p-4"><p class="py-8 text-center text-sm text-[#756358]">Loading subscribers…</p></div></div></div>');
        const modal = document.getElementById('dw-subscribers-modal');
        const close = () => modal && modal.remove();
        document.getElementById('dw-subscribers-close').addEventListener('click', close);
        modal.addEventListener('click', e => { if (e.target === modal) close(); });
        const list = document.getElementById('dw-subscribers-list');
        const [webRes, fcmRes] = await Promise.all([
          DW.sb.from('daily_word_push_subscriptions').select('id,user_email,user_id,created_at,user_agent').eq('enabled', true).order('created_at', { ascending: false }),
          DW.sb.from('daily_word_fcm_tokens').select('id,user_email,user_id,created_at,user_agent').eq('enabled', true).order('created_at', { ascending: false })
        ]);
        if (!modal.isConnected) return;
        if (webRes.error) { list.innerHTML = '<p class="py-8 text-center text-sm text-red-600">Could not load subscribers. Check admin access and try again.</p>'; return; }
        const data = (webRes.data || []).map(row => Object.assign({ push_type: 'Web Push' }, row))
          .concat(!fcmRes.error ? (fcmRes.data || []).map(row => Object.assign({ push_type: 'Android app' }, row)) : []);
        if (!data.length) { list.innerHTML = '<p class="py-8 text-center text-sm text-[#756358]">No active subscribers yet.</p>'; return; }
        list.innerHTML = data.map(row => {
          const email = row.user_email ? DW.escapeHtml(row.user_email) : (row.user_id ? 'Registered account' : 'Guest / visitor');
          const device = row.user_agent ? DW.escapeHtml(row.user_agent.length > 105 ? row.user_agent.slice(0, 102) + '…' : row.user_agent) : 'Device details unavailable';
          const date = row.created_at ? new Date(row.created_at).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Lagos' }) + ' WAT' : 'Date unavailable';
          return '<article class="rounded-xl border border-[#EAE0D8] bg-[#FFFCF9] p-3 dark:border-[#34343A] dark:bg-[#202127]"><div class="flex items-center justify-between gap-2"><div class="text-sm font-semibold text-[#542407] dark:text-white">' + email + '</div><span class="rounded-full bg-[#F3E8DF] px-2 py-1 text-[10px] font-bold text-[#71340F]">' + row.push_type + '</span></div><p class="mt-1 text-xs text-[#756358]">' + date + '</p><p class="mt-1 break-words text-[11px] text-[#8B7A70]">' + device + '</p></article>';
        }).join('');
      }
      async function loadState() {
        loading = true;
        render();
        try {
          const [keyRes, countRes, fcmCountRes] = await Promise.all([
            DW.sb
              .from('daily_word_site_settings')
              .select('setting_value')
              .eq('setting_key', 'web_push_vapid_public_key')
              .maybeSingle(),
            DW.sb
              .from('daily_word_push_subscriptions')
              .select('*', { count: 'exact', head: true })
              .eq('enabled', true),
            DW.sb
              .from('daily_word_fcm_tokens')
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
            subscriberCount = (countRes.count || 0) + (!fcmCountRes.error ? (fcmCountRes.count || 0) : 0);
            statusLine = `${subscriberCount} subscribed device${subscriberCount === 1 ? '' : 's'} ready to receive notifications (web and Android app).`;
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
          const { data, error } = await DW.sb.functions.invoke('broadcast-push', {
            body: { action: 'send_now', title: title, body: body, click_action: 'open', target_url: url },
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
            `Could not invoke Supabase Edge Function 'broadcast-push': ${msg}. Deploy supabase/functions/broadcast-push first.`,
            true
          );
        } finally {
          sending = false;
          render();
        }
      }


      function openPushScheduleModal() {
        if (!sendTitle.trim() || !sendBody.trim()) return ctx.onNotice('Enter both a notification title and message before scheduling.', true);
        if (sendUrl === '__custom__') return ctx.onNotice('Enter your custom page URL before scheduling.', true);
        const existing = document.getElementById('dw-push-schedule-modal');
        if (existing) existing.remove();
        const minWAT = new Date(Date.now() + 3600000).toISOString().slice(0, 16);
        container.insertAdjacentHTML('beforeend', `
          <div id="dw-push-schedule-modal" class="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="dw-push-schedule-title">
            <div class="w-full max-w-md overflow-hidden rounded-2xl border border-[#E7DCD4] bg-white shadow-2xl dark:border-[#34343A] dark:bg-[#17191F]">
              <div class="flex items-center justify-between border-b border-[#F1E7DF] px-5 py-4 dark:border-[#2A2D35]"><div><h2 id="dw-push-schedule-title" class="text-base font-bold text-[#542407] dark:text-white">Schedule push notification</h2><p class="mt-1 text-xs text-[#756358] dark:text-[#A9AAB1]">Choose when this notification should be sent.</p></div><button type="button" id="dw-push-schedule-close" class="h-9 w-9 rounded-lg text-xl text-[#756358] hover:bg-[#F5EAE2]" aria-label="Close">×</button></div>
              <div class="space-y-4 p-5"><div class="rounded-xl bg-[#FAF6F3] p-3 dark:bg-[#101115]"><p class="text-xs font-semibold text-[#542407] dark:text-white">${DW.escapeHtml(sendTitle.trim())}</p><p class="mt-1 whitespace-pre-wrap text-xs text-[#756358] dark:text-[#B8B8C0]">${DW.escapeHtml(sendBody.trim())}</p></div>
                <div><label for="dw-push-schedule-at" class="mb-1.5 block text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">Date and time to send</label><input id="dw-push-schedule-at" type="datetime-local" min="${minWAT}" class="h-11 w-full rounded-xl border border-[#E7DCD4] bg-white px-3 text-sm text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#34343A] dark:bg-[#101115] dark:text-white"><p class="mt-2 text-[11px] text-[#756358] dark:text-[#A9AAB1]">All scheduled times use Nigeria time (WAT, UTC+1).</p></div>
                <div class="flex justify-end gap-2 border-t border-[#F1E7DF] pt-4 dark:border-[#2A2D35]"><button type="button" id="dw-push-schedule-cancel" class="rounded-xl border border-[#E7DCD4] px-4 py-2.5 text-sm font-semibold text-[#542407]">Cancel</button><button type="button" id="dw-push-schedule-save" class="rounded-xl bg-[#8B3A0E] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#702D09]">Schedule notification</button></div>
              </div>
            </div>
          </div>`);
        const modal = document.getElementById('dw-push-schedule-modal');
        const close = () => modal && modal.remove();
        document.getElementById('dw-push-schedule-close').addEventListener('click', close);
        document.getElementById('dw-push-schedule-cancel').addEventListener('click', close);
        modal.addEventListener('click', event => { if (event.target === modal) close(); });
        const dateInput = document.getElementById('dw-push-schedule-at');
        const saveButton = document.getElementById('dw-push-schedule-save');
        saveButton.addEventListener('click', async () => {
          if (!dateInput.value) return ctx.onNotice('Choose the date and time for this notification.', true);
          const scheduledAt = new Date(dateInput.value + ':00+01:00');
          if (Number.isNaN(scheduledAt.getTime()) || scheduledAt.getTime() <= Date.now()) return ctx.onNotice('Choose a future date and time in Nigeria time (WAT).', true);
          saveButton.disabled = true;
          saveButton.textContent = 'Scheduling…';
          try {
            const { error } = await DW.sb.from('daily_word_push_broadcasts').insert([{
              title: sendTitle.trim(), body: sendBody.trim(), image_url: null,
              click_action: 'open', target_url: sendUrl.trim() || '/',
              scheduled_at: scheduledAt.toISOString(), status: 'scheduled', created_by: ctx.adminUserId
            }]);
            if (error) throw error;
            close();
            ctx.onNotice('Push notification scheduled for ' + scheduledAt.toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Lagos' }) + ' WAT.');
            await loadBroadcasts();
          } catch (err) {
            saveButton.disabled = false;
            saveButton.textContent = 'Schedule notification';
            ctx.onNotice('Could not schedule push notification: ' + (err.message || 'Please try again.'), true);
          }
        });
      }

      async function loadBroadcasts() {
        try {
          const { data, error } = await DW.sb.from('daily_word_push_broadcasts')
            .select('*').order('created_at', { ascending: false }).limit(50);
          if (error) throw error;
          const rows = data || [];
          bcScheduled = rows.filter(r => ['scheduled','sending'].includes(r.status));
          bcHistory = rows.filter(r => ['sent','failed','cancelled'].includes(r.status)).slice(0, 15);
        } catch (err) {
          statusLine = 'Broadcast setup is not complete. Run 356/supabase/push_broadcasts_setup.sql in Supabase.';
        }
      }

      async function uploadBroadcastImage(file) {
        if (!file) return;
        if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 5 * 1024 * 1024) {
          ctx.onNotice('Choose a JPG, PNG or WebP image up to 5 MB.', true); return;
        }
        bcBusy = true; render();
        try {
          const ext = file.type === 'image/jpeg' ? 'jpg' : file.type.split('/')[1];
          const path = 'broadcast-' + Date.now() + '.' + ext;
          const { error } = await DW.sb.storage.from('push-broadcast-images')
            .upload(path, file, { contentType: file.type, upsert: false });
          if (error) throw error;
          bcImageUrl = DW.sb.storage.from('push-broadcast-images').getPublicUrl(path).data.publicUrl;
          bcImageName = file.name;
          ctx.onNotice('Broadcast poster uploaded.');
        } catch (err) { ctx.onNotice('Poster upload failed: ' + err.message, true); }
        finally { bcBusy = false; render(); }
      }

      function broadcastPayload() {
        return {
          title: bcTitle.trim(), body: bcBody.trim(), image_url: bcImageUrl || null,
          click_action: bcClickAction, target_url: bcTargetUrl.trim() || '/'
        };
      }

      async function sendBroadcastNow() {
        if (!bcTitle.trim() || !bcBody.trim()) return ctx.onNotice('Enter a broadcast title and message.', true);
        bcBusy = true; render();
        try {
          const { data, error } = await DW.sb.functions.invoke('broadcast-push', {
            body: { action: 'send_now', ...broadcastPayload() }
          });
          if (error) throw error;
          if (data && data.error) throw new Error(data.error);
          ctx.onNotice('Broadcast sent to ' + (data.sent || 0) + ' devices. Failed: ' + (data.failed || 0) + '.');
          await loadBroadcasts();
        } catch (err) { ctx.onNotice('Broadcast failed: ' + err.message, true); }
        finally { bcBusy = false; render(); }
      }

      async function scheduleBroadcast() {
        if (!bcTitle.trim() || !bcBody.trim()) return ctx.onNotice('Enter a broadcast title and message.', true);
        if (!bcSchedule) return ctx.onNotice('Choose a send date and time.', true);
        const at = new Date(bcSchedule + ':00+01:00');
        if (Number.isNaN(at.getTime()) || at.getTime() <= Date.now()) return ctx.onNotice('Choose a future Nigeria time.', true);
        bcBusy = true; render();
        try {
          const { error } = await DW.sb.from('daily_word_push_broadcasts').insert([{
            ...broadcastPayload(), scheduled_at: at.toISOString(), status: 'scheduled', created_by: ctx.adminUserId
          }]);
          if (error) throw error;
          ctx.onNotice('Broadcast scheduled for ' + at.toLocaleString('en-NG', { timeZone: 'Africa/Lagos' }) + ' WAT.');
          bcTab = 'scheduled'; await loadBroadcasts();
        } catch (err) { ctx.onNotice('Could not schedule: ' + err.message, true); }
        finally { bcBusy = false; render(); }
      }

      async function cancelBroadcast(id) {
        ctx.onAskConfirm({
          title: 'Cancel scheduled broadcast?', message: 'This notification will not be sent.',
          tone: 'primary', acceptLabel: 'Cancel broadcast', cancelLabel: 'Keep it',
          onConfirm: async function () {
            const { error } = await DW.sb.from('daily_word_push_broadcasts')
              .update({ status: 'cancelled', updated_at: new Date().toISOString() })
              .eq('id', id).eq('status', 'scheduled');
            if (error) ctx.onNotice('Could not cancel: ' + error.message, true);
            else { ctx.onNotice('Scheduled broadcast cancelled.'); await loadBroadcasts(); render(); }
          }
        });
      }

      function pageTargetFieldHtml(id, value, disabled, label) {
        const current = String(value || '');
        const isCustom = current === '__custom__' || (!!current && !SITE_NOTIFICATION_PAGES.some(p => p.url === current));
        const inputValue = current === '__custom__' ? '' : current;
        return '<div class="space-y-2"><label class="block text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">'+label+'</label><select data-page-target-select="'+id+'" '+(disabled?'disabled':'')+' class="h-10 w-full rounded-xl border border-[#E7DCD4] bg-white px-3 text-sm text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7]"><option value="" '+(!current?'selected':'')+'>Choose a website page…</option>'+SITE_NOTIFICATION_PAGES.map(p=>'<option value="'+p.url+'" '+(current===p.url?'selected':'')+'>'+p.label+' — '+p.url+'</option>').join('')+'<option value="__custom__" '+(isCustom?'selected':'')+'>Custom page / URL</option></select>'+(isCustom?'<input type="text" id="'+id+'" data-page-target-input="'+id+'" value="'+DW.escapeHtml(inputValue)+'" placeholder="/pages/day.html or https://example.com" '+(disabled?'disabled':'')+' class="h-10 w-full rounded-xl border border-[#E7DCD4] bg-white px-3.5 text-sm text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7]"><p class="text-[11px] text-[#756358] dark:text-[#9CA3AF]">Enter a custom website path or full URL.</p>':'')+'</div>';
      }

      function render() {
        if (!alive) return;
        const busy = sending || savingVapid;

        const setupSectionHtml = `            <section class="rounded-2xl border border-[#EAE0D8] bg-white p-5 dark:border-[#262932] dark:bg-[#16181D] sm:p-6">
              <div class="border-b border-[#F1E7DF] pb-4 dark:border-[#23262F]">
                <h3 class="font-display text-base font-bold text-[#542407] dark:text-[#F4F5F7]">
                  Supabase Web Push Setup
                </h3>
                <p class="mt-1 text-xs text-[#756358] dark:text-[#9CA3AF]">
                  Powered by your Supabase project (Postgres + Edge Function <code class="font-mono">broadcast-push</code> + optional <code class="font-mono">pg_cron</code> daily schedule).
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
                    <li>Run <code class="font-mono">supabase/push_notifications_setup.sql</code> and <code class="font-mono">supabase/fcm_push_setup.sql</code> in your Supabase SQL Editor. The second script creates the Android Firebase device-token table.</li>
                    <li>Keep your existing VAPID secrets for browser notifications, and add <code class="font-mono">FIREBASE_SERVICE_ACCOUNT_JSON</code> in Supabase Edge Function Secrets using the complete Firebase service-account JSON file.</li>
                    <li>Deploy <code class="font-mono">supabase/functions/broadcast-push/index.ts</code> as <code class="font-mono">broadcast-push</code>. It will send to browser subscribers and registered Android devices.</li>
                  </ol>
                </div>
              </div>
            </section>`;
        const setupHtml = `<div class="max-w-4xl space-y-5">${setupSectionHtml}</div>`;
        container.innerHTML = broadcastMode ? '' : setupMode ? setupHtml : `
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
                  <button type="button" id="dw-push-subscribers" ${loading ? 'disabled' : ''} title="View subscribed devices" class="inline-flex items-center gap-1.5 rounded-xl border border-[#D9B99F] bg-[#FFF8F1] px-3 py-1.5 text-xs font-semibold tabular-nums text-[#542407] transition-all hover:-translate-y-0.5 hover:border-[#8B3A0E] hover:bg-[#F5E8DF] hover:shadow-sm disabled:cursor-wait disabled:opacity-60 dark:border-[#68452F] dark:bg-[#24170F] dark:text-[#FB923C] dark:hover:bg-[#38261D]">${DW.icon('bell', 'h-3.5 w-3.5')}<span>${loading ? '…' : `${subscriberCount || 0} subscribers`}</span></button>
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
                  ${emojiPickerHtml('dw-push-title')}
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
                  ${emojiPickerHtml('dw-push-body')}
                </div>

                ${pageTargetFieldHtml('dw-push-url', sendUrl, busy, 'Page opened when notification is tapped')}
              </div>

              <div class="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#F1E7DF] pt-4 dark:border-[#23262F]">
                <p class="text-xs text-[#756358] dark:text-[#9CA3AF]">
                  ${DW.escapeHtml(statusLine)}
                </p>
                <div class="flex flex-wrap items-center gap-2">
                  <button type="button" id="dw-push-schedule" ${busy ? 'disabled' : ''} class="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-[#8B3A0E] px-4 text-sm font-semibold text-[#8B3A0E] transition-colors hover:bg-[#FAF6F3] disabled:opacity-50 dark:border-[#EA6A2C] dark:text-[#FB923C]">
                    ${DW.icon('calendar-clock', 'h-4 w-4')}<span>Schedule notification</span>
                  </button>
                  <button type="button" id="dw-push-send" ${busy ? 'disabled' : ''} class="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#8B3A0E] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#702D09] disabled:opacity-50 dark:bg-[#EA6A2C] dark:hover:bg-[#F27B40]">
                    ${DW.icon('send', 'h-4 w-4')}<span>${sending ? 'Sending…' : 'Send notification now'}</span>
                  </button>
                </div>
              </div>
            </section>


          </div>
        `;


        const broadcastHtml = `
          <section class="mb-5 max-w-4xl rounded-2xl border border-[#EAE0D8] bg-white p-5 dark:border-[#262932] dark:bg-[#16181D] sm:p-6">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div><h2 class="font-display text-lg font-bold text-[#542407] dark:text-white">Broadcast Notifications</h2>
              <p class="mt-1 text-sm text-[#756358] dark:text-[#9CA3AF]">Send a custom announcement or poster to all subscribed devices.</p></div>
              <button type="button" data-open-subscribers title="View subscribed devices" class="rounded-lg bg-[#FAF6F3] px-3 py-2 text-xs font-semibold text-[#542407] transition-all hover:-translate-y-0.5 hover:bg-[#F0E2D7] hover:shadow-sm focus:outline-none focus:ring-2 focus:ring-[#B8794D] dark:bg-[#101115] dark:text-white dark:hover:bg-[#38261D]">${subscriberCount || 0} subscribers</button>
            </div>
            <div class="mt-4 flex gap-2">
              <button type="button" data-bctab="compose" class="rounded-lg px-3 py-2 text-xs font-semibold ${bcTab==='compose'?'bg-[#8B3A0E] text-white':'border border-[#E7DCD4] text-[#542407]'}">Create broadcast</button>
              <button type="button" data-bctab="scheduled" class="rounded-lg px-3 py-2 text-xs font-semibold ${bcTab==='scheduled'?'bg-[#8B3A0E] text-white':'border border-[#E7DCD4] text-[#542407]'}">Scheduled (${bcScheduled.length})</button>
              <button type="button" data-bctab="history" class="rounded-lg px-3 py-2 text-xs font-semibold ${bcTab==='history'?'bg-[#8B3A0E] text-white':'border border-[#E7DCD4] text-[#542407]'}">History</button>
            </div>
            ${bcTab === 'compose' ? `
              <div class="mt-4 grid gap-4 md:grid-cols-[1fr_260px]">
                <div class="space-y-3">
                  <div><label class="mb-1 block text-xs font-semibold">Notification title</label><input id="bc-title" maxlength="120" value="${DW.escapeHtml(bcTitle)}" class="h-10 w-full rounded-xl border border-[#E7DCD4] px-3 text-sm dark:border-[#34343A] dark:bg-[#101115] dark:text-white">${emojiPickerHtml('bc-title')}</div>
                  <div><label class="mb-1 block text-xs font-semibold">Message</label><textarea id="bc-body" rows="3" maxlength="500" class="w-full rounded-xl border border-[#E7DCD4] p-3 text-sm dark:border-[#34343A] dark:bg-[#101115] dark:text-white">${DW.escapeHtml(bcBody)}</textarea></div>${emojiPickerHtml('bc-body')}
                   <div class="rounded-xl border-2 border-dashed border-[#B8794D] bg-[#FFF8F1] p-4 dark:border-[#A85A2D] dark:bg-[#24170F]">
                     <div class="flex items-start gap-3">
                       <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#8B3A0E] text-white">${DW.icon('image-plus', 'h-5 w-5')}</span>
                       <div class="min-w-0 flex-1">
                         <div class="flex flex-wrap items-center gap-2"><label for="bc-image" class="text-sm font-bold tracking-wide text-[#542407] dark:text-white">UPLOAD POSTER IMAGE</label><span class="rounded-full bg-[#F0D7C5] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#71340F] dark:bg-[#61351F] dark:text-[#FFE0C5]">Optional</span></div>
                         <p class="mt-1 text-xs text-[#756358] dark:text-[#D6BBA8]">Add a poster or announcement graphic to make your notification stand out.</p>
                       </div>
                     </div>
                     <input id="bc-image" type="file" accept="image/jpeg,image/png,image/webp" class="mt-4 block w-full cursor-pointer rounded-lg border border-[#D8B79F] bg-white p-2 text-xs text-[#542407] file:mr-3 file:cursor-pointer file:rounded-md file:border-0 file:bg-[#8B3A0E] file:px-4 file:py-2 file:text-xs file:font-bold file:text-white hover:file:bg-[#71300B] dark:border-[#68452F] dark:bg-[#17120F] dark:text-white">
                     <p class="mt-2 text-xs font-semibold text-[#71340F] dark:text-[#F3C9A9]">Accepted: JPG, PNG or WebP · Maximum size: 5 MB</p>
                     ${bcImageName ? '<p class="mt-2 text-xs font-semibold text-[#276749] dark:text-[#86D5A8]">Selected: ' + DW.escapeHtml(bcImageName) + '</p>' : '<p class="mt-2 text-xs text-[#756358] dark:text-[#B9A99E]">No poster selected yet.</p>'}
                     ${bcImageUrl ? '<button type="button" id="bc-remove-image" class="mt-2 rounded-lg border border-red-300 px-3 py-1.5 text-xs font-semibold text-red-700">Remove uploaded poster</button>' : ''}
                   </div>
                  <label class="flex items-center gap-2 text-sm font-semibold"><input id="bc-display-only" type="checkbox" ${bcClickAction==='none'?'checked':''}> Do not open website when notification is tapped</label>
                  ${bcClickAction==='open' ? pageTargetFieldHtml('bc-url', bcTargetUrl, bcBusy, 'Page opened when broadcast notification is tapped') : ''}
                  <div><label class="mb-1 block text-xs font-semibold">Schedule date/time (Nigeria / WAT)</label><input id="bc-date" type="datetime-local" value="${DW.escapeHtml(bcSchedule)}" class="h-10 w-full rounded-xl border border-[#E7DCD4] px-3 text-sm dark:border-[#34343A] dark:bg-[#101115] dark:text-white"></div>
                  <div class="flex flex-wrap gap-2"><button id="bc-send-now" type="button" ${bcBusy?'disabled':''} class="rounded-xl bg-[#8B3A0E] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">${bcBusy?'Working…':'Send notification now'}</button><button id="bc-schedule" type="button" ${bcBusy?'disabled':''} class="rounded-xl border border-[#8B3A0E] px-4 py-2.5 text-sm font-semibold text-[#8B3A0E] disabled:opacity-50">Schedule notification</button></div>
                </div>
                <aside class="rounded-xl bg-[#FAF6F3] p-4 dark:bg-[#101115]"><p class="text-xs font-bold text-[#542407] dark:text-white">Preview</p><div class="mt-3 rounded-xl bg-white p-3 dark:bg-[#24242A]"><p class="text-[11px] text-[#756358]">365 · Daily Word · now</p><p id="bc-preview-title" class="mt-2 text-sm font-bold">${DW.escapeHtml(bcTitle)}</p><p id="bc-preview-body" class="mt-1 whitespace-pre-wrap text-xs">${DW.escapeHtml(bcBody)}</p>${bcImageUrl?'<img src="'+DW.escapeHtml(bcImageUrl)+'" class="mt-3 max-h-44 w-full rounded-lg object-cover" alt="Poster preview">':''}</div><p class="mt-3 text-xs text-[#756358] dark:text-[#9CA3AF]">${bcClickAction==='none'?'Tapping closes the notification only.':'Tapping opens '+DW.escapeHtml(bcTargetUrl)}</p></aside>
              </div>
            ` : bcTab === 'scheduled' ? `
              <div class="mt-4 space-y-2">${bcScheduled.length ? bcScheduled.map(r=>'<div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EAE0D8] p-3 dark:border-[#34343A]"><div><p class="text-sm font-semibold">'+DW.escapeHtml(r.title)+'</p><p class="mt-1 text-xs text-[#756358]">'+DW.escapeHtml(r.body)+'</p><p class="mt-1 text-xs font-semibold text-[#8B3A0E]">'+new Date(r.scheduled_at).toLocaleString('en-NG',{timeZone:'Africa/Lagos'})+' WAT · '+r.status+'</p></div>'+(r.status==='scheduled'?'<button type="button" data-bccancel="'+r.id+'" class="rounded-lg border border-red-200 px-3 py-2 text-xs text-red-700">Cancel</button>':'')+'</div>').join(''):'<p class="py-5 text-sm text-[#756358]">No scheduled broadcasts yet.</p>'}</div>
            ` : `
              <div class="mt-4 space-y-2">${bcHistory.length ? bcHistory.map(r=>'<div class="rounded-xl border border-[#EAE0D8] p-3 dark:border-[#34343A]"><p class="text-sm font-semibold">'+DW.escapeHtml(r.title)+'</p><p class="mt-1 text-xs text-[#756358]">'+r.status.toUpperCase()+' · Delivered '+(r.sent_count||0)+' · Failed '+(r.failed_count||0)+'</p></div>').join(''):'<p class="py-5 text-sm text-[#756358]">No broadcast history yet.</p>'}</div>
            `}
          </section>`;
        if (broadcastMode) container.insertAdjacentHTML('afterbegin', broadcastHtml);
        container.querySelectorAll('[data-bctab]').forEach(b=>b.addEventListener('click',()=>{bcTab=b.dataset.bctab;render();}));
        container.querySelectorAll('[data-emoji-toggle]').forEach(btn => btn.addEventListener('click', () => {
          const target = btn.getAttribute('data-emoji-toggle');
          if (emojiPickerOpenFor !== target) rememberEmojiCaret(target);
          emojiPickerOpenFor = emojiPickerOpenFor === target ? '' : target;
          render();
        }));
        ['dw-push-title', 'dw-push-body', 'bc-title', 'bc-body'].forEach(target => {
          const field = document.getElementById(target);
          if (!field) return;
          ['click', 'keyup', 'select', 'input'].forEach(type => field.addEventListener(type, () => rememberEmojiCaret(target)));
        });
        container.querySelectorAll('[data-emoji-close]').forEach(btn => btn.addEventListener('click', () => { emojiPickerOpenFor = ''; render(); }));
        container.querySelectorAll('[data-emoji-insert]').forEach(btn => btn.addEventListener('click', () => insertMessageEmoji(btn.getAttribute('data-emoji-target'), btn.getAttribute('data-emoji-insert'))));
        const bcTitleInput=document.getElementById('bc-title');
        const bcBodyInput=document.getElementById('bc-body');
        const bcDateInput=document.getElementById('bc-date');
        if(bcTitleInput) bcTitleInput.addEventListener('input',()=>{bcTitle=bcTitleInput.value;const preview=document.getElementById('bc-preview-title');if(preview)preview.textContent=bcTitle||'Notification title';rememberEmojiCaret('bc-title');});
        if(bcBodyInput) bcBodyInput.addEventListener('input',()=>{bcBody=bcBodyInput.value;const preview=document.getElementById('bc-preview-body');if(preview)preview.textContent=bcBody||'Your notification message will appear here.';});
        if(bcDateInput) bcDateInput.addEventListener('change',()=>{bcSchedule=bcDateInput.value;});
        const bcDisplay=document.getElementById('bc-display-only');
        if(bcDisplay) bcDisplay.addEventListener('change',()=>{bcClickAction=bcDisplay.checked?'none':'open';render();});
        const bcUrl=document.getElementById('bc-url');
        if(bcUrl) bcUrl.addEventListener('input',()=>{bcTargetUrl=bcUrl.value;});
        const bcPageSelect=container.querySelector('[data-page-target-select="bc-url"]');
        if(bcPageSelect) bcPageSelect.addEventListener('change',()=>{if(bcPageSelect.value && bcPageSelect.value!=='__custom__'){bcTargetUrl=bcPageSelect.value;render();}else if(bcPageSelect.value==='__custom__'){bcTargetUrl='__custom__';render();const customInput=document.getElementById('bc-url');if(customInput)customInput.focus();}else{bcTargetUrl='';render();}});

        const bcFile=document.getElementById('bc-image');
        if(bcFile) bcFile.addEventListener('change',()=>uploadBroadcastImage(bcFile.files&&bcFile.files[0]));
        const bcRemove=document.getElementById('bc-remove-image');
        if(bcRemove) bcRemove.addEventListener('click',()=>{bcImageUrl='';bcImageName='';render();});
        const bcSend=document.getElementById('bc-send-now');
        if(bcSend) bcSend.addEventListener('click',()=>ctx.onAskConfirm({title:'Send broadcast now?',message:'Send this message to all subscribed devices?',tone:'primary',acceptLabel:'Send now',cancelLabel:'Cancel',onConfirm:sendBroadcastNow}));
        const bcScheduleBtn=document.getElementById('bc-schedule');
        if(bcScheduleBtn) bcScheduleBtn.addEventListener('click',scheduleBroadcast);
        container.querySelectorAll('[data-bccancel]').forEach(b=>b.addEventListener('click',()=>cancelBroadcast(b.dataset.bccancel)));

        DW.renderIcons();

        const subscribersBtn = document.getElementById('dw-push-subscribers');
        if (subscribersBtn) subscribersBtn.addEventListener('click', openSubscribersModal);
        container.querySelectorAll('[data-open-subscribers]').forEach(btn => btn.addEventListener('click', openSubscribersModal));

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

        if (titleInput) titleInput.addEventListener('input', function () { sendTitle = titleInput.value; rememberEmojiCaret('dw-push-title'); });
        if (bodyInput) bodyInput.addEventListener('input', function () { sendBody = bodyInput.value; });
        if (urlInput) urlInput.addEventListener('input', function () { sendUrl = urlInput.value; });
        const sendPageSelect = container.querySelector('[data-page-target-select="dw-push-url"]');
        if (sendPageSelect) sendPageSelect.addEventListener('change', function () {
          if (sendPageSelect.value && sendPageSelect.value !== '__custom__') {
            sendUrl = sendPageSelect.value;
            render();
          } else if (sendPageSelect.value === '__custom__') {
            sendUrl = '__custom__';
            render();
            const customInput = document.getElementById('dw-push-url');
            if (customInput) customInput.focus();
          } else {
            sendUrl = '';
            render();
          }
        });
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

        const schedulePushBtn = document.getElementById('dw-push-schedule');
        if (schedulePushBtn) schedulePushBtn.addEventListener('click', openPushScheduleModal);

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

      document.addEventListener('pointerdown', closeEmojiPickerFromOutside);
      loadBroadcasts().then(function () { if (alive) render(); });
      loadState();

      return {
        unmount: function () {
          alive = false;
          document.removeEventListener('pointerdown', closeEmojiPickerFromOutside);
        },
      };
    },
  };

  DW.Pages.BroadcastNotificationsPage = {
    mount: function (container, ctx) {
      return DW.Pages.NotificationsPage.mount(container, Object.assign({}, ctx, { pageMode: 'broadcast' }));
    },
  };

  DW.Pages.SupabaseSetupPage = {
    mount: function (container, ctx) {
      return DW.Pages.NotificationsPage.mount(container, Object.assign({}, ctx, { pageMode: 'setup' }));
    },
  };
})(window);
