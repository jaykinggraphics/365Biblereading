(function (global) {
  const DW = (global.DW = global.DW || {});
  DW.Pages = DW.Pages || {};

  const AVATAR_BUCKET = 'profile-pictures';
  const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
  const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

  function makeTempPassword() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%';
    let out = 'Dw!';
    for (let i = 0; i < 11; i++) {
      out += chars[Math.floor(Math.random() * chars.length)];
    }
    return out;
  }

  DW.Pages.AdminSettingsPage = {
    mount: function (container, ctx) {
      let alive = true;

      // Signed-in admin profile state
      const initialProfile =
        (typeof ctx.getAdminProfile === 'function' && ctx.getAdminProfile()) || {};
      let myFullName = String(initialProfile.fullName || '').trim();
      let myUsername = String(initialProfile.username || '').trim();
      let myAvatarUrl = String(initialProfile.avatarUrl || '').trim();
      let myCreatedAt = '';
      let myProfileLoaded = Boolean(myFullName || myAvatarUrl);
      let savingProfile = false;
      let pendingPhotoFile = null;
      let pendingPhotoPreviewUrl = '';
      let removePhotoRequested = false;

      // Change password state
      let passwordPanelOpen = false;
      let newPassword = '';
      let confirmPassword = '';
      let showNewPassword = false;
      let savingPassword = false;

      // Team state
      let teamLoading = true;
      let teamError = '';
      let adminRows = [];
      let memberOptions = [];
      let teamSearch = '';
      let teamRoleFilter = 'all';

      // Bottom "Add administrator" state
      let addMode = 'existing'; // 'existing' | 'new'
      let memberSearch = '';
      let selectedNewUid = '';
      let selectedNewRole = 'admin';
      let newAdminFullName = '';
      let newAdminEmail = '';
      let newAdminUsername = '';
      let newAdminPassword = makeTempPassword();
      let showNewAdminPw = true;
      let newAdminRole = 'admin';
      let addingAdmin = false;
      let lastCreatedAdminInfo = null;

      // Selected team member modal + photo preview lightbox
      let selectedAdminUid = '';
      let busyUid = '';
      let photoPreview = null; // { url, title, subtitle }

      function isSuperAdmin() {
        return ctx.adminRole === 'super_admin';
      }

      function notify(msg, isError) {
        if (typeof ctx.onNotice === 'function') {
          ctx.onNotice(msg, Boolean(isError));
        }
      }

      function revokePendingPreview() {
        if (pendingPhotoPreviewUrl) {
          try {
            URL.revokeObjectURL(pendingPhotoPreviewUrl);
          } catch {
            // ignore
          }
          pendingPhotoPreviewUrl = '';
        }
      }

      function getInitials(name, email) {
        const cleanName = String(name || '').trim();
        if (cleanName) {
          const parts = cleanName.split(/\s+/).filter(Boolean);
          if (parts.length >= 2) {
            return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
          }
          return cleanName.slice(0, 2).toUpperCase();
        }
        const cleanEmail = String(email || '').trim();
        return cleanEmail ? cleanEmail.slice(0, 2).toUpperCase() : 'AD';
      }

      function renderAvatarHtml(url, name, email, sizeClasses, extraAttrs) {
        const initials = getInitials(name, email);
        const altText = name || email || 'Administrator';
        const attrs = extraAttrs || '';
        return `
          <span ${attrs} class="relative inline-flex ${sizeClasses} shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#8B3A0E] font-display font-bold text-white dark:bg-[#EA6A2C]">
            <span class="pointer-events-none select-none">${DW.escapeHtml(initials)}</span>
            ${
              url
                ? `<img src="${DW.escapeHtml(url)}" alt="${DW.escapeHtml(altText)}" class="absolute inset-0 h-full w-full object-cover" onerror="this.style.display='none'" />`
                : ''
            }
          </span>
        `;
      }

      function openPhotoPreviewModal(url, title, subtitle) {
        if (!url) return;
        photoPreview = {
          url: url,
          title: title || 'Profile picture',
          subtitle: subtitle || '',
        };
        renderOverlayModals();
      }

      function closePhotoPreviewModal() {
        if (!photoPreview) return;
        photoPreview = null;
        renderOverlayModals();
      }

      function openAdminDetailModal(uid) {
        if (!uid || !isSuperAdmin()) return;
        selectedAdminUid = uid;
        renderOverlayModals();
      }

      function closeAdminDetailModal() {
        if (!selectedAdminUid) return;
        selectedAdminUid = '';
        renderOverlayModals();
      }

      function onWindowKeyDown(e) {
        if (e.key !== 'Escape') return;
        if (document.getElementById('dw-confirm-backdrop')) return;
        if (photoPreview) {
          closePhotoPreviewModal();
          return;
        }
        if (selectedAdminUid) {
          closeAdminDetailModal();
        }
      }
      window.addEventListener('keydown', onWindowKeyDown);

      function getOtherAdminRows() {
        return adminRows.filter(function (row) {
          return row.user_id !== ctx.adminUserId;
        });
      }

      function getFilteredOtherAdmins() {
        const q = teamSearch.trim().toLowerCase();
        return getOtherAdminRows().filter(function (row) {
          if (teamRoleFilter === 'super_admin' && row.role !== 'super_admin') return false;
          if (teamRoleFilter === 'admin' && row.role !== 'admin') return false;
          if (teamRoleFilter === 'inactive' && row.active) return false;
          if (!q) return true;
          const roleText = row.role === 'super_admin' ? 'super admin' : 'admin';
          const statusText = row.active ? 'active' : 'paused suspended inactive';
          return [row.full_name, row.username, row.email, roleText, statusText, row.user_id]
            .join(' ')
            .toLowerCase()
            .includes(q);
        });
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

      function memberLabel(m) {
        const name = m.full_name || m.username || m.email || m.id;
        const extras = [];
        if (m.username) extras.push(`@${m.username}`);
        if (m.email) extras.push(m.email);
        return extras.length ? `${name} (${extras.join(' · ')})` : name;
      }

      async function loadMyProfile() {
        try {
          const settled = await Promise.allSettled([
            DW.sb
              .from('profiles')
              .select('id,full_name,first_name,last_name,username,avatar_url')
              .eq('id', ctx.adminUserId)
              .maybeSingle(),
            DW.sb.auth.getUser(),
            DW.sb
              .from('daily_word_admins')
              .select('created_at')
              .eq('user_id', ctx.adminUserId)
              .maybeSingle(),
          ]);
          if (!alive) return;

          const profileRec =
            settled[0].status === 'fulfilled' && !settled[0].value.error ? settled[0].value.data : null;
          const authUser =
            settled[1].status === 'fulfilled' &&
            settled[1].value &&
            settled[1].value.data &&
            settled[1].value.data.user
              ? settled[1].value.data.user
              : null;
          const adminRec =
            settled[2].status === 'fulfilled' && !settled[2].value.error ? settled[2].value.data : null;

          const meta = (authUser && authUser.user_metadata) || {};
          const resolvedName = String(
            (profileRec && (profileRec.full_name || [profileRec.first_name, profileRec.last_name].filter(Boolean).join(' '))) ||
              meta.full_name ||
              meta.fullName ||
              [meta.first_name, meta.last_name].filter(Boolean).join(' ') ||
              meta.name ||
              myFullName ||
              ''
          ).trim();
          const resolvedUsername = String(
            (profileRec && profileRec.username) || meta.username || meta.user_name || myUsername || ''
          ).trim();
          const resolvedAvatar = String(
            (profileRec && profileRec.avatar_url) || meta.avatar_url || myAvatarUrl || ''
          ).trim();

          myFullName = resolvedName;
          myUsername = resolvedUsername;
          myAvatarUrl = resolvedAvatar;
          myCreatedAt = (adminRec && adminRec.created_at) || '';
          myProfileLoaded = true;

          if (typeof ctx.onProfileUpdated === 'function') {
            ctx.onProfileUpdated({
              fullName: myFullName,
              username: myUsername,
              avatarUrl: myAvatarUrl,
            });
          }
          renderProfileSection();
        } catch {
          myProfileLoaded = true;
          if (alive) renderProfileSection();
        }
      }

      async function handleSaveProfile(e) {
        e.preventDefault();
        if (savingProfile) return;

        const cleanName = myFullName.trim();
        if (!cleanName) {
          notify('Please enter your full name.', true);
          return;
        }

        savingProfile = true;
        renderProfileSection();

        try {
          let nextAvatarUrl = removePhotoRequested ? '' : myAvatarUrl;

          if (pendingPhotoFile) {
            const safeExt = (pendingPhotoFile.name.split('.').pop() || 'jpg')
              .toLowerCase()
              .replace(/[^a-z0-9]/g, '') || 'jpg';
            const path = `${ctx.adminUserId}/admin-avatar-${Date.now()}.${safeExt}`;
            const { error: uploadErr } = await DW.sb.storage
              .from(AVATAR_BUCKET)
              .upload(path, pendingPhotoFile, {
                cacheControl: '3600',
                contentType: pendingPhotoFile.type || 'image/jpeg',
                upsert: true,
              });
            if (uploadErr) throw uploadErr;

            const { data: pub } = DW.sb.storage.from(AVATAR_BUCKET).getPublicUrl(path);
            nextAvatarUrl = String((pub && pub.publicUrl) || '').trim();
          }

          const nameParts = cleanName.split(/\s+/).filter(Boolean);
          const firstName = nameParts[0] || cleanName;
          const lastName = nameParts.slice(1).join(' ');
          const nowIso = new Date().toISOString();

          const { error: profErr } = await DW.sb.from('profiles').upsert(
            {
              id: ctx.adminUserId,
              full_name: cleanName,
              first_name: firstName,
              last_name: lastName || null,
              avatar_url: nextAvatarUrl || null,
              updated_at: nowIso,
            },
            { onConflict: 'id' }
          );
          if (profErr) throw profErr;

          const { error: authErr } = await DW.sb.auth.updateUser({
            data: {
              full_name: cleanName,
              first_name: firstName,
              last_name: lastName,
              avatar_url: nextAvatarUrl || null,
            },
          });
          if (authErr) throw authErr;

          revokePendingPreview();
          pendingPhotoFile = null;
          removePhotoRequested = false;
          myFullName = cleanName;
          myAvatarUrl = nextAvatarUrl;

          const selfRow = adminRows.find(function (r) { return r.user_id === ctx.adminUserId; });
          if (selfRow) {
            selfRow.full_name = myFullName;
            selfRow.avatar_url = myAvatarUrl;
          }

          if (typeof ctx.onProfileUpdated === 'function') {
            ctx.onProfileUpdated({
              fullName: myFullName,
              username: myUsername,
              avatarUrl: myAvatarUrl,
            });
          }

          notify('Your administrator profile has been saved.');
          renderProfileSection();
          renderTeamSection();
        } catch (err) {
          notify(
            DW.friendlyError(err, 'Could not save your administrator profile right now. Please try again.'),
            true
          );
        } finally {
          if (alive) {
            savingProfile = false;
            renderProfileSection();
          }
        }
      }

      async function handleUpdatePassword(e) {
        e.preventDefault();
        if (savingPassword) return;

        if (!newPassword || newPassword.length < 8) {
          notify('Use a password of at least 8 characters.', true);
          return;
        }
        if (newPassword !== confirmPassword) {
          notify('The two passwords do not match.', true);
          return;
        }

        savingPassword = true;
        renderProfileSection();

        try {
          const { error } = await DW.sb.auth.updateUser({ password: newPassword });
          if (error) throw error;
          newPassword = '';
          confirmPassword = '';
          passwordPanelOpen = false;
          showNewPassword = false;
          notify('Your password has been updated.');
        } catch (err) {
          notify(
            DW.friendlyError(err, 'Unable to update your password right now. Please try again.'),
            true
          );
        } finally {
          if (alive) {
            savingPassword = false;
            renderProfileSection();
          }
        }
      }

      async function loadTeam() {
        teamLoading = true;
        teamError = '';
        renderTeamSection();

        try {
          const settled = await Promise.allSettled([
            DW.sb
              .from('daily_word_admins')
              .select('user_id,role,active,created_at')
              .order('created_at', { ascending: true }),
            DW.sb.from('profiles').select('id,full_name,first_name,last_name,username,avatar_url'),
            DW.adminFetch('list_users'),
          ]);
          if (!alive) return;

          const adminsRes = settled[0].status === 'fulfilled' ? settled[0].value : null;
          if (!adminsRes) {
            throw settled[0].reason || new Error('Unable to load administrator directory.');
          }
          if (adminsRes.error) throw adminsRes.error;

          const profilesRes = settled[1].status === 'fulfilled' ? settled[1].value : null;
          const profiles =
            profilesRes && !profilesRes.error && Array.isArray(profilesRes.data)
              ? profilesRes.data
              : [];

          const usersPayload = settled[2].status === 'fulfilled' ? settled[2].value : null;
          const users =
            usersPayload && Array.isArray(usersPayload.users) ? usersPayload.users : [];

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
              full_name: String(
                p.full_name ||
                  [p.first_name, p.last_name].filter(Boolean).join(' ') ||
                  meta.full_name ||
                  meta.fullName ||
                  meta.name ||
                  ''
              ).trim(),
              username: String(p.username || meta.username || meta.user_name || '').trim(),
              email: String(u.email || '').trim(),
              avatar_url: String(p.avatar_url || meta.avatar_url || '').trim(),
              last_sign_in_at: u.last_sign_in_at || '',
            });
          });

          profiles.forEach(function (p) {
            if (!p.id || seenIds.has(p.id)) return;
            seenIds.add(p.id);
            const u = authUserById.get(p.id) || {};
            const meta = u.user_metadata || {};
            mergedMembers.push({
              id: p.id,
              full_name: String(
                p.full_name ||
                  [p.first_name, p.last_name].filter(Boolean).join(' ') ||
                  meta.full_name ||
                  ''
              ).trim(),
              username: String(p.username || meta.username || '').trim(),
              email: String(u.email || '').trim(),
              avatar_url: String(p.avatar_url || meta.avatar_url || '').trim(),
              last_sign_in_at: u.last_sign_in_at || '',
            });
          });

          mergedMembers.sort(function (a, b) {
            return (a.full_name || a.username || a.email || '').localeCompare(
              b.full_name || b.username || b.email || ''
            );
          });
          memberOptions = mergedMembers;

          const adminsData = Array.isArray(adminsRes.data) ? adminsRes.data : [];
          adminRows = adminsData.map(function (row) {
            const p = profileById.get(row.user_id) || {};
            const u = authUserById.get(row.user_id) || {};
            const meta = u.user_metadata || {};
            const isSelf = row.user_id === ctx.adminUserId;
            return {
              user_id: row.user_id,
              role: row.role === 'super_admin' ? 'super_admin' : 'admin',
              active: Boolean(row.active),
              created_at: row.created_at || '',
              full_name: String(
                p.full_name ||
                  [p.first_name, p.last_name].filter(Boolean).join(' ') ||
                  meta.full_name ||
                  meta.fullName ||
                  meta.name ||
                  (isSelf ? myFullName : '') ||
                  ''
              ).trim(),
              username: String(
                p.username || meta.username || meta.user_name || (isSelf ? myUsername : '') || ''
              ).trim(),
              email: String(u.email || (isSelf ? ctx.adminEmail : '') || '').trim(),
              avatar_url: String(
                p.avatar_url || meta.avatar_url || (isSelf ? myAvatarUrl : '') || ''
              ).trim(),
              last_sign_in_at: u.last_sign_in_at || '',
            };
          });

          if (selectedAdminUid && !adminRows.some(function (r) { return r.user_id === selectedAdminUid; })) {
            selectedAdminUid = '';
          }
        } catch (err) {
          if (!alive) return;
          teamError = DW.friendlyError(err, 'Unable to load the administration team right now.');
        } finally {
          if (alive) {
            teamLoading = false;
            renderTeamSection();
            renderOverlayModals();
          }
        }
      }

      async function grantAdminToUser(uid, role, displayLabel) {
        const { error } = await DW.sb.from('daily_word_admins').upsert(
          {
            user_id: uid,
            role: role,
            active: true,
          },
          { onConflict: 'user_id' }
        );
        if (error) throw error;
        notify(
          `Granted ${role === 'super_admin' ? 'Super Admin' : 'Admin'} access to ${displayLabel}.`
        );
      }

      async function handleAddAdmin(e) {
        e.preventDefault();
        if (!isSuperAdmin() || addingAdmin) return;

        if (addMode === 'existing') {
          if (!selectedNewUid) {
            notify('Select a member account first.', true);
            return;
          }
          const targetMember = memberOptions.find(function (m) { return m.id === selectedNewUid; });
          const label = targetMember ? memberLabel(targetMember) : selectedNewUid;
          addingAdmin = true;
          lastCreatedAdminInfo = null;
          renderTeamSection();
          try {
            await grantAdminToUser(selectedNewUid, selectedNewRole, label);
            selectedNewUid = '';
            memberSearch = '';
            await loadTeam();
          } catch (err) {
            notify(DW.friendlyError(err, 'Unable to add administrator right now. Please try again.'), true);
          } finally {
            if (alive) {
              addingAdmin = false;
              renderTeamSection();
            }
          }
          return;
        }

        // addMode === 'new' (someone not currently registered as a member)
        const cleanName = newAdminFullName.trim();
        const cleanEmail = newAdminEmail.trim().toLowerCase();
        const cleanUsername = newAdminUsername
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9_.-]/g, '');
        const cleanPw = newAdminPassword;

        if (!cleanName) {
          notify('Enter the new administrator’s full name.', true);
          return;
        }
        if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
          notify('Enter a valid email address.', true);
          return;
        }
        if (!cleanPw || cleanPw.length < 8) {
          notify('Temporary password must be at least 8 characters.', true);
          return;
        }

        // Check if email already belongs to an existing admin or registered member
        const existingAdmin = adminRows.find(function (r) {
          return String(r.email || '').trim().toLowerCase() === cleanEmail;
        });
        if (existingAdmin) {
          notify('This email already belongs to an administrator on the team.', true);
          return;
        }

        const existingMember = memberOptions.find(function (m) {
          return String(m.email || '').trim().toLowerCase() === cleanEmail;
        });

        addingAdmin = true;
        lastCreatedAdminInfo = null;
        renderTeamSection();

        try {
          if (existingMember) {
            await grantAdminToUser(
              existingMember.id,
              newAdminRole,
              existingMember.full_name || existingMember.email
            );
            newAdminFullName = '';
            newAdminEmail = '';
            newAdminUsername = '';
            await loadTeam();
            return;
          }

          if (!global.supabase || typeof global.supabase.createClient !== 'function') {
            throw new Error('Account registration service is unavailable.');
          }

          // Isolated ephemeral client so current Super Admin session is never touched
          const ephemeralSb = global.supabase.createClient(DW.SUPABASE_URL, DW.SUPABASE_KEY, {
            auth: {
              persistSession: false,
              autoRefreshToken: false,
              detectSessionInUrl: false,
              storageKey: 'dailyword_ephemeral_admin_invite_v1',
            },
          });

          const nameParts = cleanName.split(/\s+/).filter(Boolean);
          const firstName = nameParts[0] || cleanName;
          const lastName = nameParts.slice(1).join(' ');
          const derivedUsername =
            cleanUsername ||
            cleanEmail
              .split('@')[0]
              .toLowerCase()
              .replace(/[^a-z0-9_]/g, '')
              .slice(0, 24);

          const { data: signUpData, error: signUpErr } = await ephemeralSb.auth.signUp({
            email: cleanEmail,
            password: cleanPw,
            options: {
              data: {
                full_name: cleanName,
                first_name: firstName,
                last_name: lastName,
                username: derivedUsername,
              },
            },
          });
          if (signUpErr) throw signUpErr;

          const createdUser = signUpData && signUpData.user;
          if (!createdUser || !createdUser.id) {
            throw new Error('Account creation did not return a user ID.');
          }
          if (Array.isArray(createdUser.identities) && createdUser.identities.length === 0) {
            notify(
              'An account with this email already exists. Refresh the page and select them under Existing member.',
              true
            );
            return;
          }

          const nowIso = new Date().toISOString();
          const { error: profileUpsertErr } = await DW.sb.from('profiles').upsert(
            {
              id: createdUser.id,
              full_name: cleanName,
              first_name: firstName,
              last_name: lastName || null,
              username: derivedUsername || null,
              updated_at: nowIso,
            },
            { onConflict: 'id' }
          );
          if (profileUpsertErr) {
            // Profiles trigger may still succeed or RLS may allow insert; continue to admin grant
          }

          await grantAdminToUser(createdUser.id, newAdminRole, cleanName);

          lastCreatedAdminInfo = {
            fullName: cleanName,
            email: cleanEmail,
            role: newAdminRole,
            password: cleanPw,
            needsEmailConfirm: !(signUpData && signUpData.session),
          };
          newAdminFullName = '';
          newAdminEmail = '';
          newAdminUsername = '';
          newAdminPassword = makeTempPassword();

          await loadTeam();
        } catch (err) {
          const raw = String((err && err.message) || '').toLowerCase();
          if (/already registered|already exists/.test(raw)) {
            notify(
              'This email already has an account. Refresh the list and add them from Existing member.',
              true
            );
          } else {
            notify(
              DW.friendlyError(err, 'Could not create and add administrator right now. Please try again.'),
              true
            );
          }
        } finally {
          if (alive) {
            addingAdmin = false;
            renderTeamSection();
          }
        }
      }

      async function performAdminUpdate(row, patch, successMessage) {
        if (!row || row.user_id === ctx.adminUserId || !isSuperAdmin()) return;
        busyUid = row.user_id;
        renderOverlayModals();
        renderTeamSection();
        try {
          const { error } = await DW.sb
            .from('daily_word_admins')
            .update(patch)
            .eq('user_id', row.user_id);
          if (error) throw error;
          notify(successMessage);
          await loadTeam();
        } catch (err) {
          notify(DW.friendlyError(err, 'Unable to update administrator right now. Please try again.'), true);
        } finally {
          if (alive) {
            busyUid = '';
            renderTeamSection();
            renderOverlayModals();
          }
        }
      }

      function handleChangeRole(row) {
        if (!row || row.user_id === ctx.adminUserId || !isSuperAdmin()) return;
        const nextRole = row.role === 'super_admin' ? 'admin' : 'super_admin';
        const nextLabel = nextRole === 'super_admin' ? 'Super Admin' : 'Admin';
        const name = row.full_name || row.username || row.email || 'this administrator';
        const doUpdate = function () {
          return performAdminUpdate(row, { role: nextRole }, `Updated ${name}'s position to ${nextLabel}.`);
        };
        if (typeof ctx.onAskConfirm === 'function') {
          ctx.onAskConfirm({
            title: `Change position to ${nextLabel}?`,
            message:
              nextRole === 'super_admin'
                ? `${name} will gain full Super Admin rights, including adding, promoting, pausing, or removing administrators.`
                : `${name} will move from Super Admin back to standard Admin and will no longer manage administrator team roles.`,
            acceptLabel: `Make ${nextLabel}`,
            onConfirm: doUpdate,
          });
        } else {
          doUpdate();
        }
      }

      function handleToggleActive(row) {
        if (!row || row.user_id === ctx.adminUserId || !isSuperAdmin()) return;
        const nextActive = !row.active;
        const name = row.full_name || row.username || row.email || 'this administrator';
        const doToggle = function () {
          return performAdminUpdate(
            row,
            { active: nextActive },
            nextActive ? `Reactivated ${name}.` : `Paused / suspended ${name}'s admin access.`
          );
        };
        if (!nextActive && typeof ctx.onAskConfirm === 'function') {
          ctx.onAskConfirm({
            title: 'Pause / suspend administrator?',
            message: `${name} will be suspended from signing into the Control Centre until reactivated.`,
            acceptLabel: 'Suspend admin',
            tone: 'danger',
            onConfirm: doToggle,
          });
        } else {
          doToggle();
        }
      }

      function handleResetAdminPassword(row) {
        if (!row || !isSuperAdmin()) return;
        if (!row.email) {
          notify('No email address is available for this administrator.', true);
          return;
        }
        const label = row.full_name || row.email;
        const doReset = async function () {
          busyUid = row.user_id;
          renderOverlayModals();
          renderTeamSection();
          try {
            await DW.adminFetch('reset_password', { user_id: row.user_id });
            notify(`Password reset email sent to ${label}.`);
          } catch (err) {
            notify(DW.friendlyError(err, 'Unable to send password reset right now.'), true);
          } finally {
            if (alive) {
              busyUid = '';
              renderOverlayModals();
              renderTeamSection();
            }
          }
        };
        if (typeof ctx.onAskConfirm === 'function') {
          ctx.onAskConfirm({
            title: 'Send password reset email?',
            message: `Send a password reset link to ${row.email}?`,
            acceptLabel: 'Send reset email',
            onConfirm: doReset,
          });
        } else {
          doReset();
        }
      }

      function handleRemoveAdmin(row) {
        if (!row || row.user_id === ctx.adminUserId || !isSuperAdmin()) return;
        const label = row.full_name || row.username || row.email || row.user_id;
        const doRevoke = async function () {
          busyUid = row.user_id;
          renderOverlayModals();
          renderTeamSection();
          try {
            const { error } = await DW.sb
              .from('daily_word_admins')
              .delete()
              .eq('user_id', row.user_id);
            if (error) throw error;
            if (selectedAdminUid === row.user_id) selectedAdminUid = '';
            notify(`Removed ${label} from administrators.`);
            await loadTeam();
          } catch (err) {
            notify(DW.friendlyError(err, 'Unable to remove administrator right now. Please try again.'), true);
          } finally {
            if (alive) {
              busyUid = '';
              renderOverlayModals();
              renderTeamSection();
            }
          }
        };

        if (typeof ctx.onAskConfirm === 'function') {
          ctx.onAskConfirm({
            title: 'Remove administrator access?',
            message: `Revoke administrator permissions for ${label}? Their regular Daily Word member account will stay intact.`,
            acceptLabel: 'Remove admin access',
            tone: 'danger',
            onConfirm: doRevoke,
          });
        } else {
          doRevoke();
        }
      }

      function handleDeleteUserCompletely(row) {
        if (!row || row.user_id === ctx.adminUserId || !isSuperAdmin()) return;
        const label = row.full_name || row.username || row.email || row.user_id;
        const doDelete = async function () {
          busyUid = row.user_id;
          renderOverlayModals();
          renderTeamSection();
          try {
            await DW.adminFetch('delete_user', { user_id: row.user_id });
            try {
              await DW.sb.from('daily_word_admins').delete().eq('user_id', row.user_id);
            } catch {
              // cascade may already remove row
            }
            if (selectedAdminUid === row.user_id) selectedAdminUid = '';
            notify(`Permanently deleted ${label}'s account.`);
            await loadTeam();
          } catch (err) {
            notify(DW.friendlyError(err, 'Unable to delete this account completely right now.'), true);
          } finally {
            if (alive) {
              busyUid = '';
              renderOverlayModals();
              renderTeamSection();
            }
          }
        };

        if (typeof ctx.onAskConfirm === 'function') {
          ctx.onAskConfirm({
            title: 'Delete administrator account permanently?',
            message: `This will completely delete ${label}'s account, login access, and associated records. This action cannot be undone.`,
            acceptLabel: 'Delete completely',
            tone: 'danger',
            onConfirm: doDelete,
          });
        } else {
          doDelete();
        }
      }

      function renderProfileSection() {
        const host = document.getElementById('dw-set-profile-wrap');
        if (!host || !alive) return;

        const roleLabel = isSuperAdmin() ? 'Super Admin' : 'Admin';
        const displayedAvatar = removePhotoRequested ? '' : pendingPhotoPreviewUrl || myAvatarUrl;
        const hasAvatar = Boolean(displayedAvatar);

        host.innerHTML = `
          <section class="rounded-2xl border border-[#EAE0D8] bg-white p-4 dark:border-[#262932] dark:bg-[#16181D] sm:p-6">
            <div class="flex flex-wrap items-start justify-between gap-3 border-b border-[#F1E7DF] pb-4 dark:border-[#23262F]">
              <div class="flex items-start gap-3">
                <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FDF0E7] text-[#E86324] dark:bg-[#EA6A2C]/15 dark:text-[#FB923C]">
                  ${DW.icon('shield-check', 'h-5 w-5')}
                </span>
                <div>
                  <h2 class="font-display text-base font-bold text-[#542407] dark:text-[#F4F5F7] sm:text-lg">
                    My administrator profile
                  </h2>
                  <p class="mt-0.5 text-xs text-[#756358] dark:text-[#9CA3AF] sm:text-sm">
                    Manage your profile picture, display name, password, and active session.
                  </p>
                </div>
              </div>
              ${
                myCreatedAt
                  ? `<span class="rounded-lg bg-[#FAF6F3] px-2.5 py-1 text-[11px] font-medium text-[#756358] dark:bg-[#1F2229] dark:text-[#9CA3AF]">
                       Admin since ${DW.escapeHtml(DW.formatShortDate(myCreatedAt))}
                     </span>`
                  : ''
              }
            </div>

            <form id="dw-set-profile-form" class="mt-4 space-y-4 sm:mt-5">
              <div class="flex flex-col gap-4 rounded-xl border border-[#EFE5DD] bg-[#FAF6F3]/60 p-3.5 dark:border-[#262932] dark:bg-[#101115]/70 sm:flex-row sm:items-center sm:justify-between sm:p-4">
                <div class="flex items-center gap-3.5">
                  <button
                    type="button"
                    id="dw-set-my-avatar-preview"
                    ${hasAvatar ? '' : 'disabled'}
                    title="${hasAvatar ? 'Tap to preview profile picture' : 'No profile picture uploaded yet'}"
                    aria-label="${hasAvatar ? 'Preview profile picture' : 'Administrator avatar'}"
                    class="group relative shrink-0 rounded-full focus:outline-none ${hasAvatar ? 'cursor-pointer' : 'cursor-default'}"
                  >
                    ${renderAvatarHtml(
                      displayedAvatar,
                      myFullName,
                      ctx.adminEmail,
                      'h-16 w-16 text-lg ring-2 ring-[#E7DCD4] dark:ring-[#2F333E] sm:h-[72px] sm:w-[72px]'
                    )}
                    ${
                      hasAvatar
                        ? `<span class="pointer-events-none absolute inset-0 flex items-center justify-center rounded-full bg-black/40 text-white opacity-0 transition-opacity group-hover:opacity-100">
                             ${DW.icon('zoom-in', 'h-5 w-5')}
                           </span>`
                        : ''
                    }
                  </button>
                  <div class="min-w-0">
                    <div class="flex flex-wrap items-center gap-1.5">
                      <p class="truncate font-display text-sm font-bold text-[#23150E] dark:text-[#F4F5F7] sm:text-base">
                        ${DW.escapeHtml(myFullName || ctx.adminEmail || 'Administrator')}
                      </p>
                      <span class="rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                        isSuperAdmin()
                          ? 'bg-[#FDF0E7] text-[#8B3A0E] dark:bg-[#EA6A2C]/15 dark:text-[#FB923C]'
                          : 'bg-[#F3ECE7] text-[#542407] dark:bg-[#1F2229] dark:text-[#E2E4E9]'
                      }">${DW.escapeHtml(roleLabel)}</span>
                    </div>
                    <p class="mt-0.5 truncate text-xs text-[#756358] dark:text-[#9CA3AF]">
                      ${myUsername ? `@${DW.escapeHtml(myUsername)} · ` : ''}${DW.escapeHtml(ctx.adminEmail || '—')}
                    </p>
                    <p class="mt-1 text-[11px] text-[#756358] dark:text-[#9CA3AF]">
                      ${hasAvatar ? 'Tap photo to preview · ' : ''}JPG, PNG or WEBP · max 5 MB
                    </p>
                  </div>
                </div>

                <div class="flex flex-wrap items-center gap-2">
                  <input
                    type="file"
                    id="dw-set-avatar-input"
                    accept="image/jpeg,image/png,image/webp"
                    class="hidden"
                  />
                  <button
                    type="button"
                    id="dw-set-avatar-pick"
                    class="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E7DCD4] bg-white px-3 text-xs font-semibold text-[#23150E] transition-colors hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36]"
                  >
                    ${DW.icon('camera', 'h-3.5 w-3.5 text-[#8B3A0E] dark:text-[#FB923C]')}
                    <span>${hasAvatar ? 'Change picture' : 'Upload picture'}</span>
                  </button>
                  ${
                    hasAvatar
                      ? `<button
                           type="button"
                           id="dw-set-avatar-remove"
                           class="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3 text-xs font-semibold text-[#B91C1C] transition-colors hover:bg-[#FEE2E2] dark:border-[#EF4444]/30 dark:bg-[#EF4444]/12 dark:text-[#FCA5A5]"
                         >
                           ${DW.icon('trash-2', 'h-3.5 w-3.5')}
                           <span>Remove</span>
                         </button>`
                      : ''
                  }
                </div>
              </div>

              <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <label class="space-y-1">
                  <span class="text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">Full name</span>
                  <input
                    type="text"
                    id="dw-set-fullname"
                    value="${DW.escapeHtml(myFullName)}"
                    maxlength="100"
                    placeholder="${myProfileLoaded ? 'Enter your full name' : 'Loading…'}"
                    class="h-10 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 text-sm text-[#23150E] placeholder-[#9A897E] focus:border-[#8B3A0E] focus:bg-white focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:placeholder-[#6B7280] dark:focus:border-[#FB923C]"
                  />
                </label>

                <div class="rounded-xl bg-[#FAF6F3] px-3.5 py-2.5 dark:bg-[#101115]">
                  <p class="text-[11px] font-medium text-[#756358] dark:text-[#9CA3AF]">Account email</p>
                  <p class="mt-0.5 truncate font-display text-xs font-bold text-[#23150E] dark:text-[#F4F5F7] sm:text-sm">
                    ${DW.escapeHtml(ctx.adminEmail || '—')}
                  </p>
                </div>

                <div class="rounded-xl bg-[#FAF6F3] px-3.5 py-2.5 dark:bg-[#101115]">
                  <p class="text-[11px] font-medium text-[#756358] dark:text-[#9CA3AF]">Administrator position</p>
                  <p class="mt-0.5 font-display text-xs font-bold text-[#8B3A0E] dark:text-[#FB923C] sm:text-sm">
                    ${DW.escapeHtml(roleLabel)}
                  </p>
                </div>
              </div>

              <div class="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                <button
                  type="button"
                  id="dw-set-toggle-pw"
                  class="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 text-xs font-semibold text-[#23150E] transition-colors hover:bg-[#F3ECE7] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36]"
                >
                  ${DW.icon('key-round', 'h-3.5 w-3.5 text-[#8B3A0E] dark:text-[#FB923C]')}
                  <span>${passwordPanelOpen ? 'Hide password form' : 'Change password'}</span>
                </button>

                <button
                  type="submit"
                  id="dw-set-save-profile"
                  ${savingProfile ? 'disabled' : ''}
                  class="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#8B3A0E] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#702D09] disabled:opacity-50 dark:bg-[#EA6A2C] dark:hover:bg-[#F27B40] sm:h-10 sm:px-5 sm:text-sm"
                >
                  ${DW.icon('save', 'h-3.5 w-3.5 sm:h-4 sm:w-4')}
                  <span>${savingProfile ? 'Saving…' : 'Save profile'}</span>
                </button>
              </div>
            </form>

            ${
              passwordPanelOpen
                ? `<form id="dw-set-pw-form" class="mt-4 rounded-xl border border-[#EFE5DD] bg-[#FAF6F3]/60 p-3.5 dark:border-[#262932] dark:bg-[#101115]/70 sm:p-4">
                     <p class="text-xs font-bold uppercase tracking-wider text-[#542407] dark:text-[#F4F5F7]">Update password</p>
                     <div class="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                       <label class="space-y-1">
                         <span class="text-[11px] font-semibold text-[#23150E] dark:text-[#E5E7EB]">New password (min 8 chars)</span>
                         <div class="relative">
                           <input
                             type="${showNewPassword ? 'text' : 'password'}"
                             id="dw-set-new-pw"
                             value="${DW.escapeHtml(newPassword)}"
                             minlength="8"
                             autocomplete="new-password"
                             placeholder="Enter new password"
                             class="h-9 w-full rounded-xl border border-[#E7DCD4] bg-white pl-3 pr-9 text-xs text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:focus:border-[#FB923C]"
                           />
                           <button
                             type="button"
                             id="dw-set-pw-eye"
                             aria-label="${showNewPassword ? 'Hide password' : 'Show password'}"
                             class="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-[#756358] hover:bg-[#FAF6F3] dark:text-[#9CA3AF] dark:hover:bg-[#22252D]"
                           >
                             ${DW.icon(showNewPassword ? 'eye-off' : 'eye', 'h-3.5 w-3.5')}
                           </button>
                         </div>
                       </label>
                       <label class="space-y-1">
                         <span class="text-[11px] font-semibold text-[#23150E] dark:text-[#E5E7EB]">Confirm new password</span>
                         <input
                           type="${showNewPassword ? 'text' : 'password'}"
                           id="dw-set-confirm-pw"
                           value="${DW.escapeHtml(confirmPassword)}"
                           minlength="8"
                           autocomplete="new-password"
                           placeholder="Re-enter new password"
                           class="h-9 w-full rounded-xl border border-[#E7DCD4] bg-white px-3 text-xs text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:focus:border-[#FB923C]"
                         />
                       </label>
                     </div>
                     <div class="mt-3 flex justify-end">
                       <button
                         type="submit"
                         id="dw-set-save-pw"
                         ${savingPassword ? 'disabled' : ''}
                         class="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#8B3A0E] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#702D09] disabled:opacity-50 dark:bg-[#EA6A2C] dark:hover:bg-[#F27B40]"
                       >
                         ${DW.icon('check', 'h-3.5 w-3.5')}
                         <span>${savingPassword ? 'Updating…' : 'Update password'}</span>
                       </button>
                     </div>
                   </form>`
                : ''
            }

            <div class="mt-5 flex flex-col gap-2.5 border-t border-[#F1E7DF] pt-4 dark:border-[#23262F] sm:flex-row sm:items-center sm:justify-between">
              <p class="text-xs text-[#756358] dark:text-[#9CA3AF]">
                Admin sessions automatically sign out after 3 hours of inactivity.
              </p>
              <div class="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  id="dw-set-signout-all"
                  class="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 text-xs font-semibold text-[#B91C1C] transition-colors hover:bg-[#FEE2E2] dark:border-[#EF4444]/30 dark:bg-[#EF4444]/12 dark:text-[#FCA5A5]"
                >
                  ${DW.icon('shield-alert', 'h-3.5 w-3.5')}
                  <span>Sign out all devices</span>
                </button>
                <button
                  type="button"
                  id="dw-set-signout"
                  class="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#B91C1C] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#991B1B] dark:bg-[#DC2626] dark:hover:bg-[#B91C1C] sm:text-sm"
                >
                  ${DW.icon('log-out', 'h-3.5 w-3.5 sm:h-4 sm:w-4')}
                  <span>Sign out</span>
                </button>
              </div>
            </div>
          </section>
        `;
        DW.renderIcons();

        const myAvatarPreviewBtn = document.getElementById('dw-set-my-avatar-preview');
        const fileInput = document.getElementById('dw-set-avatar-input');
        const pickBtn = document.getElementById('dw-set-avatar-pick');
        const removeBtn = document.getElementById('dw-set-avatar-remove');
        const fullNameInput = document.getElementById('dw-set-fullname');
        const profileForm = document.getElementById('dw-set-profile-form');
        const togglePwBtn = document.getElementById('dw-set-toggle-pw');
        const pwForm = document.getElementById('dw-set-pw-form');
        const newPwIn = document.getElementById('dw-set-new-pw');
        const confirmPwIn = document.getElementById('dw-set-confirm-pw');
        const pwEyeBtn = document.getElementById('dw-set-pw-eye');
        const signoutBtn = document.getElementById('dw-set-signout');
        const signoutAllBtn = document.getElementById('dw-set-signout-all');

        if (myAvatarPreviewBtn && hasAvatar) {
          myAvatarPreviewBtn.addEventListener('click', function () {
            openPhotoPreviewModal(
              displayedAvatar,
              myFullName || ctx.adminEmail || 'Administrator',
              `${roleLabel}${myUsername ? ` · @${myUsername}` : ''}`
            );
          });
        }
        if (pickBtn && fileInput) {
          pickBtn.addEventListener('click', function () {
            fileInput.click();
          });
        }
        if (fileInput) {
          fileInput.addEventListener('change', function (e) {
            const file = e.target.files && e.target.files[0];
            if (!file) return;
            if (ALLOWED_IMAGE_TYPES.indexOf(file.type) === -1 || file.size > MAX_AVATAR_BYTES) {
              notify('Choose a JPG, PNG, or WEBP image up to 5 MB.', true);
              e.target.value = '';
              return;
            }
            revokePendingPreview();
            pendingPhotoFile = file;
            pendingPhotoPreviewUrl = URL.createObjectURL(file);
            removePhotoRequested = false;
            renderProfileSection();
          });
        }
        if (removeBtn) {
          removeBtn.addEventListener('click', function () {
            revokePendingPreview();
            pendingPhotoFile = null;
            removePhotoRequested = true;
            renderProfileSection();
          });
        }
        if (fullNameInput) {
          fullNameInput.addEventListener('input', function (e) {
            myFullName = e.target.value;
          });
        }
        if (profileForm) {
          profileForm.addEventListener('submit', handleSaveProfile);
        }
        if (togglePwBtn) {
          togglePwBtn.addEventListener('click', function () {
            passwordPanelOpen = !passwordPanelOpen;
            renderProfileSection();
          });
        }
        if (newPwIn) {
          newPwIn.addEventListener('input', function (e) {
            newPassword = e.target.value;
          });
        }
        if (confirmPwIn) {
          confirmPwIn.addEventListener('input', function (e) {
            confirmPassword = e.target.value;
          });
        }
        if (pwEyeBtn) {
          pwEyeBtn.addEventListener('click', function () {
            showNewPassword = !showNewPassword;
            renderProfileSection();
          });
        }
        if (pwForm) {
          pwForm.addEventListener('submit', handleUpdatePassword);
        }
        if (signoutBtn) {
          signoutBtn.addEventListener('click', ctx.onSignOut);
        }
        if (signoutAllBtn && typeof ctx.onSignOutAll === 'function') {
          signoutAllBtn.addEventListener('click', function () {
            if (typeof ctx.onAskConfirm === 'function') {
              ctx.onAskConfirm({
                title: 'Sign out of all devices?',
                message: 'This will end your administrator session across every browser and device currently signed in.',
                acceptLabel: 'Sign out everywhere',
                tone: 'danger',
                onConfirm: ctx.onSignOutAll,
              });
            } else {
              ctx.onSignOutAll();
            }
          });
        }
      }

      function renderTeamListHtml(visibleOthers, superAdminMode) {
        if (teamLoading) {
          return `<p class="rounded-xl border border-[#EFE5DD] px-4 py-6 text-center text-xs text-[#756358] dark:border-[#262932] dark:text-[#9CA3AF]">Loading administrators…</p>`;
        }
        if (teamError) {
          return `<p class="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs text-[#B91C1C] dark:border-[#EF4444]/30 dark:bg-[#EF4444]/12 dark:text-[#FCA5A5]">${DW.escapeHtml(teamError)}</p>`;
        }
        const totalOthers = getOtherAdminRows().length;
        if (totalOthers === 0) {
          return `<p class="rounded-xl border border-[#EFE5DD] px-4 py-6 text-center text-xs text-[#756358] dark:border-[#262932] dark:text-[#9CA3AF]">You are currently the only administrator on the team.</p>`;
        }
        if (visibleOthers.length === 0) {
          return `<p class="rounded-xl border border-[#EFE5DD] px-4 py-6 text-center text-xs text-[#756358] dark:border-[#262932] dark:text-[#9CA3AF]">No other administrators match this filter.</p>`;
        }

        return visibleOthers
          .map(function (row) {
            const displayName = row.full_name || row.username || row.email || 'Administrator';
            const roleLabel = row.role === 'super_admin' ? 'Super Admin' : 'Admin';
            return `
              <div
                role="${superAdminMode ? 'button' : 'article'}"
                ${superAdminMode ? 'tabindex="0"' : ''}
                data-admin-uid="${DW.escapeHtml(row.user_id)}"
                class="dw-team-card flex items-center justify-between gap-3 rounded-xl border border-[#EFE5DD] bg-[#FAF6F3]/45 p-3.5 transition-colors dark:border-[#262932] dark:bg-[#101115]/60 ${
                  superAdminMode
                    ? 'cursor-pointer hover:border-[#D7C3B4] hover:bg-[#FAF3EE] focus:border-[#8B3A0E] focus:outline-none dark:hover:border-[#3A3F4B] dark:hover:bg-[#191C23]'
                    : ''
                }"
              >
                <div class="flex min-w-0 flex-1 items-center gap-3">
                  <button
                    type="button"
                    data-preview-uid="${DW.escapeHtml(row.user_id)}"
                    ${row.avatar_url ? '' : 'tabindex="-1"'}
                    class="dw-team-avatar-btn relative shrink-0 rounded-full focus:outline-none ${row.avatar_url ? 'cursor-pointer' : 'pointer-events-none'}"
                    aria-label="${row.avatar_url ? `Preview ${DW.escapeHtml(displayName)} profile picture` : DW.escapeHtml(displayName)}"
                  >
                    ${renderAvatarHtml(row.avatar_url, displayName, row.email, 'h-11 w-11 text-xs ring-1 ring-[#E7DCD4] dark:ring-[#2F333E]')}
                  </button>

                  <div class="min-w-0 flex-1">
                    <div class="flex flex-wrap items-center gap-1.5">
                      <p class="truncate text-sm font-bold text-[#23150E] dark:text-[#F4F5F7]">
                        ${DW.escapeHtml(displayName)}
                      </p>
                      <span class="rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                        row.role === 'super_admin'
                          ? 'bg-[#FDF0E7] text-[#8B3A0E] dark:bg-[#EA6A2C]/15 dark:text-[#FB923C]'
                          : 'bg-[#F3ECE7] text-[#542407] dark:bg-[#1F2229] dark:text-[#E2E4E9]'
                      }">
                        ${DW.escapeHtml(roleLabel)}
                      </span>
                      <span class="rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                        row.active
                          ? 'bg-[#DCFCE7] text-[#166534] dark:bg-[#10B981]/15 dark:text-[#6EE7B7]'
                          : 'bg-[#FEE2E2] text-[#B91C1C] dark:bg-[#EF4444]/15 dark:text-[#FCA5A5]'
                      }">
                        ${row.active ? 'Active' : 'Paused'}
                      </span>
                    </div>

                    <div class="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-[#756358] dark:text-[#9CA3AF]">
                      ${row.username ? `<span class="font-medium text-[#542407] dark:text-[#E2E4E9]">@${DW.escapeHtml(row.username)}</span>` : ''}
                      <span class="truncate">${DW.escapeHtml(row.email || 'Email unavailable')}</span>
                    </div>

                    <p class="mt-0.5 text-[11px] tabular-nums text-[#9A897E] dark:text-[#737B89]">
                      Added as admin: ${DW.escapeHtml(DW.formatShortDate(row.created_at))}
                    </p>
                  </div>
                </div>

                ${
                  superAdminMode
                    ? `<span class="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-[#E7DCD4] bg-white px-2.5 text-xs font-semibold text-[#542407] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#FB923C]">
                         <span>Manage</span>
                         ${DW.icon('chevron-right', 'h-3.5 w-3.5')}
                       </span>`
                    : ''
                }
              </div>
            `;
          })
          .join('');
      }

      function bindTeamCardInteractions() {
        const listHost = document.getElementById('dw-set-team-list');
        if (!listHost) return;

        listHost.querySelectorAll('.dw-team-avatar-btn').forEach(function (btn) {
          btn.addEventListener('click', function (e) {
            e.stopPropagation();
            const uid = btn.getAttribute('data-preview-uid');
            const row = adminRows.find(function (r) { return r.user_id === uid; });
            if (!row || !row.avatar_url) return;
            const roleLabel = row.role === 'super_admin' ? 'Super Admin' : 'Admin';
            openPhotoPreviewModal(
              row.avatar_url,
              row.full_name || row.username || row.email || 'Administrator',
              `${roleLabel}${row.username ? ` · @${row.username}` : ''}`
            );
          });
        });

        if (isSuperAdmin()) {
          listHost.querySelectorAll('.dw-team-card').forEach(function (card) {
            const uid = card.getAttribute('data-admin-uid');
            card.addEventListener('click', function () {
              openAdminDetailModal(uid);
            });
            card.addEventListener('keydown', function (e) {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                openAdminDetailModal(uid);
              }
            });
          });
        }
      }

      function updateTeamListDom() {
        const listHost = document.getElementById('dw-set-team-list');
        if (!listHost) return;
        listHost.innerHTML = renderTeamListHtml(getFilteredOtherAdmins(), isSuperAdmin());
        DW.renderIcons();
        bindTeamCardInteractions();
      }

      function renderTeamSection() {
        const host = document.getElementById('dw-set-team-wrap');
        if (!host || !alive) return;

        const superAdminMode = isSuperAdmin();
        const filteredOptions = getFilteredMemberOptions();
        if (selectedNewUid && !filteredOptions.some(function (m) { return m.id === selectedNewUid; })) {
          selectedNewUid = '';
        }
        const selectedCandidate = selectedNewUid
          ? memberOptions.find(function (m) { return m.id === selectedNewUid; })
          : null;

        const otherAdmins = getOtherAdminRows();
        const superCount = adminRows.filter(function (r) { return r.role === 'super_admin'; }).length;
        const adminCount = adminRows.filter(function (r) { return r.role === 'admin'; }).length;
        const visibleOthers = getFilteredOtherAdmins();

        host.innerHTML = `
          <section class="rounded-2xl border border-[#EAE0D8] bg-white p-4 dark:border-[#262932] dark:bg-[#16181D] sm:p-6">
            <div class="flex flex-wrap items-start justify-between gap-3 border-b border-[#F1E7DF] pb-4 dark:border-[#23262F]">
              <div class="flex items-start gap-3">
                <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FDF0E7] text-[#E86324] dark:bg-[#EA6A2C]/15 dark:text-[#FB923C]">
                  ${DW.icon('users', 'h-5 w-5')}
                </span>
                <div>
                  <h2 class="font-display text-base font-bold text-[#542407] dark:text-[#F4F5F7] sm:text-lg">
                    ${superAdminMode ? 'Administration team' : 'Other administrators'}
                  </h2>
                  <p class="mt-0.5 text-xs text-[#756358] dark:text-[#9CA3AF] sm:text-sm">
                    ${
                      superAdminMode
                        ? 'All other administrators with their full name, role, username, email, and date added. Tap any profile to manage.'
                        : 'Directory of other administrators managing Daily Word and their positions.'
                    }
                  </p>
                </div>
              </div>
              <span class="rounded-lg bg-[#FAF6F3] px-2.5 py-1 text-[11px] font-semibold tabular-nums text-[#542407] dark:bg-[#1F2229] dark:text-[#FB923C]">
                ${otherAdmins.length} other ${otherAdmins.length === 1 ? 'admin' : 'admins'}
              </span>
            </div>

            <div class="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
              <div class="rounded-xl border border-[#EFE5DD] bg-[#FAF6F3]/60 px-3 py-2.5 dark:border-[#262932] dark:bg-[#101115]">
                <p class="text-[11px] font-medium text-[#756358] dark:text-[#9CA3AF]">Total team</p>
                <p class="mt-0.5 font-display text-lg font-bold tabular-nums text-[#542407] dark:text-[#F4F5F7]">${adminRows.length}</p>
              </div>
              <div class="rounded-xl border border-[#EFE5DD] bg-[#FAF6F3]/60 px-3 py-2.5 dark:border-[#262932] dark:bg-[#101115]">
                <p class="text-[11px] font-medium text-[#756358] dark:text-[#9CA3AF]">Other admins</p>
                <p class="mt-0.5 font-display text-lg font-bold tabular-nums text-[#23150E] dark:text-[#F4F5F7]">${otherAdmins.length}</p>
              </div>
              <div class="rounded-xl border border-[#EFE5DD] bg-[#FAF6F3]/60 px-3 py-2.5 dark:border-[#262932] dark:bg-[#101115]">
                <p class="text-[11px] font-medium text-[#756358] dark:text-[#9CA3AF]">Super Admins</p>
                <p class="mt-0.5 font-display text-lg font-bold tabular-nums text-[#8B3A0E] dark:text-[#FB923C]">${superCount}</p>
              </div>
              <div class="rounded-xl border border-[#EFE5DD] bg-[#FAF6F3]/60 px-3 py-2.5 dark:border-[#262932] dark:bg-[#101115]">
                <p class="text-[11px] font-medium text-[#756358] dark:text-[#9CA3AF]">Admins</p>
                <p class="mt-0.5 font-display text-lg font-bold tabular-nums text-[#23150E] dark:text-[#F4F5F7]">${adminCount}</p>
              </div>
            </div>

            <div class="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-12">
              <div class="relative sm:col-span-8">
                ${DW.icon('search', 'pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9A897E]')}
                <input
                  type="search"
                  id="dw-set-team-search"
                  value="${DW.escapeHtml(teamSearch)}"
                  placeholder="Filter other admins by name, @username, email or role…"
                  class="h-9 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] pl-9 pr-3 text-xs text-[#23150E] placeholder-[#9A897E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:placeholder-[#6B7280] dark:focus:border-[#FB923C]"
                />
              </div>
              <select
                id="dw-set-team-role-filter"
                aria-label="Filter by administrator position"
                class="h-9 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 text-xs text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:focus:border-[#FB923C] sm:col-span-4"
              >
                <option value="all" ${teamRoleFilter === 'all' ? 'selected' : ''}>All positions</option>
                <option value="super_admin" ${teamRoleFilter === 'super_admin' ? 'selected' : ''}>Super Admins only</option>
                <option value="admin" ${teamRoleFilter === 'admin' ? 'selected' : ''}>Admins only</option>
                <option value="inactive" ${teamRoleFilter === 'inactive' ? 'selected' : ''}>Paused / suspended</option>
              </select>
            </div>

            <div id="dw-set-team-list" class="mt-3.5 space-y-2.5">
              ${renderTeamListHtml(visibleOthers, superAdminMode)}
            </div>

            ${
              superAdminMode
                ? `<form id="dw-set-team-add-form" class="mt-5 rounded-xl border border-[#EFE5DD] bg-[#FAF6F3]/65 p-3.5 dark:border-[#262932] dark:bg-[#101115]/75 sm:p-4">
                     <div class="flex flex-wrap items-center justify-between gap-2.5">
                       <div>
                         <p class="text-xs font-bold uppercase tracking-wider text-[#542407] dark:text-[#F4F5F7]">
                           Add someone as administrator
                         </p>
                         <p class="mt-0.5 text-[11px] text-[#756358] dark:text-[#9CA3AF]">
                           Promote a registered member or create a new account for someone who is not a member yet.
                         </p>
                       </div>
                       <div class="inline-flex rounded-xl border border-[#E7DCD4] bg-white p-0.5 dark:border-[#2F333E] dark:bg-[#16181D]">
                         <button
                           type="button"
                           id="dw-set-mode-existing"
                           class="rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                             addMode === 'existing'
                               ? 'bg-[#8B3A0E] text-white dark:bg-[#EA6A2C]'
                               : 'text-[#756358] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:text-[#F4F5F7]'
                           }"
                         >Existing member</button>
                         <button
                           type="button"
                           id="dw-set-mode-new"
                           class="rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                             addMode === 'new'
                               ? 'bg-[#8B3A0E] text-white dark:bg-[#EA6A2C]'
                               : 'text-[#756358] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:text-[#F4F5F7]'
                           }"
                         >New person</button>
                       </div>
                     </div>

                     ${
                       addMode === 'existing'
                         ? `<div class="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                              <label class="space-y-1 sm:col-span-4">
                                <span class="text-[11px] font-semibold text-[#23150E] dark:text-[#E5E7EB]">Find registered member</span>
                                <input
                                  type="search"
                                  id="dw-set-member-search"
                                  value="${DW.escapeHtml(memberSearch)}"
                                  placeholder="Name, @username or email"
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

                            <div id="dw-set-candidate-preview" class="mt-3 ${selectedCandidate ? '' : 'hidden'}">
                              ${
                                selectedCandidate
                                  ? `<div class="flex items-center justify-between gap-3 rounded-xl border border-[#E7DCD4] bg-white px-3 py-2 dark:border-[#2F333E] dark:bg-[#16181D]">
                                       <div class="flex min-w-0 items-center gap-2.5">
                                         ${renderAvatarHtml(selectedCandidate.avatar_url, selectedCandidate.full_name, selectedCandidate.email, 'h-8 w-8 text-[11px]')}
                                         <div class="min-w-0">
                                           <p class="truncate text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                                             ${DW.escapeHtml(selectedCandidate.full_name || selectedCandidate.username || 'Member')}
                                           </p>
                                           <p class="truncate text-[11px] text-[#756358] dark:text-[#9CA3AF]">
                                             ${DW.escapeHtml(selectedCandidate.email || selectedCandidate.id)}
                                           </p>
                                         </div>
                                       </div>
                                       <span class="shrink-0 rounded-md bg-[#FDF0E7] px-2 py-0.5 text-[10px] font-semibold text-[#8B3A0E] dark:bg-[#EA6A2C]/15 dark:text-[#FB923C]">
                                         ${selectedNewRole === 'super_admin' ? 'Super Admin' : 'Admin'}
                                       </span>
                                     </div>`
                                  : ''
                              }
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
                            </div>`
                         : `<div class="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                              <label class="space-y-1 sm:col-span-6">
                                <span class="text-[11px] font-semibold text-[#23150E] dark:text-[#E5E7EB]">Full name</span>
                                <input
                                  type="text"
                                  id="dw-set-new-fullname"
                                  value="${DW.escapeHtml(newAdminFullName)}"
                                  placeholder="e.g. Grace Adebayo"
                                  maxlength="100"
                                  class="h-9 w-full rounded-xl border border-[#E7DCD4] bg-white px-3 text-xs text-[#23150E] placeholder-[#9A897E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:placeholder-[#6B7280] dark:focus:border-[#FB923C]"
                                />
                              </label>

                              <label class="space-y-1 sm:col-span-6">
                                <span class="text-[11px] font-semibold text-[#23150E] dark:text-[#E5E7EB]">Email address</span>
                                <input
                                  type="email"
                                  id="dw-set-new-email"
                                  value="${DW.escapeHtml(newAdminEmail)}"
                                  placeholder="admin@example.com"
                                  class="h-9 w-full rounded-xl border border-[#E7DCD4] bg-white px-3 text-xs text-[#23150E] placeholder-[#9A897E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:placeholder-[#6B7280] dark:focus:border-[#FB923C]"
                                />
                              </label>

                              <label class="space-y-1 sm:col-span-4">
                                <span class="text-[11px] font-semibold text-[#23150E] dark:text-[#E5E7EB]">Username (optional)</span>
                                <input
                                  type="text"
                                  id="dw-set-new-username"
                                  value="${DW.escapeHtml(newAdminUsername)}"
                                  placeholder="Auto from email"
                                  maxlength="32"
                                  class="h-9 w-full rounded-xl border border-[#E7DCD4] bg-white px-3 text-xs text-[#23150E] placeholder-[#9A897E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:placeholder-[#6B7280] dark:focus:border-[#FB923C]"
                                />
                              </label>

                              <label class="space-y-1 sm:col-span-5">
                                <span class="text-[11px] font-semibold text-[#23150E] dark:text-[#E5E7EB]">Temporary password (min 8 chars)</span>
                                <div class="flex gap-1.5">
                                  <div class="relative flex-1">
                                    <input
                                      type="${showNewAdminPw ? 'text' : 'password'}"
                                      id="dw-set-new-password"
                                      value="${DW.escapeHtml(newAdminPassword)}"
                                      minlength="8"
                                      class="h-9 w-full rounded-xl border border-[#E7DCD4] bg-white pl-3 pr-8 text-xs text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:focus:border-[#FB923C]"
                                    />
                                    <button
                                      type="button"
                                      id="dw-set-new-pw-eye"
                                      aria-label="${showNewAdminPw ? 'Hide password' : 'Show password'}"
                                      class="absolute right-1.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded text-[#756358] hover:bg-[#FAF6F3] dark:text-[#9CA3AF] dark:hover:bg-[#22252D]"
                                    >
                                      ${DW.icon(showNewAdminPw ? 'eye-off' : 'eye', 'h-3.5 w-3.5')}
                                    </button>
                                  </div>
                                  <button
                                    type="button"
                                    id="dw-set-new-pw-gen"
                                    title="Generate temporary password"
                                    class="inline-flex h-9 shrink-0 items-center justify-center rounded-xl border border-[#E7DCD4] bg-white px-2.5 text-[11px] font-semibold text-[#542407] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#FB923C]"
                                  >${DW.icon('refresh-cw', 'h-3.5 w-3.5')}</button>
                                </div>
                              </label>

                              <label class="space-y-1 sm:col-span-3">
                                <span class="text-[11px] font-semibold text-[#23150E] dark:text-[#E5E7EB]">Role</span>
                                <select
                                  id="dw-set-new-role"
                                  class="h-9 w-full rounded-xl border border-[#E7DCD4] bg-white px-3 text-xs text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:focus:border-[#FB923C]"
                                >
                                  <option value="admin" ${newAdminRole === 'admin' ? 'selected' : ''}>Admin</option>
                                  <option value="super_admin" ${newAdminRole === 'super_admin' ? 'selected' : ''}>Super Admin</option>
                                </select>
                              </label>
                            </div>

                            <div class="mt-3 flex flex-wrap items-center justify-between gap-2">
                              <p class="text-[11px] text-[#756358] dark:text-[#9CA3AF]">
                                Creates their account and assigns administrator access without affecting your session.
                              </p>
                              <button
                                type="submit"
                                id="dw-set-team-add-btn"
                                ${addingAdmin ? 'disabled' : ''}
                                class="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#8B3A0E] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#702D09] disabled:opacity-45 dark:bg-[#EA6A2C] dark:hover:bg-[#F27B40]"
                              >
                                ${DW.icon('user-plus', 'h-3.5 w-3.5')}
                                <span>${addingAdmin ? 'Creating…' : 'Create & add admin'}</span>
                              </button>
                            </div>`
                     }

                     ${
                       lastCreatedAdminInfo
                         ? `<div class="mt-3 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-3 text-xs text-[#166534] dark:border-[#10B981]/30 dark:bg-[#10B981]/12 dark:text-[#6EE7B7]">
                              <div class="flex items-start justify-between gap-2">
                                <div>
                                  <p class="font-bold">New ${lastCreatedAdminInfo.role === 'super_admin' ? 'Super Admin' : 'Admin'} added: ${DW.escapeHtml(lastCreatedAdminInfo.fullName)}</p>
                                  <p class="mt-1">
                                    Email: <strong>${DW.escapeHtml(lastCreatedAdminInfo.email)}</strong> ·
                                    Temporary password: <strong class="font-mono">${DW.escapeHtml(lastCreatedAdminInfo.password)}</strong>
                                  </p>
                                  ${
                                    lastCreatedAdminInfo.needsEmailConfirm
                                      ? `<p class="mt-1 text-[11px] opacity-90">A confirmation link was sent to their email before their first sign-in.</p>`
                                      : ''
                                  }
                                </div>
                                <button type="button" id="dw-set-dismiss-created" class="rounded-lg p-1 hover:bg-black/5 dark:hover:bg-white/10" aria-label="Dismiss">
                                  ${DW.icon('x', 'h-3.5 w-3.5')}
                                </button>
                              </div>
                            </div>`
                         : ''
                     }
                   </form>`
                : ''
            }

            <div class="mt-4 rounded-xl border border-[#EFE5DD] bg-[#FAF6F3]/60 p-3 text-[11px] leading-relaxed text-[#756358] dark:border-[#262932] dark:bg-[#101115]/70 dark:text-[#9CA3AF]">
              <p class="font-semibold text-[#542407] dark:text-[#F4F5F7]">Position permissions</p>
              <p class="mt-1">
                <strong class="text-[#23150E] dark:text-[#E5E7EB]">Super Admin:</strong> Full access to studies, quizzes, members, moderation, notifications, and managing administrator roles, passwords, suspension, and removal.
              </p>
              <p class="mt-0.5">
                <strong class="text-[#23150E] dark:text-[#E5E7EB]">Admin:</strong> Full access to daily content, quizzes, members, attendance, comments, and engagement analytics without modifying administrator team roles.
              </p>
            </div>
          </section>
        `;
        DW.renderIcons();

        const teamSearchEl = document.getElementById('dw-set-team-search');
        const teamFilterEl = document.getElementById('dw-set-team-role-filter');
        const modeExistingBtn = document.getElementById('dw-set-mode-existing');
        const modeNewBtn = document.getElementById('dw-set-mode-new');
        const searchEl = document.getElementById('dw-set-member-search');
        const selectEl = document.getElementById('dw-set-member-select');
        const roleEl = document.getElementById('dw-set-member-role');
        const addBtn = document.getElementById('dw-set-team-add-btn');
        const addForm = document.getElementById('dw-set-team-add-form');
        const previewEl = document.getElementById('dw-set-candidate-preview');

        const newNameIn = document.getElementById('dw-set-new-fullname');
        const newEmailIn = document.getElementById('dw-set-new-email');
        const newUserIn = document.getElementById('dw-set-new-username');
        const newPwIn = document.getElementById('dw-set-new-password');
        const newPwEyeBtn = document.getElementById('dw-set-new-pw-eye');
        const newPwGenBtn = document.getElementById('dw-set-new-pw-gen');
        const newRoleSel = document.getElementById('dw-set-new-role');
        const dismissCreatedBtn = document.getElementById('dw-set-dismiss-created');

        function syncCandidatePreview() {
          if (!previewEl) return;
          const cand = selectedNewUid
            ? memberOptions.find(function (m) { return m.id === selectedNewUid; })
            : null;
          if (!cand) {
            previewEl.classList.add('hidden');
            previewEl.innerHTML = '';
            return;
          }
          previewEl.innerHTML = `
            <div class="flex items-center justify-between gap-3 rounded-xl border border-[#E7DCD4] bg-white px-3 py-2 dark:border-[#2F333E] dark:bg-[#16181D]">
              <div class="flex min-w-0 items-center gap-2.5">
                ${renderAvatarHtml(cand.avatar_url, cand.full_name, cand.email, 'h-8 w-8 text-[11px]')}
                <div class="min-w-0">
                  <p class="truncate text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                    ${DW.escapeHtml(cand.full_name || cand.username || 'Member')}
                  </p>
                  <p class="truncate text-[11px] text-[#756358] dark:text-[#9CA3AF]">
                    ${DW.escapeHtml(cand.email || cand.id)}
                  </p>
                </div>
              </div>
              <span class="shrink-0 rounded-md bg-[#FDF0E7] px-2 py-0.5 text-[10px] font-semibold text-[#8B3A0E] dark:bg-[#EA6A2C]/15 dark:text-[#FB923C]">
                ${selectedNewRole === 'super_admin' ? 'Super Admin' : 'Admin'}
              </span>
            </div>
          `;
          previewEl.classList.remove('hidden');
        }

        if (teamSearchEl) {
          teamSearchEl.addEventListener('input', function (e) {
            teamSearch = e.target.value;
            updateTeamListDom();
          });
        }
        if (teamFilterEl) {
          teamFilterEl.addEventListener('change', function (e) {
            teamRoleFilter = e.target.value;
            updateTeamListDom();
          });
        }
        if (modeExistingBtn) {
          modeExistingBtn.addEventListener('click', function () {
            addMode = 'existing';
            renderTeamSection();
          });
        }
        if (modeNewBtn) {
          modeNewBtn.addEventListener('click', function () {
            addMode = 'new';
            renderTeamSection();
          });
        }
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
              syncCandidatePreview();
            }
          });
        }
        if (selectEl) {
          selectEl.addEventListener('change', function (e) {
            selectedNewUid = e.target.value;
            if (addBtn) addBtn.disabled = !selectedNewUid || addingAdmin;
            syncCandidatePreview();
          });
        }
        if (roleEl) {
          roleEl.addEventListener('change', function (e) {
            selectedNewRole = e.target.value === 'super_admin' ? 'super_admin' : 'admin';
            syncCandidatePreview();
          });
        }
        if (newNameIn) {
          newNameIn.addEventListener('input', function (e) {
            newAdminFullName = e.target.value;
          });
        }
        if (newEmailIn) {
          newEmailIn.addEventListener('input', function (e) {
            newAdminEmail = e.target.value;
          });
        }
        if (newUserIn) {
          newUserIn.addEventListener('input', function (e) {
            newAdminUsername = e.target.value;
          });
        }
        if (newPwIn) {
          newPwIn.addEventListener('input', function (e) {
            newAdminPassword = e.target.value;
          });
        }
        if (newPwEyeBtn) {
          newPwEyeBtn.addEventListener('click', function () {
            showNewAdminPw = !showNewAdminPw;
            renderTeamSection();
          });
        }
        if (newPwGenBtn) {
          newPwGenBtn.addEventListener('click', function () {
            newAdminPassword = makeTempPassword();
            if (newPwIn) newPwIn.value = newAdminPassword;
          });
        }
        if (newRoleSel) {
          newRoleSel.addEventListener('change', function (e) {
            newAdminRole = e.target.value === 'super_admin' ? 'super_admin' : 'admin';
          });
        }
        if (dismissCreatedBtn) {
          dismissCreatedBtn.addEventListener('click', function () {
            lastCreatedAdminInfo = null;
            renderTeamSection();
          });
        }
        if (addForm) {
          addForm.addEventListener('submit', handleAddAdmin);
        }

        bindTeamCardInteractions();
      }

      function renderOverlayModals() {
        const root = document.getElementById('dw-set-modal-root');
        if (!root || !alive) return;

        let html = '';

        // Administrator detail & actions pop-up modal
        const selectedRow =
          selectedAdminUid && isSuperAdmin()
            ? adminRows.find(function (r) { return r.user_id === selectedAdminUid; })
            : null;

        if (selectedRow) {
          const displayName = selectedRow.full_name || selectedRow.username || selectedRow.email || 'Administrator';
          const isBusy = busyUid === selectedRow.user_id;
          const isSelf = selectedRow.user_id === ctx.adminUserId;
          const nextRoleLabel = selectedRow.role === 'super_admin' ? 'Admin' : 'Super Admin';
          html += `
            <div id="dw-set-admin-modal" role="dialog" aria-modal="true" aria-labelledby="dw-set-admin-modal-title" class="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]">
              <div class="w-full max-w-md overflow-hidden rounded-2xl border border-[#EAE0D8] bg-white shadow-xl dark:border-[#262932] dark:bg-[#16181D]">
                <div class="flex items-start justify-between gap-3 border-b border-[#F1E7DF] px-5 py-4 dark:border-[#23262F]">
                  <div class="flex min-w-0 items-center gap-3">
                    <button
                      type="button"
                      id="dw-set-modal-avatar-btn"
                      ${selectedRow.avatar_url ? '' : 'disabled'}
                      class="shrink-0 rounded-full focus:outline-none ${selectedRow.avatar_url ? 'cursor-pointer' : 'cursor-default'}"
                      title="${selectedRow.avatar_url ? 'Tap to view full profile picture' : ''}"
                    >
                      ${renderAvatarHtml(selectedRow.avatar_url, displayName, selectedRow.email, 'h-12 w-12 text-sm ring-2 ring-[#E7DCD4] dark:ring-[#2F333E]')}
                    </button>
                    <div class="min-w-0">
                      <h3 id="dw-set-admin-modal-title" class="truncate font-display text-base font-bold text-[#542407] dark:text-[#F4F5F7]">
                        ${DW.escapeHtml(displayName)}
                      </h3>
                      <p class="truncate text-xs text-[#756358] dark:text-[#9CA3AF]">
                        ${selectedRow.username ? `@${DW.escapeHtml(selectedRow.username)} · ` : ''}${DW.escapeHtml(selectedRow.email || 'Email unavailable')}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    id="dw-set-admin-modal-close"
                    aria-label="Close"
                    class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#756358] hover:bg-[#FAF6F3] dark:text-[#9CA3AF] dark:hover:bg-[#22252D]"
                  >
                    ${DW.icon('x', 'h-4 w-4')}
                  </button>
                </div>

                <div class="space-y-4 p-5">
                  <div class="grid grid-cols-2 gap-2.5 text-xs">
                    <div class="rounded-xl bg-[#FAF6F3] px-3 py-2 dark:bg-[#101115]">
                      <p class="text-[11px] text-[#756358] dark:text-[#9CA3AF]">Role</p>
                      <p class="mt-0.5 font-semibold text-[#8B3A0E] dark:text-[#FB923C]">
                        ${selectedRow.role === 'super_admin' ? 'Super Admin' : 'Admin'}
                      </p>
                    </div>
                    <div class="rounded-xl bg-[#FAF6F3] px-3 py-2 dark:bg-[#101115]">
                      <p class="text-[11px] text-[#756358] dark:text-[#9CA3AF]">Status</p>
                      <p class="mt-0.5 font-semibold ${
                        selectedRow.active
                          ? 'text-[#166534] dark:text-[#6EE7B7]'
                          : 'text-[#B91C1C] dark:text-[#FCA5A5]'
                      }">
                        ${selectedRow.active ? 'Active' : 'Paused / suspended'}
                      </p>
                    </div>
                    <div class="rounded-xl bg-[#FAF6F3] px-3 py-2 dark:bg-[#101115]">
                      <p class="text-[11px] text-[#756358] dark:text-[#9CA3AF]">Added as admin</p>
                      <p class="mt-0.5 font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                        ${DW.escapeHtml(DW.formatShortDate(selectedRow.created_at))}
                      </p>
                    </div>
                    <div class="rounded-xl bg-[#FAF6F3] px-3 py-2 dark:bg-[#101115]">
                      <p class="text-[11px] text-[#756358] dark:text-[#9CA3AF]">Last sign-in</p>
                      <p class="mt-0.5 truncate font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                        ${selectedRow.last_sign_in_at ? DW.escapeHtml(DW.formatShortDate(selectedRow.last_sign_in_at)) : '—'}
                      </p>
                    </div>
                  </div>

                  <div class="space-y-2">
                    <p class="text-[11px] font-bold uppercase tracking-wider text-[#756358] dark:text-[#9CA3AF]">
                      Administrator actions
                    </p>

                    <button
                      type="button"
                      id="dw-set-modal-role"
                      ${isSelf || isBusy ? 'disabled' : ''}
                      class="flex h-10 w-full items-center justify-between rounded-xl border border-[#E7DCD4] bg-white px-3.5 text-xs font-semibold text-[#23150E] transition-colors hover:bg-[#FAF6F3] disabled:opacity-45 dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36]"
                    >
                      <span class="flex items-center gap-2">
                        ${DW.icon('arrow-left-right', 'h-4 w-4 text-[#8B3A0E] dark:text-[#FB923C]')}
                        <span>Change role to ${DW.escapeHtml(nextRoleLabel)}</span>
                      </span>
                      ${DW.icon('chevron-right', 'h-3.5 w-3.5 opacity-60')}
                    </button>

                    <button
                      type="button"
                      id="dw-set-modal-reset-pw"
                      ${isSelf || isBusy || !selectedRow.email ? 'disabled' : ''}
                      class="flex h-10 w-full items-center justify-between rounded-xl border border-[#E7DCD4] bg-white px-3.5 text-xs font-semibold text-[#23150E] transition-colors hover:bg-[#FAF6F3] disabled:opacity-45 dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36]"
                    >
                      <span class="flex items-center gap-2">
                        ${DW.icon('mail', 'h-4 w-4 text-[#8B3A0E] dark:text-[#FB923C]')}
                        <span>Send password reset email</span>
                      </span>
                      ${DW.icon('chevron-right', 'h-3.5 w-3.5 opacity-60')}
                    </button>

                    <button
                      type="button"
                      id="dw-set-modal-toggle"
                      ${isSelf || isBusy ? 'disabled' : ''}
                      class="flex h-10 w-full items-center justify-between rounded-xl border border-[#E7DCD4] bg-white px-3.5 text-xs font-semibold text-[#23150E] transition-colors hover:bg-[#FAF6F3] disabled:opacity-45 dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36]"
                    >
                      <span class="flex items-center gap-2">
                        ${DW.icon(selectedRow.active ? 'pause-circle' : 'play-circle', 'h-4 w-4 text-[#B45309] dark:text-[#FBBF24]')}
                        <span>${selectedRow.active ? 'Pause / suspend admin activity' : 'Reactivate admin activity'}</span>
                      </span>
                      ${DW.icon('chevron-right', 'h-3.5 w-3.5 opacity-60')}
                    </button>

                    <button
                      type="button"
                      id="dw-set-modal-remove"
                      ${isSelf || isBusy ? 'disabled' : ''}
                      class="flex h-10 w-full items-center justify-between rounded-xl border border-[#FCD34D]/60 bg-[#FFFBEB] px-3.5 text-xs font-semibold text-[#92400E] transition-colors hover:bg-[#FEF3C7] disabled:opacity-45 dark:border-[#F59E0B]/25 dark:bg-[#F59E0B]/10 dark:text-[#FCD34D]"
                    >
                      <span class="flex items-center gap-2">
                        ${DW.icon('user-minus', 'h-4 w-4')}
                        <span>Remove admin role (keep member account)</span>
                      </span>
                      ${DW.icon('chevron-right', 'h-3.5 w-3.5 opacity-60')}
                    </button>

                    <button
                      type="button"
                      id="dw-set-modal-delete"
                      ${isSelf || isBusy ? 'disabled' : ''}
                      class="flex h-10 w-full items-center justify-between rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 text-xs font-semibold text-[#B91C1C] transition-colors hover:bg-[#FEE2E2] disabled:opacity-45 dark:border-[#EF4444]/30 dark:bg-[#EF4444]/12 dark:text-[#FCA5A5] dark:hover:bg-[#EF4444]/20"
                    >
                      <span class="flex items-center gap-2">
                        ${DW.icon('trash-2', 'h-4 w-4')}
                        <span>Delete account completely</span>
                      </span>
                      ${DW.icon('chevron-right', 'h-3.5 w-3.5 opacity-60')}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          `;
        }

        // Full-size profile picture preview lightbox
        if (photoPreview) {
          html += `
            <div id="dw-set-photo-preview-modal" role="dialog" aria-modal="true" aria-label="Profile picture preview" class="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs">
              <div class="relative w-full max-w-sm overflow-hidden rounded-2xl border border-white/15 bg-[#16181D] shadow-2xl">
                <div class="flex items-center justify-between border-b border-white/10 px-4 py-3 text-white">
                  <div class="min-w-0">
                    <p class="truncate font-display text-sm font-bold">${DW.escapeHtml(photoPreview.title)}</p>
                    ${
                      photoPreview.subtitle
                        ? `<p class="truncate text-[11px] text-white/70">${DW.escapeHtml(photoPreview.subtitle)}</p>`
                        : ''
                    }
                  </div>
                  <button
                    type="button"
                    id="dw-set-photo-close"
                    aria-label="Close photo preview"
                    class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white/80 hover:bg-white/10 hover:text-white"
                  >
                    ${DW.icon('x', 'h-4 w-4')}
                  </button>
                </div>
                <div class="flex aspect-square items-center justify-center bg-[#0B0C0F] p-3">
                  <img
                    src="${DW.escapeHtml(photoPreview.url)}"
                    alt="${DW.escapeHtml(photoPreview.title)}"
                    class="max-h-full max-w-full rounded-xl object-contain"
                  />
                </div>
              </div>
            </div>
          `;
        }

        root.innerHTML = html;
        DW.renderIcons();

        const adminModal = document.getElementById('dw-set-admin-modal');
        if (adminModal && selectedRow) {
          adminModal.addEventListener('click', function (e) {
            if (e.target === adminModal) closeAdminDetailModal();
          });
          const closeBtn = document.getElementById('dw-set-admin-modal-close');
          const avatarBtn = document.getElementById('dw-set-modal-avatar-btn');
          const roleBtn = document.getElementById('dw-set-modal-role');
          const resetPwBtn = document.getElementById('dw-set-modal-reset-pw');
          const toggleBtn = document.getElementById('dw-set-modal-toggle');
          const removeBtn = document.getElementById('dw-set-modal-remove');
          const deleteBtn = document.getElementById('dw-set-modal-delete');

          if (closeBtn) closeBtn.addEventListener('click', closeAdminDetailModal);
          if (avatarBtn && selectedRow.avatar_url) {
            avatarBtn.addEventListener('click', function () {
              openPhotoPreviewModal(
                selectedRow.avatar_url,
                selectedRow.full_name || selectedRow.username || selectedRow.email || 'Administrator',
                `${selectedRow.role === 'super_admin' ? 'Super Admin' : 'Admin'}`
              );
            });
          }
          if (roleBtn) roleBtn.addEventListener('click', function () { handleChangeRole(selectedRow); });
          if (resetPwBtn) resetPwBtn.addEventListener('click', function () { handleResetAdminPassword(selectedRow); });
          if (toggleBtn) toggleBtn.addEventListener('click', function () { handleToggleActive(selectedRow); });
          if (removeBtn) removeBtn.addEventListener('click', function () { handleRemoveAdmin(selectedRow); });
          if (deleteBtn) deleteBtn.addEventListener('click', function () { handleDeleteUserCompletely(selectedRow); });
        }

        const photoModal = document.getElementById('dw-set-photo-preview-modal');
        if (photoModal) {
          photoModal.addEventListener('click', function (e) {
            if (e.target === photoModal) closePhotoPreviewModal();
          });
          const photoCloseBtn = document.getElementById('dw-set-photo-close');
          if (photoCloseBtn) photoCloseBtn.addEventListener('click', closePhotoPreviewModal);
        }
      }

      container.innerHTML = `
        <div class="max-w-4xl space-y-4 sm:space-y-5">
          <div id="dw-set-profile-wrap"></div>
          <div id="dw-set-team-wrap"></div>
        </div>
        <div id="dw-set-modal-root"></div>
      `;

      renderProfileSection();
      renderTeamSection();
      loadMyProfile();
      loadTeam();

      return {
        update: function () {
          renderProfileSection();
          renderTeamSection();
          renderOverlayModals();
        },
        unmount: function () {
          alive = false;
          window.removeEventListener('keydown', onWindowKeyDown);
          revokePendingPreview();
        },
      };
    },
  };
})(window);
