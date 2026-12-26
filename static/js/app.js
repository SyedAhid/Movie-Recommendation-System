(function () {
  "use strict";
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  function scrollToTop() {
    var root = document.documentElement;
    var prev = root.style.scrollBehavior;
    root.style.scrollBehavior = "auto"; 
    window.scrollTo(0, 0);
    root.style.scrollBehavior = prev;
  }
  scrollToTop();
  var userMoved = false;
  ["wheel", "touchmove", "keydown"].forEach(function (evt) {
    window.addEventListener(evt, function () { userMoved = true; }, { passive: true, once: true });
  });
  window.addEventListener("load", function () { if (!userMoved) scrollToTop(); });

  /* ---------- catalogue: titles injected by Flask ---------- */
  var titles = [];
  try {
    var parsed = JSON.parse(document.getElementById("titles-data").textContent);
    if (Array.isArray(parsed)) titles = parsed.filter(function (t) { return typeof t === "string" && t.trim(); });
  } catch (e) { titles = []; }

  var LIVE = titles.length > 0;

  /* ---------- helpers ---------- */
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function hueFor(title) {
    var h = 0;
    for (var i = 0; i < title.length; i++) h = (h * 31 + title.charCodeAt(i)) % 360;
    return h;
  }
  function posterStyle(title) {
    var h = hueFor(title);
    return "background:linear-gradient(155deg,hsl(" + h + ",62%,42%),hsl(" + ((h + 55) % 360) + ",70%,20%) 78%)";
  }
  function initial(title) {
    var clean = title.replace(/^(the|a|an)\s+/i, "");
    return (clean.charAt(0) || "?").toUpperCase();
  }
  function fmtRating(r) {
    var n = Number(r);
    return isFinite(n) && n > 0 ? n.toFixed(1) : "—";
  }
  function fmtSim(s) {
    var n = Number(s);
    if (!isFinite(n)) return "—";
    return (Math.max(0, Math.min(1, n)) * 100).toFixed(1) + "%";
  }
  function genreChips(genres) {
    if (!genres) return "";
    return String(genres).split(",").map(function (g) { return g.trim(); }).filter(Boolean)
      .slice(0, 4).map(function (g) { return '<span class="genre">' + esc(g) + "</span>"; }).join("");
  }
  /* Movie posters */
  function posterUrl(m) {
    var url = m && typeof m.poster === "string" ? m.poster.trim() : "";
    if (!url) return "";
    /* Only web / site-relative image URLs; anything else (odd schemes
       from a malformed API reply) falls back to the gradient. */
    if (/^[a-z][a-z0-9+.-]*:/i.test(url) &&
        !/^https?:/i.test(url) && !/^data:image\//i.test(url)) return "";
    return url;
  }
  function posterImg(m) {
    var url = posterUrl(m);
    if (!url) return "";
    return '<img src="' + esc(url) + '" alt="' + esc(m.title) + ' poster" ' +
      'loading="lazy" decoding="async" ' +
      'onerror="this.parentNode.classList.remove(\'has-poster\');this.remove()" />';
  }
  function showNotice(el, kind, html) {
    el.className = "notice show " + kind;
    el.innerHTML = html;
  }
  function hideNotice(el) { el.className = "notice"; el.innerHTML = ""; }

  function postJson(path, payload) {
    return fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    }).then(function (res) {
      return res.text().then(function (text) {
        var data = null;
        try { data = JSON.parse(text); } catch (e) { data = null; }
        return { ok: res.ok, status: res.status, data: data };
      });
    });
  }
  /* Message for an HTTP error reply. A JSON { error: "..." } from app.py is
     shown as-is; anything else (500, non-JSON) points at the terminal,
     where Flask prints the real traceback. */
  function httpErrorMessage(r) {
    if (r.data && r.data.error) return String(r.data.error);
    return "The server returned an error (" + r.status + "). " +
      "Please check the terminal running app.py for the traceback.";
  }

  /* ---------- status + hero ---------- */
  var pill = $("status-pill"), statusText = $("status-text");
  if (LIVE) {
    pill.classList.add("live");
    statusText.textContent = "Connected · " + titles.length.toLocaleString() + " titles";
    $("stat-titles").textContent = titles.length.toLocaleString();
  } else {
    statusText.textContent = "Service unavailable";
    $("stat-titles").textContent = "—";
  }

  /* Hero poster wall: six uniform front tiles with the hover tilt. */
  var HERO_POSTERS = [
    { title: "Interstellar",    img: "https://media.themoviedb.org/t/p/w440_and_h660_face/yXR9MMEnpX8V4AhPfwgqbe1ZyR2.jpg" },
    { title: "Inception",       img: "https://image.tmdb.org/t/p/w300/kg03rABx8jwHNLnUhbTbhTGkoVH.jpg" },
    { title: "The Dark Knight", img: "https://image.tmdb.org/t/p/w500/c94GEWkz12pYfg9fO1weiN1ibU4.jpg" },
    { title: "Avatar",          img: "https://image.tmdb.org/t/p/w780/yhXvZnaWLXDClVp7AsLRqSEznAx.jpg" },
    { title: "Titanic",         img: "https://image.tmdb.org/t/p/original/tr5y5H4qOlqCGbZKaT9Q97cscVj.jpg" },
    { title: "The Matrix",      img: "https://image.tmdb.org/t/p/w500/dXNAPwY7VrqMAo51EKhhCJfaGb5.jpg" }
  ];
  var wallPosters = HERO_POSTERS;
  $("poster-wall").innerHTML = wallPosters.map(function (p) {
    return '<div class="poster-tile' + (p.img ? " has-poster" : "") + '" style="' + posterStyle(p.title) + '">' +
      '<span class="big" aria-hidden="true">' + esc(initial(p.title)) + "</span>" +
      (p.img ? '<img src="' + p.img + '" alt="' + esc(p.title) + ' movie poster" ' +
               'loading="lazy" onerror="this.parentNode.classList.remove(\'has-poster\');this.remove()" />' : "") +
      '<span class="shine" aria-hidden="true"></span>' +
      '<span class="cap">' + esc(p.title) + "</span></div>";
  }).join("");

  /* Subtle 3D tilt on the hero posters - mouse only, respects reduced motion. */
  (function addTilt() {
    if (!window.matchMedia) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    document.querySelectorAll(".poster-tile").forEach(function (tile) {
      tile.addEventListener("pointermove", function (e) {
        if (e.pointerType && e.pointerType !== "mouse") return;
        var r = tile.getBoundingClientRect();
        var px = (e.clientX - r.left) / r.width;
        var py = (e.clientY - r.top) / r.height;
        tile.classList.add("tilting");
        tile.style.setProperty("--mx", (px * 100) + "%");
        tile.style.setProperty("--my", (py * 100) + "%");
        tile.style.transform =
          "translateY(-4px) perspective(700px)" +
          " rotateX(" + ((0.5 - py) * 10).toFixed(2) + "deg)" +
          " rotateY(" + ((px - 0.5) * 12).toFixed(2) + "deg) scale(1.02)";
      });
      tile.addEventListener("pointerleave", function () {
        tile.classList.remove("tilting");
        tile.style.transform = "";
      });
    });
  })();

  (function scrollVideo() {
    var video = $("bg-video");
    if (!video) return;
    var reduced = window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var saveData = !!(navigator.connection && navigator.connection.saveData);
    var failed = false;

    function markFailed() {
      if (failed) return;
      failed = true;
      video.classList.add("failed"); /* poster background shows through */
    }
    /* A <source> error fires on the source element, not the video.
       Only the LAST source failing means no video at all (an earlier
       source failing just makes the browser try the next one, which
       is how assets/ here and /static/ in Flask can both be listed). */
    var sources = video.querySelectorAll("source");
    if (sources.length) sources[sources.length - 1].addEventListener("error", markFailed);
    video.addEventListener("error", markFailed);

    video.pause(); /* paused from the start: scroll is the only play button */
    if (reduced || saveData) return; /* still poster frame, no scrubbing */

    /* Why this used to feel laggy, and what fixes it:
       1. The video file itself. A normal MP4 stores most frames as
          small changes from the previous frame, with a full keyframe
          only every few seconds - so every seek made the decoder
          rebuild the frame from a distant keyframe. hero-bg.mp4 is
          now encoded all-intra (every one of its 96 frames is a
          keyframe, 960x540, no audio), so any frame can be shown
          immediately. That is the single biggest smoothness win;
          if you swap in your own video, keep it short and prefer
          an all-intra / frequent-keyframe encode for scrubbing.
       2. Seeking too often. Below, a seek is only issued when the
          playhead needs to move by at least one video frame (1/24s)
          and no seek is already in flight, using fastSeek() where
          the browser offers it (exact here, since every frame is a
          keyframe) with a currentTime fallback.
       3. Layout reads per frame. Page height is cached and only
          re-measured on resize / content change, never per frame. */
    var FRAME = 1 / 24;   /* one video frame, in seconds (24 fps) */
    var TAU = 90;         /* smoothing time constant, ms: smaller = tighter */
    var duration = 0;     /* known once metadata loads */
    var maxScroll = 1;    /* cached: page height minus viewport height */
    var target = 0;       /* playhead time the scroll position asks for */
    var current = 0;      /* smoothed playhead time (glides toward target) */
    var lastSeek = -1;    /* last time actually seeked to */
    var rafId = null;
    var lastTick = 0;     /* timestamp of the previous animation frame */

    function measure() {
      maxScroll = Math.max(1,
        document.documentElement.scrollHeight - window.innerHeight);
    }
    /* Overall page scroll progress: 0 at the very top, 1 at the bottom.
       Reads only scrollY (cheap) against the cached height. */
    function scrollProgress() {
      var y = window.scrollY || document.documentElement.scrollTop || 0;
      return Math.max(0, Math.min(1, y / maxScroll));
    }
    function updateTarget() {
      if (!duration) return;
      /* Stop a hair before the end so the video never fires "ended"
         and blanks/resets at the bottom of the page. */
      target = scrollProgress() * Math.max(0, duration - 0.05);
      start();
    }
    function start() {
      if (rafId === null && !failed) rafId = requestAnimationFrame(tick);
    }
    function seek(t) {
      lastSeek = t;
      try {
        if (typeof video.fastSeek === "function") video.fastSeek(t);
        else video.currentTime = t;
      } catch (e) { /* not ready yet; the next frame retries */ }
    }
    function tick(now) {
      rafId = null;
      if (failed || !duration) return;
      /* Frame-rate independent smoothing: the glide feels identical
         on 60Hz and 120Hz screens, and a dropped frame just takes a
         proportionally bigger step instead of falling behind. */
      var dt = lastTick ? Math.min(100, now - lastTick) : 16.7;
      lastTick = now;
      current += (target - current) * (1 - Math.exp(-dt / TAU));
      var settled = Math.abs(target - current) < 0.004;
      if (settled) current = target;
      var drift = Math.abs(current - lastSeek);
      /* Seek at most once per video frame of movement - and never
         while a seek is still in flight (the "seeked" listener
         below restarts this loop when it lands). One final exact
         seek when the glide settles, so the held frame is precise. */
      if (!video.seeking && (drift >= FRAME || (settled && drift > 0.004))) {
        seek(current);
      }
      if (!settled) start(); /* keep gliding until settled */
      else lastTick = 0;     /* next glide starts with a fresh dt */
    }

    function onMetadata() {
      if (isFinite(video.duration) && video.duration > 0) {
        duration = video.duration;
        video.pause();
        measure();
        current = scrollProgress() * Math.max(0, duration - 0.05);
        updateTarget(); /* scrub to wherever the page currently sits */
      }
    }
    video.addEventListener("loadedmetadata", onMetadata);
    video.addEventListener("durationchange", onMetadata);
    if (video.readyState >= 1) onMetadata(); /* metadata already here */

    /* A finished seek may leave the playhead short of the target
       (we skip seeks while one is in flight): nudge the loop again. */
    video.addEventListener("seeked", start);
    window.addEventListener("scroll", updateTarget, { passive: true });
    function onResize() { measure(); updateTarget(); }
    window.addEventListener("resize", onResize, { passive: true });
    window.addEventListener("orientationchange", onResize);
    window.addEventListener("load", onResize);
    /* Page height changes when results / sentiment output render, which
       changes what "bottom" means: re-measure and re-map then too. */
    if ("ResizeObserver" in window) {
      new ResizeObserver(onResize).observe(document.body);
    }
    measure();
    updateTarget();
  })();

  /* ---------- popular picks ---------- */
  var POPULAR = ["Inception", "Interstellar", "The Dark Knight", "Avatar", "Titanic", "The Avengers"];
  var chips = POPULAR;
  if (chips.length) {
    $("chips-row").hidden = false;
    $("chips").innerHTML = chips.map(function (t) {
      return '<button type="button" class="chip" data-title="' + esc(t) + '">' + esc(t) + "</button>";
    }).join("");
    $("chips").addEventListener("click", function (e) {
      var btn = e.target.closest("[data-title]");
      if (btn) selectAndRecommend(btn.getAttribute("data-title"));
    });
  }

  /* ---------- autocomplete ---------- */
  var input = $("movie-input"), combo = $("combo"), list = $("suggestions");
  var activeIndex = -1, currentMatches = [];

  function findMatches(q) {
    q = q.trim().toLowerCase();
    if (!q) return [];
    var starts = [], contains = [];
    for (var i = 0; i < titles.length; i++) {
      var t = titles[i], low = t.toLowerCase();
      if (low.indexOf(q) === 0) starts.push(t);
      else if (low.indexOf(q) !== -1) contains.push(t);
      if (starts.length >= 8) break;
    }
    return starts.concat(contains).slice(0, 8);
  }
  function highlight(title, q) {
    var i = title.toLowerCase().indexOf(q.trim().toLowerCase());
    if (i < 0 || !q.trim()) return esc(title);
    return esc(title.slice(0, i)) + "<mark>" + esc(title.slice(i, i + q.trim().length)) +
           "</mark>" + esc(title.slice(i + q.trim().length));
  }
  function renderSuggestions() {
    if (!titles.length) { closeSuggestions(); return; }
    var q = input.value;
    currentMatches = findMatches(q);
    activeIndex = -1;
    if (!q.trim()) { closeSuggestions(); return; }
    if (!currentMatches.length) {
      list.innerHTML = '<li class="empty">No title in the catalogue matches “' + esc(q.trim()) + '”.</li>';
    } else {
      list.innerHTML = currentMatches.map(function (t, i) {
        return '<li role="option" id="sug-' + i + '" aria-selected="false" data-title="' + esc(t) + '">' +
          "<span>" + highlight(t, q) + '</span><span class="hint">↵ select</span></li>';
      }).join("");
    }
    list.classList.add("open");
    input.setAttribute("aria-expanded", "true");
  }
  function closeSuggestions() {
    list.classList.remove("open");
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
    activeIndex = -1;
  }
  function setActive(i) {
    var items = list.querySelectorAll("li[data-title]");
    if (!items.length) return;
    activeIndex = (i + items.length) % items.length;
    items.forEach(function (li, idx) {
      li.classList.toggle("active", idx === activeIndex);
      li.setAttribute("aria-selected", idx === activeIndex ? "true" : "false");
    });
    input.setAttribute("aria-activedescendant", "sug-" + activeIndex);
    items[activeIndex].scrollIntoView({ block: "nearest" });
  }
  input.addEventListener("input", function () {
    combo.classList.toggle("has-value", !!input.value);
    renderSuggestions();
  });
  input.addEventListener("focus", function () { if (input.value.trim()) renderSuggestions(); });
  input.addEventListener("keydown", function (e) {
    if (e.key === "ArrowDown") { e.preventDefault(); if (!list.classList.contains("open")) renderSuggestions(); setActive(activeIndex + 1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive(activeIndex - 1); }
    else if (e.key === "Enter" && activeIndex >= 0 && currentMatches[activeIndex]) {
      e.preventDefault(); selectAndRecommend(currentMatches[activeIndex]);
    } else if (e.key === "Escape") { closeSuggestions(); }
  });
  list.addEventListener("mousedown", function (e) {
    var li = e.target.closest("li[data-title]");
    if (li) { e.preventDefault(); selectAndRecommend(li.getAttribute("data-title")); }
  });
  document.addEventListener("click", function (e) { if (!combo.contains(e.target)) closeSuggestions(); });
  $("clear-btn").addEventListener("click", function () {
    input.value = ""; combo.classList.remove("has-value"); closeSuggestions(); input.focus();
  });

  /* ---------- filters (sent to the API + applied here as a fallback) ---------- */
  var FILTER_GENRES = ["Action", "Adventure", "Animation", "Comedy", "Crime", "Drama",
                       "Fantasy", "Horror", "Romance", "Science Fiction", "Thriller"];
  function normGenre(g) { /* normalise "Sci-Fi" to the dataset's "Science Fiction" */
    g = String(g || "").trim();
    return g === "Sci-Fi" ? "Science Fiction" : g;
  }
  function genreList(genres) {
    return String(genres || "").split(",").map(normGenre).filter(Boolean);
  }
  function yearOf(m) {
    var y = parseInt(m.year || m.release_year || String(m.release_date || "").slice(0, 4), 10);
    return isFinite(y) && y > 1800 ? y : null;
  }
  function getFilters() {
    var genres = [];
    document.querySelectorAll('#filter-genres input:checked').forEach(function (cb) { genres.push(cb.value); });
    var from = $("year-from").value ? Number($("year-from").value) : null;
    var to = $("year-to").value ? Number($("year-to").value) : null;
    if (from && to && from > to) { var tmp = from; from = to; to = tmp; } /* forgiving order */
    return {
      genres: genres,
      year_from: from,
      year_to: to,
      min_rating: $("min-rating").value ? Number($("min-rating").value) : null,
      n: Number(document.querySelector('input[name="top-n"]:checked').value),
      sort: $("sort-by").value
    };
  }

  function applyFilters(recs, f) {
    var out = (recs || []).filter(function (m) {
      if (f.genres.length) {
        var mine = genreList(m.genres);
        if (!f.genres.some(function (g) { return mine.indexOf(g) !== -1; })) return false;
      }
      var y = yearOf(m);
      if (y !== null && f.year_from && y < f.year_from) return false;
      if (y !== null && f.year_to && y > f.year_to) return false;
      if (f.min_rating && Number(m.rating) < f.min_rating) return false;
      return true;
    });
    out.sort(function (a, b) {
      if (f.sort === "rating") return (Number(b.rating) || 0) - (Number(a.rating) || 0);
      if (f.sort === "newest") return (yearOf(b) || 0) - (yearOf(a) || 0);
      return (Number(b.similarity) || 0) - (Number(a.similarity) || 0);
    });
    return out.slice(0, f.n);
  }

  /* Build the genre checkboxes + year selects (keeps the HTML short). */
  $("filter-genres").innerHTML = FILTER_GENRES.map(function (g) {
    return '<label><input type="checkbox" value="' + esc(g) + '" aria-label="Genre: ' + esc(g) + '" />' + esc(g) + "</label>";
  }).join("");
  (function yearOptions() {
    var opts = '<option value="">Any</option>';
    for (var y = 1960; y <= 2020; y += 10) opts += '<option value="' + y + '">' + y + "</option>";
    $("year-from").innerHTML = opts;
    $("year-to").innerHTML = opts.replace('value="2020">2020', 'value="2029">2020s');
  })();
  /* ---------- filter drawer (slide-out, hidden by default) ---------- */
  var filtersEl = $("filters"), filterOverlay = $("filter-overlay"), filtersOpenBtn = $("filters-open");
  var appliedSnapshot = null; /* filters as they were when the drawer opened */

  function captureFilters() {
    var genres = [];
    document.querySelectorAll('#filter-genres input:checked').forEach(function (cb) { genres.push(cb.value); });
    return {
      genres: genres,
      yearFrom: $("year-from").value, yearTo: $("year-to").value,
      minRating: $("min-rating").value, sort: $("sort-by").value,
      topN: document.querySelector('input[name="top-n"]:checked').value
    };
  }
  function restoreFilters(snap) {
    if (!snap) return;
    document.querySelectorAll('#filter-genres input').forEach(function (cb) {
      cb.checked = snap.genres.indexOf(cb.value) !== -1;
    });
    $("year-from").value = snap.yearFrom;
    $("year-to").value = snap.yearTo;
    $("min-rating").value = snap.minRating;
    $("sort-by").value = snap.sort;
    document.querySelector('input[name="top-n"][value="' + snap.topN + '"]').checked = true;
  }
  /* Badge on the Filters button: how many filters are currently applied. */
  function updateFilterBadge() {
    var f = getFilters();
    var count = f.genres.length + ((f.year_from || f.year_to) ? 1 : 0) +
      (f.min_rating ? 1 : 0) + (f.n !== 5 ? 1 : 0) + (f.sort !== "similarity" ? 1 : 0);
    var badge = $("filters-badge");
    badge.hidden = count === 0;
    badge.textContent = count;
    filtersOpenBtn.setAttribute("aria-label",
      count ? "Filters, " + count + " active" : "Filters");
  }
  function openFilters() {
    appliedSnapshot = captureFilters(); /* draft starts from applied state */
    filtersEl.classList.add("open");
    filterOverlay.classList.add("open");
    document.body.classList.add("drawer-open"); /* lock page scroll behind */
    filtersOpenBtn.setAttribute("aria-expanded", "true");
    filtersEl.removeAttribute("inert");
    filtersEl.setAttribute("aria-hidden", "false");
    $("filters-close").focus();
  }
  function closeFilters(restore) {
    if (restore) restoreFilters(appliedSnapshot); /* discard unapplied changes */
    filtersEl.classList.remove("open");
    filterOverlay.classList.remove("open");
    document.body.classList.remove("drawer-open");
    filtersOpenBtn.setAttribute("aria-expanded", "false");
    filtersOpenBtn.focus(); /* focus back before hiding from assistive tech */
    filtersEl.setAttribute("aria-hidden", "true");
    filtersEl.setAttribute("inert", "");
  }
  filtersOpenBtn.addEventListener("click", openFilters);
  $("filters-close").addEventListener("click", function () { closeFilters(true); });
  filterOverlay.addEventListener("click", function () { closeFilters(true); });
  document.addEventListener("keydown", function (e) {
    if (!filtersEl.classList.contains("open")) return;
    if (e.key === "Escape") { closeFilters(true); return; }
    if (e.key !== "Tab") return;
    /* Keep Tab focus inside the open drawer. */
    var focusable = filtersEl.querySelectorAll("button, input, select");
    if (!focusable.length) return;
    var first = focusable[0], last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  $("apply-filters").addEventListener("click", function () {
    appliedSnapshot = captureFilters(); /* commit the draft */
    updateFilterBadge();
    closeFilters(false);
    if (lastSourceTitle) recommend(lastSourceTitle); /* re-run with new filters */
  });
  updateFilterBadge();

  /* ---------- recommendations ---------- */
  var resultsEl = $("results"), noticeEl = $("search-notice"), recBtn = $("recommend-btn");

  function skeletons(count) {
    var html = '<div class="results-grid" aria-label="Loading recommendations">';
    for (var i = 0; i < (count || 5); i++) {
      html += '<div class="skeleton"><div class="sk-poster"></div><div class="sk-body">' +
        '<div class="sk-line" style="width:85%"></div><div class="sk-line" style="width:55%"></div>' +
        '<div class="sk-line" style="width:100%"></div></div></div>';
    }
    return html + "</div>";
  }
  var lastSourceTitle = "";
  function renderResults(sourceTitle, recs) {
    lastSourceTitle = sourceTitle;
    var f = getFilters();
    var shown = applyFilters(recs, f);
    $("results-heading").textContent = "Because you liked " + sourceTitle;
    /* Only genre/year/rating can shrink the list below Top N; sorting and
       the Top N cap itself are not "filters" for this message. */
    var narrowing = f.genres.length || f.year_from || f.year_to || f.min_rating;
    $("results-sub").textContent =
      (narrowing && shown.length < f.n)
        ? "Showing " + shown.length + " match" + (shown.length === 1 ? "" : "es") +
          " — fewer than Top " + f.n + " pass these filters. Select any card to explore films like that one."
        : "Showing " + shown.length + " closest match" + (shown.length === 1 ? "" : "es") +
          " (Top " + f.n + "). Select any card to explore films like that one.";
    if (!recs || !recs.length) {
      resultsEl.innerHTML = '<div class="empty-state"><span class="glyph" aria-hidden="true"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="4" width="19" height="16" rx="3"/><path d="M7 4v16M17 4v16M2.5 9h4.5M2.5 15h4.5M17 9h4.5M17 15h4.5"/></svg></span>' +
        "<b>No recommendations returned</b>The model found no neighbours for this title.</div>";
      return;
    }
    if (!shown.length) {
      resultsEl.innerHTML = '<div class="empty-state"><span class="glyph" aria-hidden="true"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="4" width="19" height="16" rx="3"/><path d="M7 4v16M17 4v16M2.5 9h4.5M2.5 15h4.5M17 9h4.5M17 15h4.5"/></svg></span>' +
        "<b>No matches pass these filters</b>Try removing a genre or lowering the minimum rating.</div>";
      return;
    }
    recs = shown;
    resultsEl.innerHTML = '<div class="results-grid">' + recs.map(function (m, i) {
      var sim = Number(m.similarity);
      var width = isFinite(sim) ? Math.max(0, Math.min(1, sim)) * 100 : 0;
      return '<button type="button" class="movie-card" data-explore="' + esc(m.title) + '" ' +
        'style="animation-delay:' + (i * 70) + 'ms" aria-label="Explore films like ' + esc(m.title) + '">' +
        '<span class="poster' + (posterUrl(m) ? " has-poster" : "") + '" style="' + posterStyle(m.title) + '">' +
          posterImg(m) +
          '<span class="rank' + (i === 0 ? " top" : "") + '">' + (i === 0 ? "★ Top match" : "#" + (i + 1)) + "</span>" +
          '<span class="rating">★ ' + fmtRating(m.rating) + "</span>" +
          '<span class="big" aria-hidden="true">' + esc(initial(m.title)) + "</span></span>" +
        '<span class="card-body"><h3>' + esc(m.title) + "</h3>" +
          (yearOf(m) ? '<span class="card-year">' + yearOf(m) + "</span>" : "") +
          '<span class="genres">' + genreChips(m.genres) + "</span>" +
          (m.overview ? '<span class="overview">' + esc(m.overview) + "</span>" : "") +
          '<span class="sim"><span class="sim-row"><span>Similarity</span><b>' + fmtSim(m.similarity) + "</b></span>" +
          '<span class="bar"><i style="width:0%" data-width="' + width + '"></i></span></span>' +
          '<span class="explore">Explore similar films <span aria-hidden="true">→</span></span>' +
        "</span></button>";
    }).join("") + "</div>";
    requestAnimationFrame(function () {
      resultsEl.querySelectorAll(".bar i").forEach(function (bar) {
        bar.style.width = bar.getAttribute("data-width") + "%";
      });
    });
  }
  resultsEl.addEventListener("click", function (e) {
    var card = e.target.closest("[data-explore]");
    if (card) selectAndRecommend(card.getAttribute("data-explore"), true);
  });

  function selectAndRecommend(title, scroll) {
    input.value = title;
    combo.classList.add("has-value");
    closeSuggestions();
    if (!$("review-title").value.trim()) $("review-title").value = title;
    if (scroll) $("recommend").scrollIntoView({ behavior: "smooth", block: "start" });
    recommend(title);
  }

  function recommend(title) {
    title = (title || "").trim();
    hideNotice(noticeEl);
    if (!title) {
      showNotice(noticeEl, "error", "<span><b>Pick a film first.</b> Start typing and choose a title from the catalogue.</span>");
      input.focus();
      return;
    }
    var f = getFilters();
    recBtn.disabled = true;
    recBtn.textContent = "Finding matches…";
    resultsEl.innerHTML = skeletons(f.n);
    var payload = { title: title, n: f.n, genres: f.genres,
                    year_from: f.year_from, year_to: f.year_to,
                    min_rating: f.min_rating, sort: f.sort };
    postJson("/api/recommend", payload).then(function (r) {
      if (!r.ok || !r.data) {
        /* The server replied, but with an error. A 404 with a JSON error
           means the title is not in the catalogue; a 500 / non-JSON reply
           means app.py crashed - say so, and point at its terminal. */
        var isNotFound = r.status === 404 && r.data && r.data.error;
        resultsEl.innerHTML = '<div class="empty-state"><span class="glyph" aria-hidden="true"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg></span>' +
          (isNotFound
            ? "<b>“" + esc(title) + "” isn’t in the catalogue</b>" + esc(r.data.error)
            : "<b>Recommendations unavailable</b>" + esc(httpErrorMessage(r))) +
          "</div>";
        showNotice(noticeEl, "error", "<span><b>" +
          (isNotFound ? "Not found." : "Server error.") + "</b> " +
          esc(httpErrorMessage(r)) + "</span>");
        return;
      }
      renderResults(r.data.title || title, r.data.recommendations || []);
    }).catch(function () {
      /* No response at all: app.py is not running (or not reachable from
         this page). A clean error state, no substitute results. */
      $("results-heading").textContent = "Your recommendations";
      $("results-sub").textContent = "The closest matches by cosine similarity, strongest first. Select any card to explore films like that one.";
      resultsEl.innerHTML = '<div class="empty-state"><span class="glyph" aria-hidden="true"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="4" width="19" height="16" rx="3"/><path d="M7 4v16M17 4v16M2.5 9h4.5M2.5 15h4.5M17 9h4.5M17 15h4.5"/></svg></span>' +
        "<b>Recommendations unavailable</b>Could not reach the recommendation service. Please make sure the server is running and try again.</div>";
      showNotice(noticeEl, "error", "<span><b>Could not reach the recommendation service.</b> Please make sure the server is running and try again.</span>");
    }).finally(function () {
      recBtn.disabled = false;
      recBtn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.5 14.6 8.6 21 9.3l-4.8 4.3 1.4 6.3L12 16.6l-5.6 3.3 1.4-6.3L3 9.3l6.4-.7z"/></svg> Get recommendations';
    });
  }
  $("clear-filters").addEventListener("click", function () {
    document.querySelectorAll('#filter-genres input:checked').forEach(function (cb) { cb.checked = false; });
    $("year-from").value = ""; $("year-to").value = "";
    $("min-rating").value = ""; $("sort-by").value = "similarity";
    document.querySelector('input[name="top-n"][value="5"]').checked = true;
    /* Draft only: tap Apply filters to use the cleared state. */
  });
  $("search-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var exact = titles.filter(function (t) { return t.toLowerCase() === input.value.trim().toLowerCase(); })[0];
    recommend(exact || input.value);
  });

  /* ---------- sentiment gate ---------- */
  var reviewTitle = $("review-title"), reviewText = $("review-text"), reviewBtn = $("review-btn");
  var reviewNotice = $("review-notice");
  var EXAMPLES = {
    positive: [
      /* mild */ "A solid, enjoyable film. The acting was good, the story kept me interested, and I would happily watch it again sometime.",
      /* strong */ "Absolutely loved it — stunning visuals, a gripping story and performances that stayed with me long after the credits rolled. Easily one of the best films I have seen this year.",
      /* very strong */ "A masterpiece from start to finish — brilliant direction, superb performances, beautiful cinematography and a story I loved in every scene. One of the finest, most moving films I have ever seen; I cannot recommend it highly enough."
    ],
    mixed: [
      /* balanced */ "Some scenes worked well and the acting was decent, but other parts felt slow and the ending was only average. Not bad, not great — an okay film overall.",
      /* unsure */ "I am still not sure how I feel about it. There were interesting ideas and a few good performances, yet the story sometimes lost me. It was fine, just not memorable.",
      /* average */ "An average film in most ways. The plot was predictable and the characters were ordinary, though nothing really stood out. Watchable once if you have a free evening."
    ],
    negative: [
      /* mild */ "A little disappointing overall. The idea was interesting, but the pacing was slow and I found parts of it dull. Not a disaster, just weaker than I expected.",
      /* strong */ "I was really disappointed. The plot was confusing, the dialogue felt flat and I struggled to stay interested. A boring, weak film I would not watch again.",
      /* very strong */ "Awful from beginning to end. Terrible acting, a boring and confusing plot, dreadful dialogue — I hated every minute and it felt like a complete waste of time. One of the worst films I have seen."
    ]
  };
  var exampleIndex = { positive: -1, mixed: -1, negative: -1 };
  document.querySelectorAll("[data-example]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var kind = btn.getAttribute("data-example");
      var list = EXAMPLES[kind];
      exampleIndex[kind] = (exampleIndex[kind] + 1) % list.length; /* cycle 1 -> 2 -> 3 -> 1 */
      reviewText.value = list[exampleIndex[kind]];
      var counter = btn.querySelector(".ex-count");
      if (counter) counter.textContent = (exampleIndex[kind] + 1) + "/" + list.length;
      updateCount();
      if (!reviewTitle.value.trim() && input.value.trim()) reviewTitle.value = input.value.trim();
      reviewText.focus();
    });
  });
  function updateCount() { $("char-count").textContent = reviewText.value.length; }
  reviewText.addEventListener("input", updateCount);

  function renderSentiment(title, data) {
    var p = Math.max(0, Math.min(1, Number(data.probability) || 0));
    var sentiment = data.sentiment ||
      (p >= 0.70 ? "Positive" : p <= 0.30 ? "Negative" : "Neutral");
    $("sentiment-placeholder").hidden = true;
    $("sentiment-output").hidden = false;

    var badge = $("sentiment-badge");
    badge.className = "badge " + sentiment;
    badge.innerHTML = '<span class="dot" aria-hidden="true"></span>' + esc(sentiment);
    $("prob-value").textContent = Math.round(p * 100);
    $("decision-text").textContent = data.decision ||
      (sentiment === "Negative"
        ? "Gate closed — no recommendations for " + title + "."
        : "Gate open — here are films like " + title + ".");
    $("decision-sub").textContent =
      "P(positive) = " + p.toFixed(2) + " · Positive at ≥ 0.70, Negative at ≤ 0.30, Neutral in between.";
    $("gauge").setAttribute("aria-label",
      "Sentiment probability " + Math.round(p * 100) + " percent positive, classified " + sentiment);
    requestAnimationFrame(function () { $("gauge-marker").style.left = (p * 100) + "%"; });

    var recs = data.recommendations || [];
    if (sentiment === "Negative" || !recs.length) {
      $("gate-note").innerHTML = "<b>The gate stayed closed.</b> Because the review reads negative, " +
        "the model returns an empty recommendation list — try a film you enjoyed instead.";
      $("mini-recs").innerHTML = "";
    } else {
      $("gate-note").innerHTML = "<b>The gate opened.</b> Since the review reads " +
        sentiment.toLowerCase() + ", the model recommends these similar films:";
      $("mini-recs").innerHTML = recs.map(function (m) {
        return '<li><button type="button" data-explore="' + esc(m.title) + '">' +
          '<span class="mini-thumb' + (posterUrl(m) ? " has-poster" : "") + '" style="' + posterStyle(m.title) + '">' +
            posterImg(m) + esc(initial(m.title)) + "</span>" +
          '<span><span class="t">' + esc(m.title) + '</span><span class="g">' +
            esc(String(m.genres || "").split(",").slice(0, 3).join(" · ")) + " · ★ " + fmtRating(m.rating) +
          '</span></span><span class="s">' + fmtSim(m.similarity) + "</span></button></li>";
      }).join("");
    }
  }
  $("mini-recs").addEventListener("click", function (e) {
    var btn = e.target.closest("[data-explore]");
    if (btn) selectAndRecommend(btn.getAttribute("data-explore"), true);
  });

  reviewBtn.addEventListener("click", function () {
    var title = reviewTitle.value.trim() || input.value.trim();
    var review = reviewText.value.trim();
    hideNotice(reviewNotice);
    if (!title) {
      showNotice(reviewNotice, "error", "<span><b>Which film?</b> Add the title you watched so the gate knows what to recommend.</span>");
      reviewTitle.focus(); return;
    }
    if (review.length < 10) {
      showNotice(reviewNotice, "error", "<span><b>A little more, please.</b> Write at least a sentence so the sentiment model has something to read — or tap an example.</span>");
      reviewText.focus(); return;
    }
    reviewBtn.disabled = true;
    reviewBtn.textContent = "Reading your review…";

    postJson("/api/review", { title: title, review: review }).then(function (r) {
      if (!r.ok || !r.data) {
        /* Server replied with an error: show its JSON error if it sent
           one, otherwise name the status and point at the app.py terminal. */
        showNotice(reviewNotice, "error", "<span><b>Could not analyse your review.</b> " +
          esc(httpErrorMessage(r)) + "</span>");
        return;
      }
      renderSentiment(title, r.data);
    }).catch(function () {
      /* No response at all: app.py is not running / not reachable. */
      showNotice(reviewNotice, "error", "<span><b>Could not reach the recommendation service.</b> Please make sure the server is running and try again.</span>");
    }).finally(function () {
      reviewBtn.disabled = false;
      reviewBtn.textContent = "Analyse my review";
    });
  });

})();
