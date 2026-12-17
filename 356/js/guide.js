/* ==========================================================================
   DAILY WORD — DUAL-MODE WALKTHROUGH CONTROLLER (VIDEO TUTORIAL + CAROUSEL)
   Fetches ordered guide videos (site_guide_videos) and carousel slides
   (site_guide_slides) from Supabase daily_word_site_settings.
   ========================================================================== */
(function () {
  'use strict';

  var SUPABASE_URL = 'https://rziqsnbvitjjhxqofvrb.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_dqL3EKKl3zZdfqhpoBHqwA_WjJntbih';
  var SLIDES_KEY = 'site_guide_slides';
  var VIDEOS_KEY = 'site_guide_videos';
  var SLIDES_CACHE_KEY = 'dailyword_guide_slides_cache_v1';
  var VIDEOS_CACHE_KEY = 'dailyword_guide_videos_cache_v1';

  var activeTab = 'slides';

  function setupTheme() {
    var btn = document.getElementById('guideThemeToggle');
    if (!btn) return;
    btn.addEventListener('click', function () {
      var current = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
      var next = current === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem('dw-theme', next); } catch (_) {}
      document.documentElement.dataset.theme = next;
      document.documentElement.style.colorScheme = next;
    });
  }

  function setupBackLabels() {
    var backLabel = document.getElementById('guideBackLabel');
    var emptyBtn = document.getElementById('guideEmptyBackBtn');
    var videoEmptyBtn = document.getElementById('guideVideoEmptyBackBtn');
    var locked = Boolean(window.__dwPreLaunchLocked);
    if (backLabel) {
      backLabel.textContent = locked ? 'Back to Countdown' : 'Back to Home';
    }
    if (emptyBtn) {
      emptyBtn.textContent = locked ? 'Return to Countdown' : 'Return to Home';
    }
    if (videoEmptyBtn) {
      videoEmptyBtn.textContent = locked ? 'Return to Countdown' : 'Return to Home';
    }
  }

  function readRequestedTab() {
    try {
      var params = new URLSearchParams(window.location.search || '');
      var tab = String(params.get('tab') || '').trim().toLowerCase();
      if (tab === 'videos' || tab === 'slides') return tab;
    } catch (_) {}
    return '';
  }

  function setActiveTab(nextTab, syncUrl) {
    activeTab = nextTab === 'videos' ? 'videos' : 'slides';

    var tabVideos = document.getElementById('guideTabVideos');
    var tabSlides = document.getElementById('guideTabSlides');
    var videoSection = document.getElementById('guideVideoSection');
    var carouselSection = document.getElementById('guideCarouselShell');
    var introDesc = document.getElementById('guideIntroDesc');
    var player = document.getElementById('guideVideoPlayer');

    if (tabVideos) {
      tabVideos.classList.toggle('is-active', activeTab === 'videos');
      tabVideos.setAttribute('aria-selected', activeTab === 'videos' ? 'true' : 'false');
    }
    if (tabSlides) {
      tabSlides.classList.toggle('is-active', activeTab === 'slides');
      tabSlides.setAttribute('aria-selected', activeTab === 'slides' ? 'true' : 'false');
    }
    if (videoSection) videoSection.hidden = activeTab !== 'videos';
    if (carouselSection) carouselSection.hidden = activeTab !== 'slides';

    if (introDesc) {
      introDesc.textContent =
        activeTab === 'videos'
          ? 'Watch the motion video tutorial clips below, or switch to the carousel slides anytime.'
          : 'Swipe through the visual walkthrough slides below to see how Daily Word works.';
    }

    if (activeTab !== 'videos' && player && !player.paused) {
      try { player.pause(); } catch (_) {}
    }

    if (syncUrl && window.history && typeof window.history.replaceState === 'function') {
      try {
        var url = new URL(window.location.href);
        url.searchParams.set('tab', activeTab);
        window.history.replaceState(null, '', url.pathname + url.search + url.hash);
      } catch (_) {}
    }
  }

  function parseMediaList(rawValue, prefix) {
    if (!rawValue) return [];
    try {
      var parsed = typeof rawValue === 'string' ? JSON.parse(rawValue) : rawValue;
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter(function (item) {
          return item && typeof item.url === 'string' && item.url.trim().length > 0;
        })
        .map(function (item, idx) {
          return {
            id: String(item.id || prefix + '-' + idx),
            url: String(item.url).trim(),
            title: String(item.title || '').trim(),
            caption: String(item.caption || '').trim()
          };
        });
    } catch (_) {
      return [];
    }
  }

  async function fetchGuideMedia() {
    try {
      var endpoint =
        SUPABASE_URL +
        '/rest/v1/daily_word_site_settings?select=setting_key,setting_value&setting_key=in.(' +
        SLIDES_KEY +
        ',' +
        VIDEOS_KEY +
        ')';

      var res = await fetch(endpoint, {
        cache: 'no-store',
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: 'Bearer ' + SUPABASE_KEY
        }
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      var rows = await res.json();
      var slidesRaw = null;
      var videosRaw = null;
      if (Array.isArray(rows)) {
        rows.forEach(function (row) {
          if (row && row.setting_key === SLIDES_KEY) slidesRaw = row.setting_value;
          if (row && row.setting_key === VIDEOS_KEY) videosRaw = row.setting_value;
        });
      }

      var slides = parseMediaList(slidesRaw, 'slide');
      var videos = parseMediaList(videosRaw, 'video');
      try {
        localStorage.setItem(SLIDES_CACHE_KEY, JSON.stringify(slides));
        localStorage.setItem(VIDEOS_CACHE_KEY, JSON.stringify(videos));
      } catch (_) {}
      return { slides: slides, videos: videos };
    } catch (_) {
      var cachedSlides = [];
      var cachedVideos = [];
      try { cachedSlides = parseMediaList(localStorage.getItem(SLIDES_CACHE_KEY), 'slide'); } catch (__) {}
      try { cachedVideos = parseMediaList(localStorage.getItem(VIDEOS_CACHE_KEY), 'video'); } catch (__) {}
      return { slides: cachedSlides, videos: cachedVideos };
    }
  }

  function mountVideos(videos) {
    var loadingEl = document.getElementById('guideVideoLoadingState');
    var emptyEl = document.getElementById('guideVideoEmptyState');
    var wrapEl = document.getElementById('guideVideoWrap');
    var counterEl = document.getElementById('guideVideoCounter');
    var autoAdvanceEl = document.getElementById('guideVideoAutoAdvance');
    var playerEl = document.getElementById('guideVideoPlayer');
    var titleEl = document.getElementById('guideVideoTitle');
    var descEl = document.getElementById('guideVideoDesc');
    var prevBtn = document.getElementById('guideVideoPrevBtn');
    var nextBtn = document.getElementById('guideVideoNextBtn');
    var totalLabelEl = document.getElementById('guideVideoTotalLabel');
    var playlistEl = document.getElementById('guideVideoPlaylist');

    if (loadingEl) loadingEl.hidden = true;

    if (!videos || videos.length === 0) {
      if (emptyEl) emptyEl.hidden = false;
      if (wrapEl) wrapEl.hidden = true;
      return;
    }

    if (emptyEl) emptyEl.hidden = true;
    if (wrapEl) wrapEl.hidden = false;

    var currentIndex = 0;
    var total = videos.length;

    if (totalLabelEl) {
      totalLabelEl.textContent = total + ' ' + (total === 1 ? 'part' : 'parts');
    }

    if (playlistEl) {
      playlistEl.innerHTML = '';
      videos.forEach(function (video, idx) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'guide-playlist-item';
        btn.setAttribute('role', 'listitem');
        btn.setAttribute('aria-label', 'Play Part ' + (idx + 1) + (video.title ? ': ' + video.title : ''));

        var numSpan = document.createElement('span');
        numSpan.className = 'guide-playlist-num';
        numSpan.textContent = String(idx + 1).padStart(2, '0');

        var copySpan = document.createElement('span');
        copySpan.className = 'guide-playlist-copy';

        var titleSpan = document.createElement('span');
        titleSpan.className = 'guide-playlist-title';
        titleSpan.textContent = video.title || ('Part ' + (idx + 1));

        var subSpan = document.createElement('span');
        subSpan.className = 'guide-playlist-sub';
        subSpan.textContent = video.caption || ('Video clip ' + (idx + 1) + ' of ' + total);

        copySpan.appendChild(titleSpan);
        copySpan.appendChild(subSpan);
        btn.appendChild(numSpan);
        btn.appendChild(copySpan);

        btn.addEventListener('click', function () {
          selectVideo(idx, true);
        });

        playlistEl.appendChild(btn);
      });
    }

    function selectVideo(index, shouldPlay) {
      currentIndex = Math.max(0, Math.min(total - 1, index));
      var clip = videos[currentIndex];

      if (playerEl && clip) {
        if (playerEl.getAttribute('src') !== clip.url) {
          playerEl.setAttribute('src', clip.url);
          playerEl.load();
        }
        if (shouldPlay) {
          var playPromise = playerEl.play();
          if (playPromise && typeof playPromise.catch === 'function') {
            playPromise.catch(function () {});
          }
        }
      }

      if (counterEl) {
        counterEl.textContent = 'Part ' + (currentIndex + 1) + ' of ' + total;
      }
      if (titleEl) {
        titleEl.textContent = (clip && clip.title) || ('Part ' + (currentIndex + 1));
      }
      if (descEl) {
        var caption = (clip && clip.caption) || '';
        descEl.textContent = caption;
        descEl.hidden = !caption;
      }

      if (prevBtn) prevBtn.disabled = currentIndex === 0;
      if (nextBtn) nextBtn.disabled = currentIndex === total - 1;

      if (playlistEl) {
        var items = playlistEl.querySelectorAll('.guide-playlist-item');
        items.forEach(function (item, idx) {
          item.classList.toggle('is-active', idx === currentIndex);
        });
        var activeItem = items[currentIndex];
        if (activeItem && typeof activeItem.scrollIntoView === 'function') {
          activeItem.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
        }
      }
    }

    if (prevBtn) {
      prevBtn.addEventListener('click', function () {
        selectVideo(currentIndex - 1, true);
      });
    }

    if (nextBtn) {
      nextBtn.addEventListener('click', function () {
        selectVideo(currentIndex + 1, true);
      });
    }

    if (playerEl) {
      playerEl.addEventListener('ended', function () {
        if (autoAdvanceEl && autoAdvanceEl.checked && currentIndex < total - 1) {
          selectVideo(currentIndex + 1, true);
        }
      });
    }

    selectVideo(0, false);
  }

  function mountCarousel(slides) {
    var loadingEl = document.getElementById('guideLoadingState');
    var emptyEl = document.getElementById('guideEmptyState');
    var stageEl = document.getElementById('guideStageWrap');
    var trackEl = document.getElementById('guideTrack');
    var viewportEl = document.getElementById('guideViewport');
    var counterEl = document.getElementById('guideStepCounter');
    var prevBtn = document.getElementById('guidePrevBtn');
    var nextBtn = document.getElementById('guideNextBtn');
    var dotsEl = document.getElementById('guideDots');
    var thumbsEl = document.getElementById('guideThumbs');
    var captionWrap = document.getElementById('guideSlideCaption');
    var titleEl = document.getElementById('guideSlideTitle');
    var descEl = document.getElementById('guideSlideDesc');

    if (loadingEl) loadingEl.hidden = true;

    if (!slides || slides.length === 0) {
      if (emptyEl) emptyEl.hidden = false;
      if (stageEl) stageEl.hidden = true;
      return;
    }

    if (emptyEl) emptyEl.hidden = true;
    if (stageEl) stageEl.hidden = false;

    var currentIndex = 0;
    var total = slides.length;

    trackEl.innerHTML = '';
    dotsEl.innerHTML = '';
    thumbsEl.innerHTML = '';

    slides.forEach(function (slide, idx) {
      var slideEl = document.createElement('div');
      slideEl.className = 'guide-slide';
      slideEl.setAttribute('role', 'group');
      slideEl.setAttribute('aria-roledescription', 'slide');
      slideEl.setAttribute('aria-label', 'Slide ' + (idx + 1) + ' of ' + total);

      var img = document.createElement('img');
      img.src = slide.url;
      img.alt = slide.title || ('Daily Word guide slide ' + (idx + 1));
      img.referrerPolicy = 'no-referrer';
      img.draggable = false;
      slideEl.appendChild(img);
      trackEl.appendChild(slideEl);

      if (total > 1) {
        var dot = document.createElement('button');
        dot.type = 'button';
        dot.className = 'guide-dot';
        dot.setAttribute('aria-label', 'Go to slide ' + (idx + 1));
        dot.addEventListener('click', function () {
          goToSlide(idx);
        });
        dotsEl.appendChild(dot);

        var thumb = document.createElement('button');
        thumb.type = 'button';
        thumb.className = 'guide-thumb';
        thumb.setAttribute('aria-label', 'Preview slide ' + (idx + 1));
        var thumbImg = document.createElement('img');
        thumbImg.src = slide.url;
        thumbImg.alt = '';
        thumbImg.referrerPolicy = 'no-referrer';
        thumbImg.draggable = false;
        thumb.appendChild(thumbImg);
        thumb.addEventListener('click', function () {
          goToSlide(idx);
        });
        thumbsEl.appendChild(thumb);
      }
    });

    if (total <= 1) {
      if (prevBtn) prevBtn.hidden = true;
      if (nextBtn) nextBtn.hidden = true;
      if (dotsEl) dotsEl.hidden = true;
      if (thumbsEl) thumbsEl.hidden = true;
    } else {
      if (prevBtn) prevBtn.hidden = false;
      if (nextBtn) nextBtn.hidden = false;
      if (dotsEl) dotsEl.hidden = false;
      if (thumbsEl) thumbsEl.hidden = false;
    }

    function syncUI(dragOffsetPx) {
      var offset = typeof dragOffsetPx === 'number' ? dragOffsetPx : 0;
      trackEl.style.transform =
        'translate3d(calc(-' + (currentIndex * 100) + '% + ' + offset + 'px), 0, 0)';

      if (counterEl) {
        counterEl.textContent = 'Slide ' + (currentIndex + 1) + ' of ' + total;
      }
      if (prevBtn) prevBtn.disabled = currentIndex === 0;
      if (nextBtn) nextBtn.disabled = currentIndex === total - 1;

      var dots = dotsEl.querySelectorAll('.guide-dot');
      dots.forEach(function (dot, i) {
        dot.classList.toggle('is-active', i === currentIndex);
        dot.setAttribute('aria-selected', i === currentIndex ? 'true' : 'false');
      });

      var thumbs = thumbsEl.querySelectorAll('.guide-thumb');
      thumbs.forEach(function (thumb, i) {
        thumb.classList.toggle('is-active', i === currentIndex);
      });

      var activeThumb = thumbs[currentIndex];
      if (activeThumb && typeof activeThumb.scrollIntoView === 'function') {
        activeThumb.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
      }

      var activeSlide = slides[currentIndex];
      var hasCaption = Boolean(activeSlide && (activeSlide.title || activeSlide.caption));
      if (captionWrap) {
        captionWrap.hidden = !hasCaption;
      }
      if (titleEl) {
        titleEl.textContent = activeSlide ? activeSlide.title : '';
        titleEl.hidden = !(activeSlide && activeSlide.title);
      }
      if (descEl) {
        descEl.textContent = activeSlide ? activeSlide.caption : '';
        descEl.hidden = !(activeSlide && activeSlide.caption);
      }
    }

    function goToSlide(index) {
      currentIndex = Math.max(0, Math.min(total - 1, index));
      syncUI(0);
    }

    if (prevBtn) {
      prevBtn.addEventListener('click', function () {
        goToSlide(currentIndex - 1);
      });
    }

    if (nextBtn) {
      nextBtn.addEventListener('click', function () {
        goToSlide(currentIndex + 1);
      });
    }

    document.addEventListener('keydown', function (event) {
      if (activeTab !== 'slides') return;
      if (event.key === 'ArrowLeft') {
        goToSlide(currentIndex - 1);
      } else if (event.key === 'ArrowRight') {
        goToSlide(currentIndex + 1);
      }
    });

    if (viewportEl && total > 1) {
      var dragState = null;

      viewportEl.addEventListener('pointerdown', function (event) {
        if (event.target && event.target.closest && event.target.closest('.guide-nav-arrow')) {
          return;
        }
        if (event.button !== undefined && event.button !== 0 && event.pointerType === 'mouse') {
          return;
        }
        dragState = {
          pointerId: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          dx: 0,
          active: false
        };
        try {
          viewportEl.setPointerCapture(event.pointerId);
        } catch (_) {}
      });

      viewportEl.addEventListener('pointermove', function (event) {
        if (!dragState || event.pointerId !== dragState.pointerId) return;
        var dx = event.clientX - dragState.startX;
        var dy = event.clientY - dragState.startY;
        if (!dragState.active) {
          if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
          if (Math.abs(dy) > Math.abs(dx)) {
            dragState = null;
            return;
          }
          dragState.active = true;
          viewportEl.classList.add('is-dragging');
        }
        dragState.dx = dx;
        var resistance = (currentIndex === 0 && dx > 0) || (currentIndex === total - 1 && dx < 0) ? 0.35 : 1;
        syncUI(dx * resistance);
      });

      function endDrag(event) {
        if (!dragState || event.pointerId !== dragState.pointerId) return;
        var wasActive = dragState.active;
        var dx = dragState.dx;
        dragState = null;
        viewportEl.classList.remove('is-dragging');
        try {
          if (viewportEl.hasPointerCapture(event.pointerId)) {
            viewportEl.releasePointerCapture(event.pointerId);
          }
        } catch (_) {}

        if (wasActive) {
          var width = viewportEl.getBoundingClientRect().width || 320;
          var threshold = Math.min(72, width * 0.18);
          if (dx <= -threshold && currentIndex < total - 1) {
            goToSlide(currentIndex + 1);
            return;
          }
          if (dx >= threshold && currentIndex > 0) {
            goToSlide(currentIndex - 1);
            return;
          }
        }
        syncUI(0);
      }

      viewportEl.addEventListener('pointerup', endDrag);
      viewportEl.addEventListener('pointercancel', endDrag);
    }

    syncUI(0);
  }

  function setupTabs() {
    var tabButtons = document.querySelectorAll('[data-guide-tab]');
    tabButtons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        setActiveTab(btn.getAttribute('data-guide-tab'), true);
      });
    });

    var switchToSlidesBtn = document.getElementById('guideSwitchToSlidesBtn');
    if (switchToSlidesBtn) {
      switchToSlidesBtn.addEventListener('click', function () {
        setActiveTab('slides', true);
      });
    }
  }

  async function init() {
    setupTheme();
    setupBackLabels();
    setupTabs();

    var requested = readRequestedTab();
    setActiveTab(requested || 'slides', false);

    var media = await fetchGuideMedia();
    mountVideos(media.videos);
    mountCarousel(media.slides);

    if (!requested && media.videos.length > 0 && media.slides.length === 0) {
      setActiveTab('videos', false);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
