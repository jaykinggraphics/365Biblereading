(function (global) {
  const DW = (global.DW = global.DW || {});
  DW.Pages = DW.Pages || {};

  DW.Pages.AdminSettingsPage = {
    mount: function (container, ctx) {
      let alive = true;
      let accountLoading = true;
      let teamLoading = false;
      let teamError = '';
      let adminRows = [];
      let memberOptions = [];
      let memberSearch = '';
      let selectedNewUid = '';
      let selectedNewRole = 'admin';
      let addingAdmin = false;
      let busyUid = '';
      let currentAdminDetails = {
        user_id: ctx.adminUserId || '',
        email: ctx.adminEmail || '',
        full_name: '',
        username: '',
        phone: '',
        role: ctx.adminRole || 'admin',
        active: true,
        created_at: '',
        last_sign_in_at: '',
      };

      function isSuperAdmin() {
        return ctx.adminRole === 'super_admin';
      }

      function formatRoleLabel(role) {
        return role === 'super_admin' ? 'Super Admin' : 'Admin';
      }

      function memberLabel(m) {
        const name = m.full_name || m.username || m.email || m.id;
        const extras = [];
        if (m.username) extras.push(`@${m.username}`);
        if (m.email) extras.push(m.email);
        return extras.length ? `${name} (${extras.join(' · ')})` : name;
      }

      function getFilteredMemberOptions() {
        const existingIds = new Set(adminRows.map(function (r) { return r.user_id; }));
        const q = memberSearch.trim().toLowerCase();
        return memberOptions.filter(function (m) {
          if (existingIds.has(m.id)) return false;
          if (!q) return true;
          return [m.full_name, m.username, m.email, m.id].join(' ').toLowerCase().includes(q);
        });
      }

      function notify(msg, isError) {
        if (typeof ctx.onNotice === 'function') {
          ctx.onNotice(msg, Boolean(isError));
        }
      }

      function renderActiveBadge(isActive) {
        if (isActive) {
          return `
            <span class="inline-flex items-center gap-1 rounded-md bg-[#DCFCE7] px-2 py-0.5 text-[11px] font-semibold text-[#166534] dark:bg-[#10B981]/15 dark:text-[#6EE7B7]">
              ${DW.icon('check-circle-2', 'h-3 w-3')}
              <span>Active</span>
            </span>
          `;
        }
        return `
          <span class="inline-flex items-center gap-1 rounded-md bg-[#FEE2E2] px-2 py-0.5 text-[11px] font-semibold text-[#B91C1C] dark:bg-[#EF4444]/15 dark:text-[#FCA5A5]">
            ${DW.icon('x-circle', 'h-3 w-3')}
            <span>Inactive</span>
          </span>
        `;
      }

      async function loadCurrentAdminDetails() {
        accountLoading = true;
        renderAccountCard();
        try {
          const settled = await Promise.allSettled([
            DW.sb
              .from('daily_word_admins')
              .select('user_id,role,active,created_at')
              .eq('user_id', ctx.adminUserId)
              .maybeSingle(),
            DW.sb
              .from('profiles')
              .select('id,full_name,username')
              .eq('id', ctx.adminUserId)
              .maybeSingle(),
            DW.sb.auth.getUser(),
          ]);

          if (!alive) return;

          const adminRec =
            settled[0].status === 'fulfilled' && !settled[0].value.error ? settled[0].value.data : null;
          const profileRec =
            settled[1].status === 'fulfilled' && !settled[1].value.error ? settled[1].value.data : null;
          const authUser =
            settled[2].status === 'fulfilled' &&
            settled[2].value &&
            settled[2].value.data &&
            settled[2].value.data.user
              ? settled[2].value.data.user
              : null;

          const meta = (authUser && authUser.user_metadata) || {};
          currentAdminDetails = {
            user_id: ctx.adminUserId || (authUser && authUser.id) || '',
            email: (authUser && authUser.email) || ctx.adminEmail || '',
            full_name:
              (profileRec && profileRec.full_name) ||
              meta.full_name ||
              meta.name ||
              '',
            username: (profileRec && profileRec.username) || meta.username || '',
            phone: (authUser && authUser.phone) || meta.phone || '',
            role: (adminRec && adminRec.role) || ctx.adminRole || 'admin',
            active: adminRec ? Boolean(adminRec.active) : true,
            created_at:
              (adminRec && adminRec.created_at) ||
              (authUser && authUser.created_at) ||
              '',
            last_sign_in_at: (authUser && authUser.last_sign_in_at) || '',
          };
        } catch {
          // keep baseline fields from ctx
        } finally {
          if (alive) {
            accountLoading = false;
            renderAccountCard();
          }
        }
      }

      async function loadTeam() {
        if (!isSuperAdmin()) return;
        teamLoading = true;
        teamError = '';
        renderTeamSection();
        try {
          const settled = await Promise.allSettled([
            DW.sb
              .from('daily_word_admins')
              .select('user_id,role,active,created_at')
              .order('created_at', { ascending: true }),
            DW.adminFetch('list_users'),
            DW.sb.from('profiles').select('id,full_name,username'),
          ]);

          if (!alive) return;

          const adminsFulfilled = settled[0].status === 'fulfilled' ? settled[0].value : null;
          if (!adminsFulfilled) {
            throw settled[0].reason || new Error('Unable to load administrator team.');
          }
          if (adminsFulfilled.error) throw adminsFulfilled.error;

          const usersPayload = settled[1].status === 'fulfilled' ? settled[1].value : null;
          const users = (usersPayload && Array.isArray(usersPayload.users) ? usersPayload.users : []);
          const profilesFulfilled = settled[2].status === 'fulfilled' ? settled[2].value : null;
          const profiles =
            profilesFulfilled && !profilesFulfilled.error && Array.isArray(profilesFulfilled.data)
              ? profilesFulfilled.data
              : [];

          const profileById = new Map(profiles.map(function (p) { return [p.id, p]; }));
          const authUserById = new Map(users.map(function (u) { return [u.id, u]; }));

          const mergedMembers = [];
          const seenIds = new Set();
          users.forEach(function (u) {
            if (!u.id || seenIds.has(u.id)) return;
            seenIds.add(u.id);
            const p = profileById.get(u.id) || {};
            const meta = u.user_metadata || {};
            mergedMembers.push({
              id: u.id,
              full_name: p.full_name || meta.full_name || meta.name || '',
              username: p.username || meta.username || '',
              email: u.email || '',
              phone: u.phone || meta.phone || '',
              last_sign_in_at: u.last_sign_in_at || '',
            });
          });
          profiles.forEach(function (p) {
            if (!p.id || seenIds.has(p.id)) return;
            seenIds.add(p.id);
            const u = authUserById.get(p.id) || {};
            mergedMembers.push({
              id: p.id,
              full_name: p.full_name || '',
              username: p.username || '',
              email: u.email || '',
              phone: u.phone || '',
              last_sign_in_at: u.last_sign_in_at || '',
            });
          });
          mergedMembers.sort(function (a, b) {
            return (a.full_name || a.username || a.email || '').localeCompare(
              b.full_name || b.username || b.email || ''
            );
          });
          memberOptions = mergedMembers;

          const memberById = new Map(mergedMembers.map(function (m) { return [m.id, m]; }));
          adminRows = (adminsFulfilled.data || []).map(function (row) {
            const m = memberById.get(row.user_id) || {};
            const authUser = authUserById.get(row.user_id) || {};
            const isSelf = row.user_id === ctx.adminUserId;
            return {
              user_id: row.user_id,
              role: row.role === 'super_admin' ? 'super_admin' : 'admin',
              active: Boolean(row.active),
              created_at: row.created_at || authUser.created_at || '',
              last_sign_in_at:
                m.last_sign_in_at ||
                authUser.last_sign_in_at ||
                (isSelf ? currentAdminDetails.last_sign_in_at : '') ||
                '',
              full_name: m.full_name || (isSelf ? currentAdminDetails.full_name : '') || '',
              username: m.username || (isSelf ? currentAdminDetails.username : '') || '',
              email:
                m.email ||
                authUser.email ||
                (isSelf ? currentAdminDetails.email || ctx.adminEmail || '' : ''),
              phone: m.phone || (isSelf ? currentAdminDetails.phone : '') || '',
            };
          });

          const selfRow = adminRows.find(function (r) { return r.user_id === ctx.adminUserId; });
          if (selfRow) {
            currentAdminDetails = Object.assign({}, currentAdminDetails, selfRow);
            renderAccountCard();
          }
        } catch (err) {
          if (alive) {
            const raw = err instanceof Error ? err.message : 'Unable to load administrator team.';
            teamError = /42501|permission denied|row-level security/i.test(raw)
              ? 'Your Supabase RLS policy does not allow reading the administrator team from this browser session.'
              : raw;
          }
        } finally {
          if (alive) {
            teamLoading = false;
            renderTeamSection();
          }
        }
      }

      async function handleAddAdmin(e) {
        e.preventDefault();
        if (!selectedNewUid || addingAdmin) return;
        addingAdmin = true;
        renderTeamSection();
        try {
          const { error } = await DW.sb
            .from('daily_word_admins')
            .upsert(
              {
                user_id: selectedNewUid,
                role: selectedNewRole,
                active: true,
              },
              { onConflict: 'user_id' }
            );
          if (error) {
            const msg = `${error.code || ''} ${error.message || ''}`;
            if (/42501|permission denied|row-level security/i.test(msg)) {
              notify(
                'Database RLS policy blocked adding an administrator. Update public.daily_word_admins super_admin policies in Supabase.',
                true
              );
              return;
            }
            throw error;
          }
          selectedNewUid = '';
          memberSearch = '';
          notify('Administrator added.');
          await loadTeam();
        } catch (err) {
          notify(err instanceof Error ? err.message : 'Unable to add administrator.', true);
        } finally {
          if (alive) {
            addingAdmin = false;
            renderTeamSection();
          }
        }
      }

      async function handleUpdateAdmin(row, patch, successMessage) {
        if (!row || row.user_id === ctx.adminUserId) return;
        busyUid = row.user_id;
        renderTeamSection();
        try {
          const { error } = await DW.sb
            .from('daily_word_admins')
            .update(patch)
            .eq('user_id', row.user_id);
          if (error) {
            const msg = `${error.code || ''} ${error.message || ''}`;
            if (/42501|permission denied|row-level security/i.test(msg)) {
              notify('Database RLS policy blocked updating this administrator.', true);
              return;
            }
            throw error;
          }
          notify(successMessage);
          await loadTeam();
        } catch (err) {
          notify(err instanceof Error ? err.message : 'Unable to update administrator.', true);
        } finally {
          if (alive) {
            busyUid = '';
            renderTeamSection();
          }
        }
      }

      function handleRemoveAdmin(row) {
        if (!row || row.user_id === ctx.adminUserId) return;
        const label = row.full_name || row.username || row.email || row.user_id;
        const doDelete = async function () {
          busyUid = row.user_id;
          renderTeamSection();
          try {
            const { error } = await DW.sb
              .from('daily_word_admins')
              .delete()
              .eq('user_id', row.user_id);
            if (error) {
              const msg = `${error.code || ''} ${error.message || ''}`;
              if (/42501|permission denied|row-level security/i.test(msg)) {
                notify('Database RLS policy blocked removing this administrator.', true);
                return;
              }
              throw error;
            }
            notify(`Removed ${label} from administrators.`);
            await loadTeam();
          } catch (err) {
            notify(err instanceof Error ? err.message : 'Unable to remove administrator.', true);
          } finally {
            if (alive) {
              busyUid = '';
              renderTeamSection();
            }
          }
        };

        if (typeof ctx.onAskConfirm === 'function') {
          ctx.onAskConfirm({
            title: 'Remove administrator?',
            message: `Revoke administrator access for ${label}? Their regular member account will stay intact.`,
            acceptLabel: 'Remove admin',
            tone: 'danger',
            onConfirm: doDelete,
          });
        } else {
          doDelete();
        }
      }

      function renderAccountCard() {
        const host = document.getElementById('dw-set-account-card');
        if (!host) return;
        const info = currentAdminDetails;
        const roleLabel = formatRoleLabel(info.role);
        const displayName = info.full_name || info.username || info.email || 'Administrator';

        host.innerHTML = `
          <div class="flex flex-wrap items-start justify-between gap-3 border-b border-[#F1E7DF] pb-4 dark:border-[#23262F]">
            <div class="flex items-start gap-3">
              <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FDF0E7] text-[#E86324] dark:bg-[#EA6A2C]/15 dark:text-[#FB923C]">
                ${DW.icon('shield-check', 'h-5 w-5')}
              </span>
              <div>
                <div class="flex flex-wrap items-center gap-2">
                  <h2 class="font-display text-lg font-bold text-[#542407] dark:text-[#F4F5F7]">
                    Administrator account
                  </h2>
                  ${renderActiveBadge(info.active)}
                </div>
                <p class="mt-1 text-sm text-[#756358] dark:text-[#9CA3AF]">
                  ${accountLoading ? 'Loading administrator details…' : DW.escapeHtml(`${displayName} · Signed in with ${roleLabel} access`)}
                </p>
              </div>
            </div>
            <span class="inline-flex items-center rounded-lg px-2.5 py-1 text-xs font-semibold ${
              info.role === 'super_admin'
                ? 'bg-[#FDF0E7] text-[#8B3A0E] dark:bg-[#EA6A2C]/15 dark:text-[#FB923C]'
                : 'bg-[#F3ECE7] text-[#542407] dark:bg-[#1F2229] dark:text-[#E2E4E9]'
            }">
              ${DW.escapeHtml(roleLabel)}
            </span>
          </div>

          <div class="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div class="rounded-xl bg-[#FAF6F3] p-3.5 dark:bg-[#101115] sm:p-4">
              <p class="text-xs font-medium text-[#756358] dark:text-[#9CA3AF]">Full name</p>
              <p class="mt-1 truncate font-display text-sm font-bold text-[#23150E] dark:text-[#F4F5F7]">
                ${DW.escapeHtml(info.full_name || '—')}
              </p>
            </div>

            <div class="rounded-xl bg-[#FAF6F3] p-3.5 dark:bg-[#101115] sm:p-4">
              <p class="text-xs font-medium text-[#756358] dark:text-[#9CA3AF]">Username</p>
              <p class="mt-1 truncate font-display text-sm font-bold text-[#23150E] dark:text-[#F4F5F7]">
                ${info.username ? `@${DW.escapeHtml(info.username)}` : '—'}
              </p>
            </div>

            <div class="rounded-xl bg-[#FAF6F3] p-3.5 dark:bg-[#101115] sm:p-4">
              <p class="text-xs font-medium text-[#756358] dark:text-[#9CA3AF]">Account email</p>
              <p class="mt-1 break-all font-display text-sm font-bold text-[#23150E] dark:text-[#F4F5F7]">
                ${DW.escapeHtml(info.email || ctx.adminEmail || '—')}
              </p>
            </div>

            <div class="rounded-xl bg-[#FAF6F3] p-3.5 dark:bg-[#101115] sm:p-4">
              <p class="text-xs font-medium text-[#756358] dark:text-[#9CA3AF]">Role</p>
              <p class="mt-1 font-display text-sm font-bold text-[#8B3A0E] dark:text-[#FB923C]">
                ${DW.escapeHtml(roleLabel)}
              </p>
            </div>

            <div class="rounded-xl bg-[#FAF6F3] p-3.5 dark:bg-[#101115] sm:p-4">
              <p class="text-xs font-medium text-[#756358] dark:text-[#9CA3AF]">Account status</p>
              <div class="mt-1.5">${renderActiveBadge(info.active)}</div>
            </div>

            <div class="rounded-xl bg-[#FAF6F3] p-3.5 dark:bg-[#101115] sm:p-4">
              <p class="text-xs font-medium text-[#756358] dark:text-[#9CA3AF]">Last sign-in</p>
              <p class="mt-1 text-xs font-semibold tabular-nums text-[#23150E] dark:text-[#F4F5F7]">
                ${info.last_sign_in_at ? DW.escapeHtml(DW.formatAttemptTime(info.last_sign_in_at) || DW.formatShortDate(info.last_sign_in_at)) : 'Current session'}
              </p>
            </div>
          </div>

          <div class="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#F1E7DF] pt-4 dark:border-[#23262F]">
            <p class="font-mono text-[11px] text-[#756358] dark:text-[#9CA3AF]">
              ID: ${DW.escapeHtml(info.user_id || '—')}${info.created_at ? ` · Added ${DW.escapeHtml(DW.formatShortDate(info.created_at))}` : ''}
            </p>
            <button
              type="button"
              id="dw-set-signout"
              class="inline-flex h-10 items-center gap-2 rounded-xl bg-[#B91C1C] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#991B1B] dark:bg-[#DC2626] dark:hover:bg-[#B91C1C]"
            >
              ${DW.icon('log-out', 'h-4 w-4')}
              <span>Sign out</span>
            </button>
          </div>
        `;
        DW.renderIcons();
        const signoutBtn = document.getElementById('dw-set-signout');
        if (signoutBtn) signoutBtn.addEventListener('click', ctx.onSignOut);
      }

      function renderTeamSection() {
        const host = document.getElementById('dw-set-team-wrap');
        if (!host) return;
        if (!isSuperAdmin()) {
          host.innerHTML = '';
          return;
        }

        const filteredOptions = getFilteredMemberOptions();
        if (selectedNewUid && !filteredOptions.some(function (m) { return m.id === selectedNewUid; })) {
          selectedNewUid = '';
        }

        host.innerHTML = `
          <section class="rounded-2xl border border-[#EAE0D8] bg-white p-5 dark:border-[#262932] dark:bg-[#16181D] sm:p-6">
            <div class="flex flex-wrap items-start justify-between gap-3 border-b border-[#F1E7DF] pb-4 dark:border-[#23262F]">
              <div class="flex items-start gap-3">
                <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FDF0E7] text-[#E86324] dark:bg-[#EA6A2C]/15 dark:text-[#FB923C]">
                  ${DW.icon('user-cog', 'h-5 w-5')}
                </span>
                <div>
                  <h2 class="font-display text-base font-bold text-[#542407] dark:text-[#F4F5F7] sm:text-lg">
                    Administrator team
                  </h2>
                  <p class="mt-0.5 text-xs text-[#756358] dark:text-[#9CA3AF] sm:text-sm">
                    View full administrator details, add Admin or Super Admin accounts, or pause access.
                  </p>
                </div>
              </div>
              <button
                type="button"
                id="dw-set-team-refresh"
                class="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 text-xs font-semibold text-[#23150E] hover:bg-[#F3ECE7] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36]"
              >
                ${DW.icon('refresh-cw', 'h-3.5 w-3.5')}
                <span>Refresh</span>
              </button>
            </div>

            <form id="dw-set-team-add-form" class="mt-4 rounded-xl border border-[#EFE5DD] bg-[#FAF6F3]/60 p-3.5 dark:border-[#262932] dark:bg-[#101115]/70 sm:p-4">
              <p class="text-xs font-bold uppercase tracking-wider text-[#542407] dark:text-[#F4F5F7]">Add administrator</p>
              <div class="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                <label class="space-y-1 sm:col-span-4">
                  <span class="text-[11px] font-semibold text-[#23150E] dark:text-[#E5E7EB]">Find member</span>
                  <input
                    type="search"
                    id="dw-set-member-search"
                    value="${DW.escapeHtml(memberSearch)}"
                    placeholder="Filter by name, @username, email"
                    class="h-9 w-full rounded-xl border border-[#E7DCD4] bg-white px-3 text-xs text-[#23150E] placeholder-[#9A897E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:placeholder-[#6B7280] dark:focus:border-[#FB923C]"
                  />
                </label>

                <label class="space-y-1 sm:col-span-5">
                  <span class="text-[11px] font-semibold text-[#23150E] dark:text-[#E5E7EB]">Member account</span>
                  <select
                    id="dw-set-member-select"
                    class="h-9 w-full rounded-xl border border-[#E7DCD4] bg-white px-3 text-xs text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:focus:border-[#FB923C]"
                  >
                    <option value="">${filteredOptions.length ? 'Select a registered member…' : 'No matching members available'}</option>
                    ${filteredOptions
                      .slice(0, 150)
                      .map(function (m) {
                        return `<option value="${DW.escapeHtml(m.id)}" ${m.id === selectedNewUid ? 'selected' : ''}>${DW.escapeHtml(memberLabel(m))}</option>`;
                      })
                      .join('')}
                  </select>
                </label>

                <label class="space-y-1 sm:col-span-3">
                  <span class="text-[11px] font-semibold text-[#23150E] dark:text-[#E5E7EB]">Role</span>
                  <select
                    id="dw-set-member-role"
                    class="h-9 w-full rounded-xl border border-[#E7DCD4] bg-white px-3 text-xs text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:focus:border-[#FB923C]"
                  >
                    <option value="admin" ${selectedNewRole === 'admin' ? 'selected' : ''}>Admin</option>
                    <option value="super_admin" ${selectedNewRole === 'super_admin' ? 'selected' : ''}>Super Admin</option>
                  </select>
                </label>
              </div>
              <div class="mt-3 flex justify-end">
                <button
                  type="submit"
                  id="dw-set-team-add-btn"
                  ${!selectedNewUid || addingAdmin ? 'disabled' : ''}
                  class="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#8B3A0E] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#702D09] disabled:opacity-45 dark:bg-[#EA6A2C] dark:hover:bg-[#F27B40]"
                >
                  ${DW.icon('user-plus', 'h-3.5 w-3.5')}
                  <span>${addingAdmin ? 'Adding…' : 'Grant admin access'}</span>
                </button>
              </div>
            </form>

            <div class="mt-4 space-y-2.5">
              ${
                teamLoading
                  ? `<p class="rounded-xl border border-[#EFE5DD] px-4 py-6 text-center text-xs text-[#756358] dark:border-[#262932] dark:text-[#9CA3AF]">Loading administrators…</p>`
                  : teamError
                    ? `<p class="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs text-[#B91C1C] dark:border-[#EF4444]/30 dark:bg-[#EF4444]/12 dark:text-[#FCA5A5]">${DW.escapeHtml(teamError)}</p>`
                    : adminRows.length === 0
                      ? `<p class="rounded-xl border border-[#EFE5DD] px-4 py-6 text-center text-xs text-[#756358] dark:border-[#262932] dark:text-[#9CA3AF]">No administrator records found.</p>`
                      : adminRows
                          .map(function (row) {
                            const isSelf = row.user_id === ctx.adminUserId;
                            const isBusy = busyUid === row.user_id;
                            const displayName = row.full_name || row.username || row.email || 'Administrator';
                            const nextRole = row.role === 'super_admin' ? 'admin' : 'super_admin';
                            return `
                              <div class="flex flex-col gap-3 rounded-xl border border-[#EFE5DD] bg-[#FAF6F3]/40 p-3.5 dark:border-[#262932] dark:bg-[#101115]/60 sm:flex-row sm:items-start sm:justify-between">
                                <div class="min-w-0 space-y-1.5">
                                  <div class="flex flex-wrap items-center gap-1.5">
                                    <p class="truncate text-sm font-bold text-[#23150E] dark:text-[#F4F5F7]">
                                      ${DW.escapeHtml(displayName)}
                                    </p>
                                    <span class="rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                                      row.role === 'super_admin'
                                        ? 'bg-[#FDF0E7] text-[#8B3A0E] dark:bg-[#EA6A2C]/15 dark:text-[#FB923C]'
                                        : 'bg-[#F3ECE7] text-[#542407] dark:bg-[#1F2229] dark:text-[#E2E4E9]'
                                    }">
                                      ${DW.escapeHtml(formatRoleLabel(row.role))}
                                    </span>
                                    ${renderActiveBadge(row.active)}
                                    ${
                                      isSelf
                                        ? `<span class="rounded-md border border-[#E7DCD4] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#756358] dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#9CA3AF]">You</span>`
                                        : ''
                                    }
                                  </div>
                                  <div class="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-[#756358] dark:text-[#9CA3AF]">
                                    ${row.username ? `<span>@${DW.escapeHtml(row.username)}</span>` : ''}
                                    <span class="break-all">${DW.escapeHtml(row.email || 'No email')}</span>
                                    ${row.phone ? `<span>${DW.escapeHtml(row.phone)}</span>` : ''}
                                  </div>
                                  <div class="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-[#756358] dark:text-[#9CA3AF]">
                                    <span>Added: <strong class="font-medium text-[#23150E] dark:text-[#E2E4E9]">${DW.escapeHtml(DW.formatShortDate(row.created_at))}</strong></span>
                                    <span>Last sign-in: <strong class="font-medium text-[#23150E] dark:text-[#E2E4E9]">${row.last_sign_in_at ? DW.escapeHtml(DW.formatAttemptTime(row.last_sign_in_at) || DW.formatShortDate(row.last_sign_in_at)) : '—'}</strong></span>
                                    <span class="font-mono">ID: ${DW.escapeHtml(row.user_id)}</span>
                                  </div>
                                </div>

                                <div class="flex shrink-0 flex-wrap items-center gap-1.5">
                                  <button
                                    type="button"
                                    data-action="role"
                                    data-uid="${DW.escapeHtml(row.user_id)}"
                                    ${isSelf || isBusy ? 'disabled' : ''}
                                    title="${isSelf ? 'You cannot change your own role here' : ''}"
                                    class="dw-admin-team-btn inline-flex h-8 items-center gap-1 rounded-lg border border-[#E7DCD4] bg-white px-2.5 text-xs font-semibold text-[#23150E] hover:bg-[#FAF6F3] disabled:opacity-45 dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36]"
                                  >
                                    <span>Make ${nextRole === 'super_admin' ? 'Super Admin' : 'Admin'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    data-action="toggle"
                                    data-uid="${DW.escapeHtml(row.user_id)}"
                                    ${isSelf || isBusy ? 'disabled' : ''}
                                    title="${isSelf ? 'You cannot deactivate your own account' : ''}"
                                    class="dw-admin-team-btn inline-flex h-8 items-center gap-1 rounded-lg border border-[#E7DCD4] bg-white px-2.5 text-xs font-semibold text-[#23150E] hover:bg-[#FAF6F3] disabled:opacity-45 dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36]"
                                  >
                                    <span>${row.active ? 'Deactivate' : 'Activate'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    data-action="remove"
                                    data-uid="${DW.escapeHtml(row.user_id)}"
                                    ${isSelf || isBusy ? 'disabled' : ''}
                                    title="${isSelf ? 'You cannot remove your own administrator access' : ''}"
                                    class="dw-admin-team-btn inline-flex h-8 items-center gap-1 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-2.5 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEE2E2] disabled:opacity-45 dark:border-[#EF4444]/30 dark:bg-[#EF4444]/12 dark:text-[#FCA5A5] dark:hover:bg-[#EF4444]/20"
                                  >
                                    ${DW.icon('trash-2', 'h-3.5 w-3.5')}
                                    <span>Remove</span>
                                  </button>
                                </div>
                              </div>
                            `;
                          })
                          .join('')
              }
            </div>
          </section>
        `;
        DW.renderIcons();

        const refreshBtn = document.getElementById('dw-set-team-refresh');
        if (refreshBtn) refreshBtn.addEventListener('click', loadTeam);

        const searchEl = document.getElementById('dw-set-member-search');
        const selectEl = document.getElementById('dw-set-member-select');
        const roleEl = document.getElementById('dw-set-member-role');
        const addBtn = document.getElementById('dw-set-team-add-btn');
        const addForm = document.getElementById('dw-set-team-add-form');

        if (searchEl) {
          searchEl.addEventListener('input', function (e) {
            memberSearch = e.target.value;
            const opts = getFilteredMemberOptions();
            if (selectEl) {
              selectEl.innerHTML =
                `<option value="">${opts.length ? 'Select a registered member…' : 'No matching members available'}</option>` +
                opts
                  .slice(0, 150)
                  .map(function (m) {
                    return `<option value="${DW.escapeHtml(m.id)}" ${m.id === selectedNewUid ? 'selected' : ''}>${DW.escapeHtml(memberLabel(m))}</option>`;
                  })
                  .join('');
              if (selectedNewUid && !opts.some(function (m) { return m.id === selectedNewUid; })) {
                selectedNewUid = '';
              }
              if (addBtn) addBtn.disabled = !selectedNewUid || addingAdmin;
            }
          });
        }
        if (selectEl) {
          selectEl.addEventListener('change', function (e) {
            selectedNewUid = e.target.value;
            if (addBtn) addBtn.disabled = !selectedNewUid || addingAdmin;
          });
        }
        if (roleEl) {
          roleEl.addEventListener('change', function (e) {
            selectedNewRole = e.target.value === 'super_admin' ? 'super_admin' : 'admin';
          });
        }
        if (addForm) {
          addForm.addEventListener('submit', handleAddAdmin);
        }

        host.querySelectorAll('.dw-admin-team-btn').forEach(function (btn) {
          btn.addEventListener('click', function () {
            const action = btn.getAttribute('data-action');
            const uid = btn.getAttribute('data-uid');
            const row = adminRows.find(function (r) { return r.user_id === uid; });
            if (!row || row.user_id === ctx.adminUserId) return;
            if (action === 'role') {
              const nextRole = row.role === 'super_admin' ? 'admin' : 'super_admin';
              handleUpdateAdmin(row, { role: nextRole }, `Updated role to ${nextRole === 'super_admin' ? 'Super Admin' : 'Admin'}.`);
            } else if (action === 'toggle') {
              handleUpdateAdmin(row, { active: !row.active }, row.active ? 'Administrator deactivated.' : 'Administrator activated.');
            } else if (action === 'remove') {
              handleRemoveAdmin(row);
            }
          });
        });
      }

      function render() {
        container.innerHTML = `
          <div class="max-w-4xl space-y-5">
            <section id="dw-set-account-card" class="rounded-2xl border border-[#EAE0D8] bg-white p-5 dark:border-[#262932] dark:bg-[#16181D] sm:p-6"></section>
            <div id="dw-set-team-wrap"></div>
          </div>
        `;
        renderAccountCard();
        renderTeamSection();
      }

      render();
      loadCurrentAdminDetails();
      if (isSuperAdmin()) {
        loadTeam();
      }

      return {
        update: render,
        unmount: function () {
          alive = false;
        },
      };
    },
  };
})(window);
