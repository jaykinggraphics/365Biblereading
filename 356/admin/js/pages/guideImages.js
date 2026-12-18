(function (global) {
  const DW = (global.DW = global.DW || {});
  DW.Pages = DW.Pages || {};

  const MAX_VIDEO_CLIPS = 25;
  const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB per clip
  const MAX_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB per slide

  const VIDEO_STORAGE_SQL = `insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'daily-word-site-assets',
  'daily-word-site-assets',
  true,
  52428800,
  array['image/jpeg','image/png','image/webp','video/mp4','video/webm','video/quicktime']
)
on conflict (id) do update set
  public = true,
  file_size_limit = greatest(coalesce(storage.buckets.file_size_limit, 0), 52428800),
  allowed_mime_types = array['image/jpeg','image/png','image/webp','video/mp4','video/webm','video/quicktime'];

drop policy if exists "Active admins upload site assets" on storage.objects;
create policy "Active admins upload site assets"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'daily-word-site-assets'
  and exists (select 1 from public.daily_word_admins a where a.user_id = auth.uid() and a.active = true)
);

drop policy if exists "Public can view site assets" on storage.objects;
create policy "Public can view site assets"
on storage.objects for select to public
using (bucket_id = 'daily-word-site-assets');`;

  DW.Pages.GuideImagesPage = {
    mount: function (container, ctx) {
      let alive = true;
      let activeTab = 'videos';
      let videos = [];
      let slides = [];
      let videoStatus = 'Loading tutorial videos…';
      let slideStatus = 'Loading current guide slides…';
      let videoUploadHelp = '';
      let loading = true;
      let publishing = false;
      let clearing = false;

      function revokeItemBlob(item) {
        if (item && item.blobUrl) {
          try {
            URL.revokeObjectURL(item.blobUrl);
          } catch {}
          item.blobUrl = '';
        }
      }

      function revokeAllBlobs(list) {
        (list || []).forEach(revokeItemBlob);
      }

      function formatMb(bytes) {
        if (!bytes || typeof bytes !== 'number') return '';
        return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
      }

      function inferVideoMime(file) {
        const rawType = String((file && file.type) || '').toLowerCase().split(';')[0].trim();
        const name = String((file && file.name) || '').toLowerCase();
        if (rawType === 'video/webm' || name.endsWith('.webm')) return 'video/webm';
        if (rawType === 'video/quicktime' || name.endsWith('.mov')) return 'video/quicktime';
        if (
          rawType === 'video/mp4' ||
          rawType === 'video/x-m4v' ||
          rawType === 'application/mp4' ||
          /\.(mp4|m4v)$/i.test(name)
        ) {
          return 'video/mp4';
        }
        if (rawType && rawType.startsWith('video/')) {
          return 'video/mp4';
        }
        return 'video/mp4';
      }

      function validateVideoFile(file) {
        if (!file) return 'No video file was provided.';
        const rawType = String(file.type || '').toLowerCase().split(';')[0].trim();
        const name = String(file.name || '').toLowerCase();
        const validType =
          rawType.startsWith('video/') ||
          rawType === 'application/mp4' ||
          /\.(mp4|webm|mov|m4v|3gp|mkv)$/i.test(name);
        if (!validType) {
          return `"${file.name}" is not a recognized video file (use MP4, WEBM, or MOV).`;
        }
        if (file.size <= 0) {
          return `"${file.name}" appears to be empty.`;
        }
        if (file.size > MAX_VIDEO_BYTES) {
          return `"${file.name}" is ${formatMb(file.size)} (maximum per clip is 50.0 MB).`;
        }
        return '';
      }

      function parseList(rawValue, prefix) {
        if (!rawValue) return [];
        try {
          const parsed = typeof rawValue === 'string' ? JSON.parse(rawValue) : rawValue;
          if (!Array.isArray(parsed)) return [];
          return parsed
            .filter(function (item) {
              return item && typeof item.url === 'string' && item.url.trim().length > 0;
            })
            .map(function (item, idx) {
              return {
                id: String(item.id || `${prefix}-${Date.now()}-${idx}`),
                url: String(item.url).trim(),
                title: String(item.title || '').trim(),
                caption: String(item.caption || '').trim(),
                file: null,
                blobUrl: '',
                sizeBytes: 0,
              };
            });
        } catch {
          return [];
        }
      }

      async function loadMedia() {
        loading = true;
        render();
        try {
          const { data, error } = await DW.sb
            .from('daily_word_site_settings')
            .select('setting_key,setting_value')
            .in('setting_key', ['site_guide_videos', 'site_guide_slides']);
          if (error) throw error;
          if (!alive) return;

          let rawVideos = null;
          let rawSlides = null;
          (data || []).forEach(function (row) {
            if (row && row.setting_key === 'site_guide_videos') rawVideos = row.setting_value;
            if (row && row.setting_key === 'site_guide_slides') rawSlides = row.setting_value;
          });

          revokeAllBlobs(videos);
          revokeAllBlobs(slides);
          videos = parseList(rawVideos, 'video');
          slides = parseList(rawSlides, 'slide');

          videoStatus =
            videos.length > 0
              ? `${videos.length} tutorial video clip${videos.length === 1 ? '' : 's'} currently published.`
              : 'No tutorial videos published yet. Upload up to 15+ lightweight clips below.';

          slideStatus =
            slides.length > 0
              ? `${slides.length} slide${slides.length === 1 ? '' : 's'} currently published on the guide page.`
              : 'No guide slides published yet. Add images below to create the walkthrough carousel.';
        } catch (err) {
          if (!alive) return;
          const msg = err instanceof Error ? err.message : 'Error';
          videoStatus = `Could not load tutorial videos: ${msg}`;
          slideStatus = `Could not load guide slides: ${msg}`;
        } finally {
          loading = false;
          render();
        }
      }

      function moveItem(kind, index, delta) {
        const list = kind === 'videos' ? videos : slides;
        const nextIndex = index + delta;
        if (nextIndex < 0 || nextIndex >= list.length) return;
        const copy = list.slice();
        const moved = copy.splice(index, 1)[0];
        copy.splice(nextIndex, 0, moved);
        if (kind === 'videos') {
          videos = copy;
          videoStatus = 'Video part order updated. Click Publish tutorial videos to save.';
        } else {
          slides = copy;
          slideStatus = 'Slide order updated. Click Publish guide slides to save.';
        }
        render();
      }

      function removeItem(kind, index) {
        if (kind === 'videos') {
          const target = videos[index];
          if (!target) return;
          revokeItemBlob(target);
          videos = videos.filter(function (_, i) {
            return i !== index;
          });
          videoStatus = 'Video clip removed from list. Publish changes to save.';
        } else {
          const target = slides[index];
          if (!target) return;
          revokeItemBlob(target);
          slides = slides.filter(function (_, i) {
            return i !== index;
          });
          slideStatus = 'Slide removed from list. Publish changes to save.';
        }
        render();
      }

      function handleVideoFilesSelected(fileList) {
        const files = Array.from(fileList || []);
        if (!files.length) return;
        videoUploadHelp = '';
        let addedCount = 0;
        const rejectionReasons = [];
        let capReached = false;

        files.forEach(function (file, idx) {
          if (videos.length >= MAX_VIDEO_CLIPS) {
            capReached = true;
            return;
          }
          const validationError = validateVideoFile(file);
          if (validationError) {
            rejectionReasons.push(validationError);
            return;
          }
          const blobUrl = URL.createObjectURL(file);
          const partNum = videos.length + 1;
          videos.push({
            id: `video-${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${idx}`,
            url: blobUrl,
            title: `Part ${partNum}`,
            caption: '',
            file: file,
            blobUrl: blobUrl,
            sizeBytes: file.size,
          });
          addedCount += 1;
        });

        if (addedCount > 0) {
          videoStatus = `${addedCount} video clip${addedCount === 1 ? '' : 's'} added. Reorder or name each part, then click Publish tutorial videos.`;
        }
        if (rejectionReasons.length > 0) {
          const reasonMsg = rejectionReasons[0] + (rejectionReasons.length > 1 ? ` (+${rejectionReasons.length - 1} more skipped)` : '');
          videoStatus = reasonMsg;
          ctx.onNotice(reasonMsg, true);
        }
        if (capReached) {
          ctx.onNotice(`You can add up to ${MAX_VIDEO_CLIPS} tutorial video parts.`, true);
        }
        render();
      }

      function handleSlideFilesSelected(fileList) {
        const files = Array.from(fileList || []);
        if (!files.length) return;
        let addedCount = 0;
        let rejectedCount = 0;

        files.forEach(function (file, idx) {
          if (
            ['image/jpeg', 'image/png', 'image/webp'].indexOf(file.type) === -1 ||
            file.size > MAX_IMAGE_BYTES
          ) {
            rejectedCount += 1;
            return;
          }
          const blobUrl = URL.createObjectURL(file);
          slides.push({
            id: `slide-${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${idx}`,
            url: blobUrl,
            title: '',
            caption: '',
            file: file,
            blobUrl: blobUrl,
            sizeBytes: file.size,
          });
          addedCount += 1;
        });

        if (addedCount > 0) {
          slideStatus = `${addedCount} slide${addedCount === 1 ? '' : 's'} added. Reorder or add optional captions, then click Publish guide slides.`;
        }
        if (rejectedCount > 0) {
          ctx.onNotice(
            `${rejectedCount} file${rejectedCount === 1 ? ' was' : 's were'} skipped (use JPG, PNG or WEBP up to 8 MB).`,
            true
          );
        }
        render();
      }

      async function publishVideos() {
        publishing = true;
        videoUploadHelp = '';
        render();
        const statusEl = document.getElementById('dw-guide-status');
        try {
          const pendingTotal = videos.filter(function (v) {
            return Boolean(v.file);
          }).length;
          let uploadedSoFar = 0;
          const preparedVideos = [];

          for (let i = 0; i < videos.length; i += 1) {
            const clip = videos[i];
            let finalUrl = clip.url;

            if (clip.file) {
              uploadedSoFar += 1;
              const progressMsg = `Uploading video ${uploadedSoFar} of ${pendingTotal} (${clip.file.name}, ${formatMb(clip.file.size)})…`;
              videoStatus = progressMsg;
              if (statusEl) statusEl.textContent = progressMsg;

              const baseName = String(clip.file.name || 'tutorial.mp4')
                .toLowerCase()
                .replace(/[^a-z0-9.-]+/g, '-')
                .replace(/\.(m4v|3gp|mkv)$/i, '.mp4');
              const safeName = /\.(mp4|webm|mov)$/i.test(baseName) ? baseName : `${baseName}.mp4`;
              const path = `guide-videos/${Date.now()}-${i}-${safeName}`;
              const { error: uploadError } = await DW.sb.storage
                .from('daily-word-site-assets')
                .upload(path, clip.file, {
                  cacheControl: '3600',
                  contentType: inferVideoMime(clip.file),
                  upsert: true,
                });
              if (uploadError) throw uploadError;

              const { data } = DW.sb.storage.from('daily-word-site-assets').getPublicUrl(path);
              finalUrl = data.publicUrl;
            }

            preparedVideos.push({
              id: clip.id,
              url: finalUrl,
              title: String(clip.title || '').trim() || `Part ${i + 1}`,
              caption: String(clip.caption || '').trim(),
            });
          }

          const nowIso = new Date().toISOString();
          const { error: saveError } = await DW.sb.from('daily_word_site_settings').upsert(
            [
              {
                setting_key: 'site_guide_videos',
                setting_value: JSON.stringify(preparedVideos),
                updated_by: ctx.adminUserId,
                updated_at: nowIso,
              },
            ],
            { onConflict: 'setting_key' }
          );
          if (saveError) throw saveError;

          revokeAllBlobs(videos);
          videos = parseList(preparedVideos, 'video');
          videoUploadHelp = '';
          videoStatus =
            videos.length > 0
              ? `Published ${videos.length} tutorial video clip${videos.length === 1 ? '' : 's'} successfully.`
              : 'Published empty video tutorial list.';
          ctx.onAskConfirm({
            title: 'Tutorial videos published',
            message: 'Your multi-part motion video tutorial is now live on the guide page.',
            tone: 'success',
            hideCancel: true,
            acceptLabel: 'OK',
            onConfirm: async function () {},
          });
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err || 'Upload failed.');
          const lower = msg.toLowerCase();
          if (/mime|type|not supported|exceeded|maximum allowed size|413|payload|row-level security|policy|bucket/i.test(lower)) {
            videoUploadHelp =
              'Supabase Storage rejected the video upload (' + msg + '). Run the one-time Video Storage SQL in Supabase SQL Editor so the daily-word-site-assets bucket allows MP4/WEBM/MOV videos up to 50 MB.';
          } else {
            videoUploadHelp = 'Video upload failed: ' + msg;
          }
          ctx.onNotice(`Could not publish tutorial videos: ${msg}`, true);
          videoStatus = msg;
        } finally {
          publishing = false;
          render();
        }
      }

      async function publishSlides() {
        publishing = true;
        render();
        try {
          const preparedSlides = [];
          for (let i = 0; i < slides.length; i += 1) {
            const slide = slides[i];
            let finalUrl = slide.url;

            if (slide.file) {
              const safeName = slide.file.name.toLowerCase().replace(/[^a-z0-9.-]+/g, '-');
              const path = `guide/${Date.now()}-${i}-${safeName}`;
              const { error: uploadError } = await DW.sb.storage
                .from('daily-word-site-assets')
                .upload(path, slide.file, {
                  cacheControl: '3600',
                  contentType: slide.file.type,
                  upsert: false,
                });
              if (uploadError) throw uploadError;

              const { data } = DW.sb.storage.from('daily-word-site-assets').getPublicUrl(path);
              finalUrl = data.publicUrl;
            }

            preparedSlides.push({
              id: slide.id,
              url: finalUrl,
              title: String(slide.title || '').trim(),
              caption: String(slide.caption || '').trim(),
            });
          }

          const nowIso = new Date().toISOString();
          const { error: saveError } = await DW.sb.from('daily_word_site_settings').upsert(
            [
              {
                setting_key: 'site_guide_slides',
                setting_value: JSON.stringify(preparedSlides),
                updated_by: ctx.adminUserId,
                updated_at: nowIso,
              },
            ],
            { onConflict: 'setting_key' }
          );
          if (saveError) throw saveError;

          revokeAllBlobs(slides);
          slides = parseList(preparedSlides, 'slide');
          slideStatus =
            slides.length > 0
              ? `Published ${slides.length} guide slide${slides.length === 1 ? '' : 's'} successfully.`
              : 'Published empty slide list.';
          ctx.onAskConfirm({
            title: 'Guide slides published',
            message: 'Your walkthrough carousel images are now live on the public guide page.',
            tone: 'success',
            hideCancel: true,
            acceptLabel: 'OK',
            onConfirm: async function () {},
          });
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Upload failed.';
          ctx.onNotice(`Could not publish guide slides: ${msg}`, true);
          slideStatus = msg;
        } finally {
          publishing = false;
          render();
        }
      }

      async function clearCurrentTab(kind) {
        clearing = true;
        render();
        const isVideo = kind === 'videos';
        const settingKey = isVideo ? 'site_guide_videos' : 'site_guide_slides';
        try {
          const { error } = await DW.sb
            .from('daily_word_site_settings')
            .delete()
            .eq('setting_key', settingKey);
          if (error) throw error;

          if (isVideo) {
            revokeAllBlobs(videos);
            videos = [];
            videoStatus = 'All tutorial videos cleared.';
            ctx.onNotice('All tutorial videos have been removed.');
          } else {
            revokeAllBlobs(slides);
            slides = [];
            slideStatus = 'All guide slides cleared.';
            ctx.onNotice('All guide slides have been removed.');
          }
        } catch (err) {
          ctx.onNotice(
            `Could not clear ${isVideo ? 'tutorial videos' : 'guide slides'}: ${err instanceof Error ? err.message : 'Error'}`,
            true
          );
        } finally {
          clearing = false;
          render();
        }
      }

      function render() {
        if (!alive) return;
        const busy = publishing || clearing;
        const isVideos = activeTab === 'videos';
        const currentList = isVideos ? videos : slides;
        const currentStatus = isVideos ? videoStatus : slideStatus;
        const previewHref = isVideos ? '../guide.html?tab=videos' : '../guide.html?tab=slides';

        container.innerHTML = `
          <section class="max-w-4xl rounded-2xl border border-[#EAE0D8] bg-white p-5 dark:border-[#262932] dark:bg-[#16181D] sm:p-6">
            <div class="flex flex-wrap items-start justify-between gap-3 border-b border-[#F1E7DF] pb-5 dark:border-[#23262F]">
              <div>
                <h2 class="font-display text-lg font-bold text-[#542407] dark:text-[#F4F5F7]">
                  Website walkthrough guide &amp; videos
                </h2>
                <p class="mt-1 text-sm text-[#756358] dark:text-[#9CA3AF]">
                  Manage both the multi-part motion video tutorial (10–15+ lightweight clips) and the swipeable carousel slides for visitors before launch.
                </p>
              </div>
              <a
                href="${previewHref}"
                target="_blank"
                rel="noopener noreferrer"
                class="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 text-xs font-semibold text-[#542407] transition-colors hover:bg-[#F3ECE6] dark:border-[#262932] dark:bg-[#101115] dark:text-[#F4F5F7] dark:hover:bg-[#1F2229]"
              >
                ${DW.icon('external-link', 'h-3.5 w-3.5 text-[#8B3A0E] dark:text-[#FB923C]')}
                <span>${isVideos ? 'Preview video tutorial' : 'Preview carousel slides'}</span>
              </a>
            </div>

            <div class="mt-4 inline-flex flex-wrap gap-1.5 rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] p-1 dark:border-[#262932] dark:bg-[#101115]">
              <button
                type="button"
                data-guide-admin-tab="videos"
                ${busy ? 'disabled' : ''}
                class="inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                  isVideos
                    ? 'bg-[#8B3A0E] text-white dark:bg-[#EA6A2C]'
                    : 'text-[#6A5A50] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:text-[#F4F5F7]'
                }"
              >
                ${DW.icon('film', 'h-3.5 w-3.5')}
                <span>Video Tutorial (${videos.length})</span>
              </button>
              <button
                type="button"
                data-guide-admin-tab="slides"
                ${busy ? 'disabled' : ''}
                class="inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                  !isVideos
                    ? 'bg-[#8B3A0E] text-white dark:bg-[#EA6A2C]'
                    : 'text-[#6A5A50] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:text-[#F4F5F7]'
                }"
              >
                ${DW.icon('images', 'h-3.5 w-3.5')}
                <span>Carousel Slides (${slides.length})</span>
              </button>
            </div>

            <div class="mt-5 space-y-5">
              ${
                isVideos
                  ? `<div class="rounded-xl border border-dashed border-[#D8C5B6] bg-[#FAF6F3] p-4 dark:border-[#343947] dark:bg-[#101115]">
                      <label class="block space-y-2">
                        <span class="flex items-center gap-1.5 text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">
                          ${DW.icon('video', 'h-4 w-4 text-[#8B3A0E] dark:text-[#FB923C]')}
                          <span>Add tutorial video clips (select multiple MP4, WEBM or MOV files up to 50 MB each · auto-plays Part 1 to Part ${MAX_VIDEO_CLIPS})</span>
                        </span>
                        <input
                          type="file"
                          id="dw-guide-video-files"
                          accept="video/*,.mp4,.webm,.mov,.m4v"
                          multiple
                          ${busy ? 'disabled' : ''}
                          class="block w-full cursor-pointer rounded-xl border border-[#E7DCD4] bg-white px-3 py-2 text-xs text-[#23150E] file:mr-3 file:rounded-lg file:border-0 file:bg-[#8B3A0E] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-[#702D09] dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:file:bg-[#EA6A2C]"
                        />
                      </label>
                    </div>
                    ${
                      videoUploadHelp
                        ? `<div class="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-xs text-[#991B1B] dark:border-[#EF4444]/30 dark:bg-[#EF4444]/10 dark:text-[#FCA5A5]">
                            <p class="font-semibold">${DW.escapeHtml(videoUploadHelp)}</p>
                            <div class="mt-2.5 flex flex-wrap items-center gap-2">
                              <button type="button" id="dw-guide-copy-video-sql" class="inline-flex items-center gap-1.5 rounded-lg border border-[#FECACA] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#991B1B] hover:bg-[#FEE2E2] dark:border-[#EF4444]/40 dark:bg-[#16181D] dark:text-[#FCA5A5]">
                                ${DW.icon('copy', 'h-3.5 w-3.5')}
                                <span>Copy Video Storage SQL</span>
                              </button>
                              <span class="text-[11px] opacity-85">Paste &amp; run in Supabase SQL Editor, then publish again.</span>
                            </div>
                          </div>`
                        : ''
                    }`
                  : `<div class="rounded-xl border border-dashed border-[#D8C5B6] bg-[#FAF6F3] p-4 dark:border-[#343947] dark:bg-[#101115]">
                      <label class="block space-y-2">
                        <span class="flex items-center gap-1.5 text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">
                          ${DW.icon('images', 'h-4 w-4 text-[#8B3A0E] dark:text-[#FB923C]')}
                          <span>Add slide images (select one or multiple JPG, PNG or WEBP files, up to 8 MB each)</span>
                        </span>
                        <input
                          type="file"
                          id="dw-guide-files"
                          accept="image/jpeg,image/png,image/webp"
                          multiple
                          ${busy ? 'disabled' : ''}
                          class="block w-full cursor-pointer rounded-xl border border-[#E7DCD4] bg-white px-3 py-2 text-xs text-[#23150E] file:mr-3 file:rounded-lg file:border-0 file:bg-[#8B3A0E] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-[#702D09] dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:file:bg-[#EA6A2C]"
                        />
                      </label>
                    </div>`
              }

              ${
                loading
                  ? `<div class="rounded-xl border border-[#EFE5DD] bg-[#FAF6F3] p-8 text-center text-sm text-[#756358] dark:border-[#262932] dark:bg-[#101115] dark:text-[#9CA3AF]">Loading walkthrough media…</div>`
                  : currentList.length === 0
                  ? `<div class="rounded-xl border border-[#EFE5DD] bg-[#FAF6F3] p-8 text-center text-sm text-[#756358] dark:border-[#262932] dark:bg-[#101115] dark:text-[#9CA3AF]">${
                      isVideos
                        ? 'No tutorial video clips added yet. Select your 10–15 short video parts above to build the motion walkthrough.'
                        : 'No walkthrough slides added yet. Select images above to build your carousel.'
                    }</div>`
                  : `<div class="space-y-3">
                      ${currentList
                        .map(function (item, idx) {
                          const labelPrefix = isVideos ? `Part ${idx + 1}` : `Slide ${idx + 1}`;
                          const sizeLabel = item.sizeBytes ? ` · ${formatMb(item.sizeBytes)}` : '';
                          return `
                            <article class="flex flex-col gap-4 rounded-xl border border-[#EFE5DD] bg-[#FAF6F3] p-3.5 dark:border-[#262932] dark:bg-[#101115] sm:flex-row sm:items-start">
                              <div class="relative w-full shrink-0 overflow-hidden rounded-lg border border-[#E7DCD4] bg-${isVideos ? 'black' : 'white'} dark:border-[#2A2E39] dark:bg-${isVideos ? 'black' : '[#16181D]'} sm:w-48">
                                ${
                                  isVideos
                                    ? `<video
                                        src="${DW.escapeHtml(item.url)}"
                                        controls
                                        preload="metadata"
                                        playsinline
                                        class="aspect-video w-full object-contain"
                                      ></video>`
                                    : `<img
                                        src="${DW.escapeHtml(item.url)}"
                                        alt="${DW.escapeHtml(item.title || labelPrefix)}"
                                        referrerpolicy="no-referrer"
                                        class="aspect-video w-full object-contain"
                                      />`
                                }
                              </div>

                              <div class="min-w-0 flex-1 space-y-2.5">
                                <div class="flex flex-wrap items-center justify-between gap-2">
                                  <span class="text-xs font-bold text-[#8B3A0E] dark:text-[#FB923C]">
                                    ${labelPrefix}${sizeLabel}${item.file ? ' · Pending upload' : ''}
                                  </span>
                                  <div class="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      data-guide-move-up="${idx}"
                                      ${idx === 0 || busy ? 'disabled' : ''}
                                      title="Move earlier"
                                      class="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E7DCD4] bg-white text-[#23150E] transition-colors hover:bg-[#F3ECE6] disabled:opacity-40 dark:border-[#2F333E] dark:bg-[#1A1D24] dark:text-[#F4F5F7]"
                                    >
                                      ${DW.icon('arrow-up', 'h-3.5 w-3.5')}
                                    </button>
                                    <button
                                      type="button"
                                      data-guide-move-down="${idx}"
                                      ${idx === currentList.length - 1 || busy ? 'disabled' : ''}
                                      title="Move later"
                                      class="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E7DCD4] bg-white text-[#23150E] transition-colors hover:bg-[#F3ECE6] disabled:opacity-40 dark:border-[#2F333E] dark:bg-[#1A1D24] dark:text-[#F4F5F7]"
                                    >
                                      ${DW.icon('arrow-down', 'h-3.5 w-3.5')}
                                    </button>
                                    <button
                                      type="button"
                                      data-guide-remove="${idx}"
                                      ${busy ? 'disabled' : ''}
                                      title="Remove"
                                      class="inline-flex h-8 items-center gap-1 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-2.5 text-xs font-semibold text-[#B91C1C] transition-colors hover:bg-[#FEE2E2] disabled:opacity-40 dark:border-[#EF4444]/30 dark:bg-[#EF4444]/12 dark:text-[#FCA5A5]"
                                    >
                                      ${DW.icon('trash-2', 'h-3.5 w-3.5')}
                                      <span>Remove</span>
                                    </button>
                                  </div>
                                </div>

                                <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                  <input
                                    type="text"
                                    data-guide-title="${idx}"
                                    value="${DW.escapeHtml(item.title)}"
                                    placeholder="${
                                      isVideos
                                        ? `Part title (e.g. Part ${idx + 1}: Getting Started)`
                                        : 'Optional slide title (e.g. Step 1: Daily Reading)'
                                    }"
                                    ${busy ? 'disabled' : ''}
                                    class="h-9 w-full rounded-lg border border-[#E7DCD4] bg-white px-3 text-xs text-[#23150E] placeholder-[#9A897E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:placeholder-[#6B7280] dark:focus:border-[#FB923C]"
                                  />
                                  <input
                                    type="text"
                                    data-guide-caption="${idx}"
                                    value="${DW.escapeHtml(item.caption)}"
                                    placeholder="Optional short description"
                                    ${busy ? 'disabled' : ''}
                                    class="h-9 w-full rounded-lg border border-[#E7DCD4] bg-white px-3 text-xs text-[#23150E] placeholder-[#9A897E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:placeholder-[#6B7280] dark:focus:border-[#FB923C]"
                                  />
                                </div>
                              </div>
                            </article>
                          `;
                        })
                        .join('')}
                    </div>`
              }

              <div class="flex flex-wrap items-center justify-between gap-3 border-t border-[#F1E7DF] pt-4 dark:border-[#23262F]">
                <p id="dw-guide-status" role="status" class="text-xs text-[#756358] dark:text-[#9CA3AF]">
                  ${DW.escapeHtml(currentStatus)}
                </p>

                <div class="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    id="dw-guide-clear"
                    ${busy || currentList.length === 0 ? 'disabled' : ''}
                    class="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 text-xs font-semibold text-[#B91C1C] transition-colors hover:bg-[#FEE2E2] disabled:opacity-45 dark:border-[#EF4444]/30 dark:bg-[#EF4444]/12 dark:text-[#FCA5A5]"
                  >
                    ${DW.icon('trash-2', 'h-3.5 w-3.5')}
                    <span>Clear all</span>
                  </button>

                  <button
                    type="button"
                    id="dw-guide-publish"
                    ${busy ? 'disabled' : ''}
                    class="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#8B3A0E] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#702D09] disabled:opacity-50 dark:bg-[#EA6A2C] dark:hover:bg-[#F27B40]"
                  >
                    ${DW.icon('upload', 'h-4 w-4')}
                    <span>${
                      publishing
                        ? 'Publishing…'
                        : isVideos
                        ? 'Publish tutorial videos'
                        : 'Publish guide slides'
                    }</span>
                  </button>
                </div>
              </div>
            </div>
          </section>
        `;

        DW.renderIcons();

        container.querySelectorAll('[data-guide-admin-tab]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            const nextTab = btn.getAttribute('data-guide-admin-tab');
            if (nextTab === 'videos' || nextTab === 'slides') {
              activeTab = nextTab;
              render();
            }
          });
        });

        const copyVideoSqlBtn = document.getElementById('dw-guide-copy-video-sql');
        if (copyVideoSqlBtn) {
          copyVideoSqlBtn.addEventListener('click', function () {
            if (navigator.clipboard && navigator.clipboard.writeText) {
              navigator.clipboard.writeText(VIDEO_STORAGE_SQL).then(function () {
                ctx.onNotice('Video Storage SQL copied! Run it once in Supabase SQL Editor.');
              });
            }
          });
        }

        const videoInput = document.getElementById('dw-guide-video-files');
        if (videoInput) {
          videoInput.addEventListener('change', function (e) {
            handleVideoFilesSelected(e.target.files);
            e.target.value = '';
          });
        }

        const fileInput = document.getElementById('dw-guide-files');
        if (fileInput) {
          fileInput.addEventListener('change', function (e) {
            handleSlideFilesSelected(e.target.files);
            e.target.value = '';
          });
        }

        container.querySelectorAll('[data-guide-move-up]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            moveItem(activeTab, Number(btn.getAttribute('data-guide-move-up')), -1);
          });
        });

        container.querySelectorAll('[data-guide-move-down]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            moveItem(activeTab, Number(btn.getAttribute('data-guide-move-down')), 1);
          });
        });

        container.querySelectorAll('[data-guide-remove]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            removeItem(activeTab, Number(btn.getAttribute('data-guide-remove')));
          });
        });

        container.querySelectorAll('[data-guide-title]').forEach(function (input) {
          input.addEventListener('input', function () {
            const idx = Number(input.getAttribute('data-guide-title'));
            const list = activeTab === 'videos' ? videos : slides;
            if (list[idx]) list[idx].title = input.value;
          });
        });

        container.querySelectorAll('[data-guide-caption]').forEach(function (input) {
          input.addEventListener('input', function () {
            const idx = Number(input.getAttribute('data-guide-caption'));
            const list = activeTab === 'videos' ? videos : slides;
            if (list[idx]) list[idx].caption = input.value;
          });
        });

        const clearBtn = document.getElementById('dw-guide-clear');
        if (clearBtn) {
          clearBtn.addEventListener('click', function () {
            const isVideo = activeTab === 'videos';
            ctx.onAskConfirm({
              title: isVideo ? 'Clear all tutorial videos?' : 'Clear all guide slides?',
              message: isVideo
                ? 'This will remove all tutorial video parts from the public guide page.'
                : 'This will remove all slides from the public walkthrough carousel.',
              tone: 'danger',
              acceptLabel: 'Clear all',
              cancelLabel: 'Cancel',
              onConfirm: function () {
                return clearCurrentTab(activeTab);
              },
            });
          });
        }

        const publishBtn = document.getElementById('dw-guide-publish');
        if (publishBtn) {
          publishBtn.addEventListener('click', function () {
            const isVideo = activeTab === 'videos';
            const count = currentList.length;
            ctx.onAskConfirm({
              title: isVideo ? 'Publish tutorial videos?' : 'Publish guide slides?',
              message: isVideo
                ? count > 0
                  ? `Publish ${count} tutorial video part${count === 1 ? '' : 's'} to the public guide page?`
                  : 'Save an empty tutorial video list to the public guide page?'
                : count > 0
                ? `Publish ${count} slide${count === 1 ? '' : 's'} to the public walkthrough carousel?`
                : 'Save an empty slide list to the public walkthrough page?',
              tone: 'primary',
              acceptLabel: 'Publish',
              cancelLabel: 'Cancel',
              onConfirm: isVideo ? publishVideos : publishSlides,
            });
          });
        }
      }

      loadMedia();

      return {
        unmount: function () {
          alive = false;
          revokeAllBlobs(videos);
          revokeAllBlobs(slides);
        },
      };
    },
  };
})(window);
