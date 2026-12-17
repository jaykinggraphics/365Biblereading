(function (global) {
  const DW = (global.DW = global.DW || {});
  DW.Pages = DW.Pages || {};

  DW.Pages.HomepageImagePage = {
    mount: function (container, ctx) {
      let alive = true;
      let previewSrc = DW.DEFAULT_HERO_IMAGE;
      let publishedUrl = '';
      let selectedFile = null;
      let statusText = 'The existing image will remain until you publish a replacement.';
      let publishing = false;
      let resetting = false;
      let blobUrl = null;
      let previewTheme = document.documentElement.classList.contains('dark') ? 'dark' : 'light';
      let meta = { x: 50, y: 50, scale: 1 };

      function clamp(val, min, max, fallback) {
        const n = Number(val);
        if (!Number.isFinite(n)) return fallback;
        return Math.max(min, Math.min(max, n));
      }

      function normalizeMeta(raw) {
        if (!raw) return { x: 50, y: 50, scale: 1 };
        try {
          const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
          return {
            x: Math.round(clamp(parsed && parsed.x, 0, 100, 50)),
            y: Math.round(clamp(parsed && parsed.y, 0, 100, 50)),
            scale: Math.round(clamp(parsed && parsed.scale, 1, 2, 1) * 100) / 100,
          };
        } catch {
          return { x: 50, y: 50, scale: 1 };
        }
      }

      function revokeBlobUrl() {
        if (blobUrl) {
          URL.revokeObjectURL(blobUrl);
          blobUrl = null;
        }
      }

      function applyPreviewTransform() {
        const frame = document.getElementById('dw-hp-frame');
        const img = document.getElementById('dw-hp-preview');
        const dot = document.getElementById('dw-hp-focal-dot');
        const xVal = document.getElementById('dw-hp-val-x');
        const yVal = document.getElementById('dw-hp-val-y');
        const scaleVal = document.getElementById('dw-hp-val-scale');
        const xIn = document.getElementById('dw-hp-in-x');
        const yIn = document.getElementById('dw-hp-in-y');
        const scaleIn = document.getElementById('dw-hp-in-scale');
        const lightBtn = document.getElementById('dw-hp-mode-light');
        const darkBtn = document.getElementById('dw-hp-mode-dark');

        if (frame) {
          frame.style.backgroundColor = previewTheme === 'dark' ? '#1b100b' : '#faf6ee';
        }
        if (img) {
          img.style.objectPosition = `${meta.x}% ${meta.y}%`;
          img.style.transformOrigin = `${meta.x}% ${meta.y}%`;
          img.style.transform = meta.scale > 1 ? `scale(${meta.scale})` : '';
        }
        if (dot) {
          dot.style.left = `${meta.x}%`;
          dot.style.top = `${meta.y}%`;
        }
        if (xVal) xVal.textContent = `${meta.x}%`;
        if (yVal) yVal.textContent = `${meta.y}%`;
        if (scaleVal) scaleVal.textContent = `${Math.round(meta.scale * 100)}%`;
        if (xIn && document.activeElement !== xIn) xIn.value = String(meta.x);
        if (yIn && document.activeElement !== yIn) yIn.value = String(meta.y);
        if (scaleIn && document.activeElement !== scaleIn) scaleIn.value = String(meta.scale);

        const activeCls = 'bg-[#8B3A0E] text-white dark:bg-[#EA6A2C]';
        const idleCls = 'text-[#756358] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:text-[#F4F5F7]';
        if (lightBtn) lightBtn.className = 'rounded-lg px-3 py-1 text-xs font-semibold transition-colors ' + (previewTheme === 'light' ? activeCls : idleCls);
        if (darkBtn) darkBtn.className = 'rounded-lg px-3 py-1 text-xs font-semibold transition-colors ' + (previewTheme === 'dark' ? activeCls : idleCls);
      }

      function updateView() {
        if (!alive) return;
        const img = document.getElementById('dw-hp-preview');
        const statusEl = document.getElementById('dw-hp-status');
        const btn = document.getElementById('dw-hp-publish');
        const resetDefaultBtn = document.getElementById('dw-hp-reset-default');
        if (img && img.getAttribute('src') !== previewSrc) {
          img.setAttribute('src', previewSrc);
        }
        if (statusEl) statusEl.textContent = statusText;
        if (btn) {
          btn.disabled = publishing || resetting;
          btn.innerHTML = `${DW.icon('upload', 'h-4 w-4')}<span>${publishing ? 'Publishing…' : 'Publish homepage image'}</span>`;
        }
        if (resetDefaultBtn) {
          resetDefaultBtn.disabled = publishing || resetting || (!publishedUrl && !selectedFile);
        }
        applyPreviewTransform();
        DW.renderIcons();
      }

      async function loadCurrentImage() {
        try {
          const { data, error } = await DW.sb
            .from('daily_word_site_settings')
            .select('setting_key,setting_value')
            .in('setting_key', ['homepage_hero_image_url', 'homepage_hero_image_meta']);
          if (error) throw error;
          if (!alive) return;
          revokeBlobUrl();
          const map = new Map();
          (data || []).forEach(function (row) {
            map.set(row.setting_key, row.setting_value);
          });
          publishedUrl = String(map.get('homepage_hero_image_url') || '').trim();
          meta = normalizeMeta(map.get('homepage_hero_image_meta'));
          if (publishedUrl) {
            previewSrc = publishedUrl;
            statusText = 'Current published homepage image.';
          } else {
            previewSrc = DW.DEFAULT_HERO_IMAGE;
            statusText = 'No custom image published; the default image is in use.';
          }
          updateView();
        } catch (err) {
          if (!alive) return;
          statusText = `Could not load image settings: ${err instanceof Error ? err.message : 'Error'}`;
          updateView();
        }
      }

      container.innerHTML = `
        <section class="max-w-3xl rounded-2xl border border-[#EAE0D8] bg-white p-5 dark:border-[#262932] dark:bg-[#16181D] sm:p-6">
          <div class="flex flex-wrap items-start justify-between gap-3 border-b border-[#F1E7DF] pb-5 dark:border-[#23262F]">
            <div>
              <h2 class="font-display text-lg font-bold text-[#542407] dark:text-[#F4F5F7]">
                Homepage hero image
              </h2>
              <p class="mt-1 text-sm text-[#756358] dark:text-[#9CA3AF]">
                Replace the public homepage hero image and fine-tune its focal point and zoom.
              </p>
            </div>
            <div class="inline-flex rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] p-0.5 dark:border-[#262932] dark:bg-[#101115]">
              <button type="button" id="dw-hp-mode-light" class="rounded-lg px-3 py-1 text-xs font-semibold transition-colors">Light</button>
              <button type="button" id="dw-hp-mode-dark" class="rounded-lg px-3 py-1 text-xs font-semibold transition-colors">Dark</button>
            </div>
          </div>

          <div class="mt-5 space-y-5">
            <div
              id="dw-hp-frame"
              title="Drag or click on the preview to set the focal point"
              class="relative cursor-crosshair select-none overflow-hidden rounded-2xl border border-[#EFE5DD] p-3 transition-colors dark:border-[#262932]"
            >
              <div class="relative overflow-hidden rounded-xl">
                <img
                  id="dw-hp-preview"
                  src="${DW.escapeHtml(previewSrc)}"
                  alt="Current homepage hero preview"
                  referrerpolicy="no-referrer"
                  draggable="false"
                  class="aspect-video w-full object-cover transition-transform duration-100"
                />
                <span
                  id="dw-hp-focal-dot"
                  aria-hidden="true"
                  class="pointer-events-none absolute h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[#8B3A0E]/80 shadow-md ring-2 ring-black/25 dark:bg-[#EA6A2C]/85"
                ></span>
              </div>
            </div>

            <div class="grid grid-cols-1 gap-4 rounded-xl border border-[#EFE5DD] bg-[#FAF6F3] p-4 dark:border-[#262932] dark:bg-[#101115] sm:grid-cols-3">
              <label class="space-y-1">
                <div class="flex items-center justify-between text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                  <span>Focal X</span>
                  <span id="dw-hp-val-x" class="tabular-nums text-[#8B3A0E] dark:text-[#FB923C]">50%</span>
                </div>
                <input id="dw-hp-in-x" type="range" min="0" max="100" step="1" class="w-full accent-[#8B3A0E] dark:accent-[#EA6A2C]" />
              </label>

              <label class="space-y-1">
                <div class="flex items-center justify-between text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                  <span>Focal Y</span>
                  <span id="dw-hp-val-y" class="tabular-nums text-[#8B3A0E] dark:text-[#FB923C]">50%</span>
                </div>
                <input id="dw-hp-in-y" type="range" min="0" max="100" step="1" class="w-full accent-[#8B3A0E] dark:accent-[#EA6A2C]" />
              </label>

              <label class="space-y-1">
                <div class="flex items-center justify-between text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                  <span>Zoom</span>
                  <span id="dw-hp-val-scale" class="tabular-nums text-[#8B3A0E] dark:text-[#FB923C]">100%</span>
                </div>
                <input id="dw-hp-in-scale" type="range" min="1" max="2" step="0.02" class="w-full accent-[#8B3A0E] dark:accent-[#EA6A2C]" />
              </label>
            </div>

            <div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <label class="block flex-1 space-y-1.5">
                <span class="flex items-center gap-1.5 text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">
                  ${DW.icon('image', 'h-3.5 w-3.5 text-[#8B3A0E] dark:text-[#FB923C]')}
                  <span>Select image (JPG, PNG or WEBP, up to 8 MB)</span>
                </span>
                <input
                  type="file"
                  id="dw-hp-file"
                  accept="image/jpeg,image/png,image/webp"
                  class="block w-full cursor-pointer rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 py-2 text-xs text-[#23150E] file:mr-3 file:rounded-lg file:border-0 file:bg-[#8B3A0E] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-[#702D09] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:file:bg-[#EA6A2C]"
                />
              </label>

              <div class="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  id="dw-hp-reset-crop"
                  class="inline-flex h-10 shrink-0 items-center justify-center rounded-xl border border-[#E7DCD4] bg-white px-3.5 text-xs font-semibold text-[#23150E] transition-colors hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36]"
                >Reset framing</button>

                <button
                  type="button"
                  id="dw-hp-reset-default"
                  class="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 text-xs font-semibold text-[#B91C1C] transition-colors hover:bg-[#FEE2E2] disabled:opacity-45 dark:border-[#EF4444]/30 dark:bg-[#EF4444]/12 dark:text-[#FCA5A5]"
                >
                  ${DW.icon('rotate-ccw', 'h-3.5 w-3.5')}
                  <span>Use default</span>
                </button>

                <button
                  type="button"
                  id="dw-hp-publish"
                  class="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#8B3A0E] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#702D09] disabled:opacity-50 dark:bg-[#EA6A2C] dark:hover:bg-[#F27B40]"
                >
                  ${DW.icon('upload', 'h-4 w-4')}
                  <span>Publish homepage image</span>
                </button>
              </div>
            </div>

            <p id="dw-hp-status" role="status" class="text-xs text-[#756358] dark:text-[#9CA3AF]">
              ${DW.escapeHtml(statusText)}
            </p>
          </div>
        </section>
      `;
      DW.renderIcons();

      const imgEl = document.getElementById('dw-hp-preview');
      const frameEl = document.getElementById('dw-hp-frame');
      if (imgEl) {
        imgEl.addEventListener('error', function () {
          previewSrc = DW.DEFAULT_HERO_IMAGE;
          if (imgEl.getAttribute('src') !== DW.DEFAULT_HERO_IMAGE) {
            imgEl.setAttribute('src', DW.DEFAULT_HERO_IMAGE);
          }
        });
      }

      if (frameEl) {
        let dragging = false;
        function updateFocalFromPointer(e) {
          const rect = (imgEl || frameEl).getBoundingClientRect();
          if (!rect.width || !rect.height) return;
          meta.x = Math.round(clamp(((e.clientX - rect.left) / rect.width) * 100, 0, 100, 50));
          meta.y = Math.round(clamp(((e.clientY - rect.top) / rect.height) * 100, 0, 100, 50));
          applyPreviewTransform();
        }
        frameEl.addEventListener('pointerdown', function (e) {
          dragging = true;
          updateFocalFromPointer(e);
        });
        window.addEventListener('pointermove', function (e) {
          if (dragging && alive) updateFocalFromPointer(e);
        });
        window.addEventListener('pointerup', function () {
          dragging = false;
        });
      }

      document.getElementById('dw-hp-mode-light').addEventListener('click', function () {
        previewTheme = 'light';
        applyPreviewTransform();
      });
      document.getElementById('dw-hp-mode-dark').addEventListener('click', function () {
        previewTheme = 'dark';
        applyPreviewTransform();
      });

      document.getElementById('dw-hp-in-x').addEventListener('input', function (e) {
        meta.x = Math.round(clamp(e.target.value, 0, 100, 50));
        applyPreviewTransform();
      });
      document.getElementById('dw-hp-in-y').addEventListener('input', function (e) {
        meta.y = Math.round(clamp(e.target.value, 0, 100, 50));
        applyPreviewTransform();
      });
      document.getElementById('dw-hp-in-scale').addEventListener('input', function (e) {
        meta.scale = Math.round(clamp(e.target.value, 1, 2, 1) * 100) / 100;
        applyPreviewTransform();
      });
      document.getElementById('dw-hp-reset-crop').addEventListener('click', function () {
        meta = { x: 50, y: 50, scale: 1 };
        applyPreviewTransform();
      });

      document.getElementById('dw-hp-file').addEventListener('change', function (e) {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        if (
          ['image/jpeg', 'image/png', 'image/webp'].indexOf(file.type) === -1 ||
          file.size > 8 * 1024 * 1024
        ) {
          statusText = 'Choose a JPG, PNG or WEBP image no larger than 8 MB.';
          selectedFile = null;
          e.target.value = '';
          updateView();
          return;
        }
        revokeBlobUrl();
        blobUrl = URL.createObjectURL(file);
        selectedFile = file;
        previewSrc = blobUrl;
        statusText = 'Image selected. Publish it to update the homepage.';
        updateView();
      });

      document.getElementById('dw-hp-publish').addEventListener('click', function () {
        if (!selectedFile && !publishedUrl) {
          ctx.onNotice('Choose an image first.', true);
          return;
        }
        ctx.onAskConfirm({
          title: 'Change homepage image?',
          message: 'Are you sure you want to publish these homepage image changes?',
          tone: 'primary',
          acceptLabel: 'Yes',
          cancelLabel: 'No',
          onConfirm: async function () {
        publishing = true;
        updateView();
        try {
          let targetUrl = publishedUrl;
          if (selectedFile) {
            const safeName = selectedFile.name.toLowerCase().replace(/[^a-z0-9.-]+/g, '-');
            const path = `homepage/${Date.now()}-${safeName}`;
            const { error: uploadError } = await DW.sb.storage
              .from('daily-word-site-assets')
              .upload(path, selectedFile, {
                cacheControl: '3600',
                contentType: selectedFile.type,
                upsert: false,
              });
            if (uploadError) throw uploadError;

            const { data } = DW.sb.storage.from('daily-word-site-assets').getPublicUrl(path);
            targetUrl = data.publicUrl;
          }

          const nowIso = new Date().toISOString();
          const metaPayload = JSON.stringify({
            objectPosition: `${meta.x}% ${meta.y}%`,
            x: meta.x,
            y: meta.y,
            scale: meta.scale,
          });
          const { error: saveError } = await DW.sb.from('daily_word_site_settings').upsert(
            [
              {
                setting_key: 'homepage_hero_image_url',
                setting_value: targetUrl,
                updated_by: ctx.adminUserId,
                updated_at: nowIso,
              },
              {
                setting_key: 'homepage_hero_image_meta',
                setting_value: metaPayload,
                updated_by: ctx.adminUserId,
                updated_at: nowIso,
              },
            ],
            { onConflict: 'setting_key' }
          );
          if (saveError) throw saveError;

          revokeBlobUrl();
          publishedUrl = targetUrl;
          previewSrc = targetUrl;
          selectedFile = null;
          const fileInput = document.getElementById('dw-hp-file');
          if (fileInput) fileInput.value = '';
          statusText = 'Published successfully. Refresh the public homepage to see the updated image and framing.';
          ctx.onAskConfirm({
            title: 'Homepage image updated',
            message: 'You have successfully changed the homepage image.',
            tone: 'success',
            hideCancel: true,
            acceptLabel: 'OK',
            onConfirm: async function () {},
          });
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Upload failed.';
          ctx.onNotice(`Image could not be published: ${msg}`, true);
          statusText = msg;
        } finally {
          publishing = false;
          updateView();
        }
          },
        });
      });

      document.getElementById('dw-hp-reset-default').addEventListener('click', async function () {
        resetting = true;
        updateView();
        try {
          const { error } = await DW.sb
            .from('daily_word_site_settings')
            .delete()
            .in('setting_key', ['homepage_hero_image_url', 'homepage_hero_image_meta']);
          if (error) throw error;
          revokeBlobUrl();
          publishedUrl = '';
          selectedFile = null;
          meta = { x: 50, y: 50, scale: 1 };
          previewSrc = DW.DEFAULT_HERO_IMAGE;
          const fileInput = document.getElementById('dw-hp-file');
          if (fileInput) fileInput.value = '';
          statusText = 'Reset to the default homepage image.';
          ctx.onNotice('Homepage hero image reset to default.');
        } catch (err) {
          ctx.onNotice(`Could not reset homepage image: ${err instanceof Error ? err.message : 'Error'}`, true);
        } finally {
          resetting = false;
          updateView();
        }
      });

      loadCurrentImage();

      return {
        unmount: function () {
          alive = false;
          revokeBlobUrl();
        },
      };
    },
  };
})(window);
