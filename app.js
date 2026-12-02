(function () {
  "use strict";

  var app = document.getElementById("app");
  var topics = null;
  var renderGen = 0;
  var currentTab = null;
  var crossfadeTab = false;
  var fadeArmed = false;
  var pendingNavParts = null;
  var lastParts = null;
  var pageMotion = null;
  var TAB_MS = 200;
  var PAGE_MS = 250;

  if ("scrollRestoration" in history) history.scrollRestoration = "manual";

  function asset(path) {
    return new URL(path, document.baseURI).href;
  }

  function escapeHtml(text) {
    return String(text == null ? "" : text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatInline(raw) {
    return escapeHtml(raw).replace(/`([^`]+)`/g, function (_, code) {
      return "<code>" + code + "</code>";
    });
  }

  function plain(raw) {
    return String(raw == null ? "" : raw).replace(/`([^`]+)`/g, "$1");
  }

  function parseHash() {
    var hash = location.hash || "#/";
    if (hash.charAt(0) === "#") hash = hash.slice(1);
    if (!hash || hash.charAt(0) !== "/") hash = "/" + (hash || "");
    return hash.split("/").filter(Boolean).map(function (part) {
      try { return decodeURIComponent(part); }
      catch (err) { return part; }
    });
  }

  function tabOf(parts) {
    return parts[0] === "search" ? "search" : "notes";
  }

  function prefersReducedMotion() {
    return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  function updateNav(parts) {
    var onSearch = parts[0] === "search";
    var links = document.querySelectorAll(".tabbar a[data-nav]");
    for (var i = 0; i < links.length; i++) {
      var key = links[i].getAttribute("data-nav");
      var current = (key === "search" && onSearch) || (key === "notes" && !onSearch);
      if (current) links[i].setAttribute("aria-current", "page");
      else links[i].removeAttribute("aria-current");
    }
  }

  function viewRoot() {
    return app.querySelector(".tab-layer-in") || app.querySelector(".page-in") || app;
  }

  function partsKind(parts) {
    if (parts && parts[0] === "t" && parts[1]) return { kind: "topic", id: parts[1] };
    if (parts && parts[0] === "search") return { kind: "search", id: "" };
    return { kind: "list", id: "" };
  }

  function isDetail(kind) {
    return kind === "topic";
  }

  function pageDirection(prevParts, nextParts) {
    var prev = partsKind(prevParts);
    var next = partsKind(nextParts);
    if (!isDetail(prev.kind) && isDetail(next.kind)) return "forward";
    if (isDetail(prev.kind) && !isDetail(next.kind)) return "back";
    if (isDetail(prev.kind) && isDetail(next.kind) && prev.id !== next.id) return "forward";
    return null;
  }

  function showStatus(html) {
    if (fadeArmed || pageMotion) return;
    app.innerHTML = html;
  }

  function unwrapLayer(token, incomingSelector) {
    if (token !== renderGen) return;
    var liveIn = app.querySelector(incomingSelector);
    if (!liveIn) return;
    var liveOut = incomingSelector === ".tab-layer-in"
      ? app.querySelector(".tab-layer-out")
      : app.querySelector(".page-out");
    if (liveOut) liveOut.remove();
    while (liveIn.firstChild) app.insertBefore(liveIn.firstChild, liveIn);
    liveIn.remove();
    app.classList.remove("tab-fading");
    app.classList.remove("page-sliding");
    app.classList.remove("is-anim");
    app.classList.remove("dir-forward");
    app.classList.remove("dir-back");
    app.style.minHeight = "";
    app.style.pointerEvents = "";
    var bar = document.querySelector(".tabbar");
    if (bar) bar.classList.remove("is-switching");
  }

  function finishTabLayers(token) {
    unwrapLayer(token, ".tab-layer-in");
  }

  function finishPageSlide(token) {
    unwrapLayer(token, ".page-in");
  }

  function commitView(html, gen) {
    if (gen !== renderGen) return false;
    var tabFade = fadeArmed;
    var slide = pageMotion;
    fadeArmed = false;
    pageMotion = null;
    var bar = document.querySelector(".tabbar");
    if (!tabFade && !slide) {
      if (bar) bar.classList.remove("is-switching");
      app.classList.remove("tab-fading");
      app.classList.remove("page-sliding");
      app.classList.remove("is-anim");
      app.style.minHeight = "";
      app.style.pointerEvents = "";
      app.innerHTML = html;
      if (pendingNavParts) {
        updateNav(pendingNavParts);
        pendingNavParts = null;
      }
      return true;
    }
    var previous = app.innerHTML;
    var hold = app.offsetHeight;
    app.style.pointerEvents = "";
    app.classList.remove("tab-fading");
    app.classList.remove("page-sliding");
    app.classList.remove("is-anim");
    app.classList.remove("dir-forward");
    app.classList.remove("dir-back");
    if (tabFade) {
      app.style.minHeight = hold + "px";
      app.classList.add("tab-fading");
      app.innerHTML =
        '<div class="tab-layer tab-layer-out" aria-hidden="true">' + previous + "</div>" +
        '<div class="tab-layer tab-layer-in">' + html + "</div>";
      var incoming = app.querySelector(".tab-layer-in");
      var outgoing = app.querySelector(".tab-layer-out");
      if (bar) bar.classList.add("is-switching");
      if (bar) bar.offsetWidth;
      if (incoming) incoming.offsetWidth;
      if (pendingNavParts) {
        updateNav(pendingNavParts);
        pendingNavParts = null;
      }
      if (outgoing) outgoing.classList.add("is-gone");
      if (incoming) incoming.classList.add("is-shown");
      scrollTop();
      window.setTimeout(function () { finishTabLayers(gen); }, TAB_MS + 40);
      return true;
    }
    if (window.scrollY) scrollTop();
    app.style.minHeight = hold + "px";
    app.classList.add("page-sliding");
    app.classList.add(slide === "back" ? "dir-back" : "dir-forward");
    app.innerHTML =
      '<div class="page-layer page-out" aria-hidden="true">' + previous + "</div>" +
      '<div class="page-layer page-in ' + (slide === "back" ? "from-left" : "from-right") + '">' + html + "</div>";
    var pageIn = app.querySelector(".page-in");
    if (pageIn) pageIn.offsetWidth;
    app.classList.add("is-anim");
    window.setTimeout(function () { finishPageSlide(gen); }, PAGE_MS + 40);
    return true;
  }

  function scrollTop() {
    window.scrollTo(0, 0);
  }

  function bodyText(topic) {
    var parts = [];
    (topic.points || []).forEach(function (row) { parts.push(plain(row)); });
    (topic.essence || []).forEach(function (row) { parts.push(plain(row)); });
    return parts.join("\n");
  }

  async function loadTopics() {
    if (topics) return topics;
    var res = await fetch(asset("data/topics.json"));
    if (!res.ok) throw new Error("无法载入讲义目录");
    var data = await res.json();
    topics = (data.topics || []).map(function (topic) {
      topic.body = bodyText(topic);
      return topic;
    });
    return topics;
  }

  function findTopic(id) {
    for (var i = 0; i < topics.length; i++) {
      if (topics[i].id === id) return topics[i];
    }
    return null;
  }

  function readRow(href, title) {
    return '<div class="entry">' +
      '<div class="entry-title">' + escapeHtml(title) + "</div>" +
      '<a class="btn secondary read" href="' + href + '">阅读</a>' +
    "</div>";
  }

  async function renderList() {
    var gen = ++renderGen;
    showStatus('<p class="muted">正在载入……</p>');
    try {
      var list = await loadTopics();
      if (gen !== renderGen) return;
      var rows = list.map(function (topic) {
        return readRow("#/t/" + encodeURIComponent(topic.id), topic.title);
      }).join("");
      commitView(
        '<section class="lead title-only"><h2 class="page-title">讲义</h2></section>' +
        '<section class="work-list">' + rows + "</section>",
        gen
      );
    } catch (err) {
      if (gen !== renderGen) return;
      commitView('<p class="err">载入失败：' + escapeHtml(err.message) + "</p>", gen);
    }
  }

  async function renderTopic(id) {
    var gen = ++renderGen;
    showStatus('<p class="muted">正在载入……</p>');
    try {
      await loadTopics();
      if (gen !== renderGen) return;
      var topic = findTopic(id);
      if (!topic) {
        commitView(
          '<p class="err">没有这一讲。</p><p class="crumb"><a href="#/">返回目录</a></p>',
          gen
        );
        return;
      }
      var html = '<article class="prose topic">' +
        '<p class="crumb"><a href="#/">返回目录</a></p>' +
        '<h2 class="page-title">' + escapeHtml(topic.title) + "</h2>";
      if (topic.points && topic.points.length) {
        html += "<h3>要点</h3><ul>" + topic.points.map(function (row) {
          return "<li>" + formatInline(row) + "</li>";
        }).join("") + "</ul>";
        html += "<h3>精要</h3>" + (topic.essence || []).map(function (row) {
          return "<p>" + formatInline(row) + "</p>";
        }).join("");
        html += '<p class="crumb crumb-end"><a href="#/">返回目录</a></p>';
      } else {
        html += '<p class="pending">总结稍后加入</p>';
      }
      html += "</article>";
      commitView(html, gen);
    } catch (err) {
      if (gen !== renderGen) return;
      commitView(
        '<p class="err">' + escapeHtml(err.message) + '</p><p class="crumb"><a href="#/">返回目录</a></p>',
        gen
      );
    }
  }

  function tokensOf(query) {
    return String(query || "").trim().toLowerCase().split(/\s+/).filter(Boolean);
  }

  function findToken(text, token) {
    var escaped = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    var match = new RegExp(escaped, "i").exec(text);
    return match ? match.index : -1;
  }

  function topicMatches(topic, tokens) {
    if (!tokens.length) return false;
    var hay = (topic.title + "\n" + (topic.body || "")).toLowerCase();
    return tokens.every(function (token) { return hay.indexOf(token) !== -1; });
  }

  function snippetFor(topic, tokens) {
    var body = topic.body || "";
    var idx = -1;
    var len = 0;
    var source = body;
    var i;
    for (i = 0; i < tokens.length; i++) {
      var at = findToken(body, tokens[i]);
      if (at !== -1 && (idx === -1 || at < idx)) {
        idx = at;
        len = tokens[i].length;
        source = body;
      }
    }
    if (idx === -1) {
      source = topic.title;
      for (i = 0; i < tokens.length; i++) {
        var atTitle = findToken(topic.title, tokens[i]);
        if (atTitle !== -1 && (idx === -1 || atTitle < idx)) {
          idx = atTitle;
          len = tokens[i].length;
        }
      }
    }
    if (idx === -1) return topic.title;
    var paraStart = source.lastIndexOf("\n", idx - 1);
    paraStart = paraStart === -1 ? 0 : paraStart + 1;
    var paraEnd = source.indexOf("\n", idx);
    if (paraEnd === -1) paraEnd = source.length;
    var start = Math.max(paraStart, idx - 12);
    var end = Math.min(paraEnd, idx + len + 18);
    var slice = source.slice(start, end).replace(/\s+/g, " ").trim();
    if (start > paraStart) slice = "…" + slice;
    if (end < paraEnd) slice = slice + "…";
    return slice;
  }

  function paintResults(results, list, query) {
    var tokens = tokensOf(query);
    if (!tokens.length) {
      results.innerHTML = '<p class="muted">输入关键词检索讲义。</p>';
      return;
    }
    var hits = list.filter(function (topic) { return topicMatches(topic, tokens); });
    if (!hits.length) {
      results.innerHTML = "<h3>检索结果</h3>" + '<p class="muted">没有匹配的讲义。</p>';
      return;
    }
    results.innerHTML = "<h3>检索结果</h3>" + hits.map(function (topic) {
      return '<a class="hit" href="#/t/' + encodeURIComponent(topic.id) + '">' +
        '<span class="hit-title">' + escapeHtml(topic.title) + "</span>" +
        '<span class="hit-snip">' + escapeHtml(snippetFor(topic, tokens)) + "</span>" +
      "</a>";
    }).join("");
  }

  async function renderSearch() {
    var gen = ++renderGen;
    showStatus('<p class="muted">正在载入……</p>');
    try {
      var list = await loadTopics();
      if (gen !== renderGen) return;
      if (!commitView(
        '<section class="lead">' +
          '<h2 class="page-title">搜索</h2>' +
          '<form class="search-bar" id="search-form" action="#" method="get">' +
            '<label class="sr-only" for="search-q">关键词</label>' +
            '<input type="search" id="search-q" name="q" placeholder="例如：DIKW、UTF-8、端口" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="search">' +
            '<button type="submit">检索</button>' +
          "</form>" +
        "</section>" +
        '<section class="work-list" id="search-results" aria-live="polite"></section>',
        gen
      )) return;
      var root = viewRoot();
      var input = root.querySelector("#search-q");
      var form = root.querySelector("#search-form");
      var results = root.querySelector("#search-results");
      function run() {
        if (!results || !results.isConnected) return;
        paintResults(results, list, input.value || "");
      }
      form.addEventListener("submit", function (ev) {
        ev.preventDefault();
        run();
      });
      input.addEventListener("input", run);
      run();
    } catch (err) {
      if (gen !== renderGen) return;
      commitView('<p class="err">载入失败：' + escapeHtml(err.message) + "</p>", gen);
    }
  }

  function route() {
    var parts = parseHash();
    var nextTab = tabOf(parts);
    var switching = crossfadeTab && currentTab !== null && nextTab !== currentTab && !prefersReducedMotion();
    crossfadeTab = false;
    currentTab = nextTab;
    fadeArmed = switching;
    pageMotion = (!switching && lastParts && !prefersReducedMotion()) ? pageDirection(lastParts, parts) : null;
    lastParts = parts.slice();
    if (switching) {
      pendingNavParts = parts;
      app.style.pointerEvents = "none";
    } else {
      pendingNavParts = null;
      app.style.pointerEvents = "";
      updateNav(parts);
      if (!pageMotion) scrollTop();
    }
    if (parts[0] === "t" && parts[1]) return renderTopic(parts[1]);
    if (parts[0] === "search") return renderSearch();
    return renderList();
  }

  document.querySelector(".tabbar").addEventListener("click", function (ev) {
    var link = ev.target.closest("a[data-nav]");
    if (!link) return;
    if (link.getAttribute("data-nav") === currentTab) return;
    crossfadeTab = true;
  });

  window.addEventListener("hashchange", route);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", route);
  else route();
})();
