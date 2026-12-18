/* ============================================================
   936 对话前端（原生 JS，IIFE）
   1.3.0：全部用户可见文案走 L936I18N；
   模型分组由 client.js 从 /v1/models 与 /v1/downloads 传入。
   ============================================================ */
(function () {
  'use strict';
  document.body.classList.add('chat-native-menu');

  var $ = function (id) { return document.getElementById(id); };
  var chatScroll = $('chatScroll'), chatList = $('chatList'), emptyState = $('emptyState');
  var input = $('chatInput'), sendBtn = $('sendBtn');
  var brandModel = $('brandModel'), brandBtn = $('brandBtn');
  var jumpBtn = $('jumpBtn'), toastEl = $('toast');

  function t(key, vars) {
    var i = window.L936I18N;
    return i ? i.t(key, vars) : key;
  }
  function errText(code, fallback) {
    var i = window.L936I18N;
    return i ? i.errorText(code, fallback) : (fallback || code || '');
  }
  function requestError(j, fallbackKey) {
    var e = new Error(j && j.message ? j.message : t(fallbackKey || 'chat.genFail'));
    if (j && j.code) e.code = j.code;
    return e;
  }
  function errorMessage(e, fallbackKey) {
    if (!e) return t(fallbackKey || 'chat.genFail');
    return errText(e.code, e.message) || t(fallbackKey || 'chat.genFail');
  }
  var SPEECH_LANG = { 'zh-Hans': 'zh-CN', 'zh-Hant': 'zh-TW', 'en': 'en-US', 'ja': 'ja-JP' };
  function speechLang() {
    var i = window.L936I18N;
    return SPEECH_LANG[i && i.lang ? i.lang : 'en'] || 'en-US';
  }

  var state = {
    retainData: false,
    chats: [],          // [{id,title,model,messages:[{role,content}],updatedAt}]
    currentId: null,    // null = 未保存的新对话
    activeModel: '',
    busy: false,        // 生成中
    searchQuery: '',    // 抽屉搜索词
    models: [],
    modelGroups: null,  // 客户端分组模型（本地 / 936 laboratory API models）
    hasKey: true
  };

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // 容错 JSON 解析：把非 JSON 响应统一转成友好提示。
  function readJson(r) {
    return r.text().then(function (body) {
      try { return JSON.parse(body); } catch (e) {
        throw new Error(r.status >= 500 ? t('chat.serviceUnavailable') : t('chat.responseInvalid', { status: r.status }));
      }
    });
  }

  /* ---------------- 历史会话 ---------------- */
  var saveTimer = null;
  function loadStore() {
    return fetch('/api/chats').then(readJson).then(function (j) {
      if (!j || !j.ok) return;
      state.retainData = j.retainData !== false;
      if (!state.retainData) toast(t('chat.noRetain'));
      state.chats = Array.isArray(j.chats) ? j.chats : [];
      state.currentId = j.currentId || null;
      renderChat(); renderDrawer();
    }).catch(function () {});
  }
  function saveStore() {
    if (!state.retainData) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      fetch('/api/chats', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chats: state.chats, currentId: state.currentId })
      }).catch(function () {});
    }, 350);
  }
  function currentChat() {
    if (!state.currentId) return null;
    for (var i = 0; i < state.chats.length; i++) if (state.chats[i].id === state.currentId) return state.chats[i];
    state.currentId = null;
    return null;
  }
  function touchChat(title, model) {
    var c = currentChat();
    if (!c) {
      c = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), title: title, model: model, messages: [], updatedAt: Date.now() };
      state.chats.unshift(c);
      state.currentId = c.id;
    }
    c.updatedAt = Date.now();
    return c;
  }
  function deleteChat(id) {
    state.chats = state.chats.filter(function (c) { return c.id !== id; });
    if (state.currentId === id) { state.currentId = null; renderChat(); }
    saveStore(); renderDrawer();
  }

  /* ---------------- 渲染：对话区 ---------------- */
  var ICON_COPY = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg>';
  var ICON_REDO = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.6-6.3M21 4v5h-5"/></svg>';
  var ICON_SPEAK = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 6a9 9 0 0 1 0 12"/></svg>';
  var ICON_DEL = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m2 0v13a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V7"/></svg>';
  var ICON_CHECK = '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5 9.5 18 20 6.5"/></svg>';
  var ICON_PIN = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3h6v6l2.5 3.5h-11L9 9z"/><path d="M12 12.5V21"/></svg>';
  var ICON_PIN_OFF = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3h6v6l2.5 3.5h-11L9 9z"/><path d="M12 12.5V21"/><path d="M4 4l16 16"/></svg>';

  function actionRow(msg, idx) {
    var row = document.createElement('div');
    row.className = 'msg__actions';
    function btn(icon, label, fn) {
      var b = document.createElement('button');
      b.className = 'act';
      b.setAttribute('aria-label', label);
      b.title = label;
      b.innerHTML = icon;
      b.addEventListener('click', function () { fn(b); });
      row.appendChild(b);
    }
    btn(ICON_COPY, t('chat.copy'), function () {
      (navigator.clipboard ? navigator.clipboard.writeText(msg.content) : Promise.reject())
        .then(function () { toast(t('chat.copied')); })
        .catch(function () { toast(t('chat.copyFail')); });
    });
    btn(ICON_SPEAK, t('chat.speak'), function (b) {
      if (window.speechSynthesis && speechSynthesis.speaking) { speechSynthesis.cancel(); b.classList.remove('is-on'); return; }
      if (window.speechSynthesis) {
        var u = new SpeechSynthesisUtterance(msg.content.slice(0, 800));
        u.lang = speechLang();
        u.onend = function () { b.classList.remove('is-on'); };
        speechSynthesis.speak(u);
        b.classList.add('is-on');
      }
    });
    var chat = currentChat();
    var isLast = chat && idx === chat.messages.length - 1 && !state.busy;
    if (isLast) btn(ICON_REDO, t('chat.regenerate'), function () { regenerate(); });
    requestAnimationFrame(function () { row.classList.add('is-show'); });
    return row;
  }

  function renderChat() {
    var chat = currentChat();
    chatList.innerHTML = '';
    var msgs = chat ? chat.messages : [];
    emptyState.style.display = msgs.length ? 'none' : '';
    msgs.forEach(function (m, i) {
      var wrap = document.createElement('div');
      if (m.role === 'user') {
        wrap.className = 'msg msg--user';
        var bub = document.createElement('div');
        bub.className = 'msg__bubble';
        bub.textContent = m.content;
        wrap.appendChild(bub);
      } else {
        wrap.className = 'msg msg--bot';
        var textEl = document.createElement('div');
        textEl.className = 'msg__text';
        textEl.textContent = m.content;
        wrap.appendChild(textEl);
        wrap.appendChild(actionRow(m, i));
      }
      chatList.appendChild(wrap);
    });
    scrollBottom(true);
  }

  function scrollBottom(instant) {
    requestAnimationFrame(function () {
      chatScroll.scrollTo({ top: chatScroll.scrollHeight, behavior: instant ? 'auto' : 'smooth' });
    });
  }
  function nearBottom() {
    return chatScroll.scrollHeight - chatScroll.scrollTop - chatScroll.clientHeight < 140;
  }

  /* ---------------- 渲染：抽屉（置顶 / 最近 / 搜索） ---------------- */
  function dateBucket(ts) {
    var d = new Date(ts || 0);
    var now = new Date();
    var start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    var time = d.getTime();
    if (time >= start) return 'drawer.today';
    if (time >= start - 86400000) return 'drawer.yesterday';
    return 'drawer.earlier';
  }

  function chatItem(c) {
    var item = document.createElement('div');
    item.className = 'chat-item' + (c.id === state.currentId ? ' is-current' : '');
    var opener = document.createElement('button');
    opener.className = 'chat-item__open'; opener.type = 'button';
    var title = document.createElement('span');
    title.className = 'chat-item__title';
    title.textContent = c.title;
    var actions = document.createElement('div');
    actions.className = 'chat-item__actions';

    var pin = document.createElement('button');
    pin.className = 'chat-item__action' + (c.pinned ? ' is-pinned' : '');
    pin.setAttribute('aria-label', c.pinned ? t('drawer.unpin') : t('drawer.pin'));
    pin.title = c.pinned ? t('drawer.unpin') : t('drawer.pin');
    pin.innerHTML = ICON_PIN;
    pin.addEventListener('click', function (e) {
      e.stopPropagation();
      c.pinned = !c.pinned;
      saveStore(); renderDrawer();
    });

    var del = document.createElement('button');
    del.className = 'chat-item__action chat-item__action--del';
    del.setAttribute('aria-label', t('drawer.delete'));
    del.title = t('drawer.delete');
    del.innerHTML = ICON_DEL;
    del.addEventListener('click', function (e) { e.stopPropagation(); deleteChat(c.id); });

    actions.appendChild(pin); actions.appendChild(del);
    opener.appendChild(title); item.appendChild(opener); item.appendChild(actions);
    function open() {
      state.currentId = c.id; saveStore();
      closeDrawer(); renderChat(); renderDrawer();
    }
    opener.addEventListener('click', open);
    return item;
  }

  function renderDrawer() {
    var q = String(state.searchQuery || '').trim().toLowerCase();
    var all = state.chats.slice().filter(function (c) {
      return !q || String(c.title || '').toLowerCase().indexOf(q) >= 0;
    });
    var pinned = all.filter(function (c) { return c.pinned; });
    var recent = all.filter(function (c) { return !c.pinned; }).sort(function (a, b) {
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });

    var pinSection = $('pinSection'), pinnedList = $('pinnedList');
    pinnedList.innerHTML = '';
    pinSection.hidden = !pinned.length;
    pinned.forEach(function (c) { pinnedList.appendChild(chatItem(c)); });

    var recentList = $('recentList');
    recentList.innerHTML = '';
    var bucket = '';
    recent.forEach(function (c) {
      var b = dateBucket(c.updatedAt);
      if (b !== bucket) {
        bucket = b;
        var sub = document.createElement('div');
        sub.className = 'drawer__sublabel';
        sub.textContent = t(b);
        recentList.appendChild(sub);
      }
      recentList.appendChild(chatItem(c));
    });

    var empty = $('drawerEmpty');
    empty.hidden = all.length > 0;
    empty.textContent = q ? t('drawer.noMatch') : t('drawer.empty');
    $('recentSection').hidden = !recent.length && !!q;
  }

  /* ---------------- 抽屉/弹层开关 ---------------- */
  function syncDrawerAccessibility() { $('drawer').inert = !window.matchMedia('(min-width:1000px)').matches && !$('drawer').classList.contains('is-open'); }
  function openDrawer() { $('drawer').classList.add('is-open'); $('drawerScrim').classList.add('is-show'); syncDrawerAccessibility(); renderDrawer(); }
  function closeDrawer() { $('drawer').classList.remove('is-open'); $('drawerScrim').classList.remove('is-show'); syncDrawerAccessibility(); }
  window.matchMedia('(min-width:1000px)').addEventListener('change', syncDrawerAccessibility);
  syncDrawerAccessibility();

  function openModelMenu() {
    renderModels();
    $('modelMenu').classList.add('is-open');
    $('sheetScrim').classList.add('is-show');
    var sel = $('modelSelect'); if (sel) sel.setAttribute('aria-expanded', 'true');
  }
  function closeModelMenu() {
    $('modelMenu').classList.remove('is-open');
    $('sheetScrim').classList.remove('is-show');
    var sel = $('modelSelect'); if (sel) sel.setAttribute('aria-expanded', 'false');
  }

  var toastTimer = null;
  function toast(text) {
    toastEl.textContent = text;
    toastEl.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('is-show'); }, 2200);
  }

  /* ---------------- 模型 ---------------- */
  function findModel(id) {
    for (var i = 0; i < state.models.length; i++) if (state.models[i].id === id) return state.models[i];
    return null;
  }
  function modelName(id) {
    var m = findModel(id);
    return m ? m.name : id;
  }
  // CJK 空隙规整：渲染前合并相邻 CJK 字符间的空格。
  function fixCjkSpaces(s) {
    return String(s).replace(/([\u4e00-\u9fff\u3000-\u303f\uff01-\uff5e\u2018\u2019\u201c\u201d\u2026\u2014])[ \t]+(?=[\u4e00-\u9fff\u3000-\u303f\uff01-\uff5e\u2018\u2019\u201c\u201d\u2026\u2014])/g, '$1');
  }
  function syncDrawerFoot() {
    var stateEl = $('drawerState');
    if (stateEl) {
      stateEl.textContent = t(state.hasKey ? 'drawer.connected' : 'drawer.disconnected');
      stateEl.classList.toggle('is-on', state.hasKey);
    }
    if ($('logoutBtn')) $('logoutBtn').hidden = !state.hasKey;
  }
  function renderBrand() {
    brandModel.textContent = ' ' + (state.activeModel || '');
    brandBtn.classList.remove('is-loading');
    var selectLabel = $('modelSelectLabel');
    if (selectLabel) selectLabel.textContent = modelName(state.activeModel) || t('chat.selectModel');
  }
  function modelItem(m) {
    var b = document.createElement('button');
    b.className = 'model-item' + (m.locked ? ' is-locked' : '');
    var isActive = m.id === state.activeModel;
    b.innerHTML =
      '<span class="model-item__meta"><span class="model-item__name">' + esc(m.name) + '</span>' +
      (m.desc ? '<div class="model-item__desc">' + esc(m.desc) + '</div>' : '') + '</span>' +
      (isActive ? '<span class="model-item__check">' + ICON_CHECK + '</span>' : '');
    b.addEventListener('click', function () {
      if (m.action && window.lab936ModelAction) { window.lab936ModelAction(m); return; }
      if (!isActive) switchModel(m.id);
    });
    return b;
  }
  function keyRow() {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'model-login';
    b.textContent = t('chat.keyRequired');
    b.addEventListener('click', function () {
      if (window.lab936RequireKey) window.lab936RequireKey();
    });
    return b;
  }
  function renderModels() {
    var list = $('modelList');
    list.innerHTML = '';
    if (state.modelGroups && state.modelGroups.length) {
      state.modelGroups.forEach(function (group) {
        if (group.label) {
          var label = document.createElement('div');
          label.className = 'modelmenu__group';
          label.textContent = group.label;
          list.appendChild(label);
        }
        (group.models || []).forEach(function (m) { list.appendChild(modelItem(m)); });
        if (group.keyRequired) list.appendChild(keyRow());
      });
      return;
    }
    state.models.forEach(function (m) { list.appendChild(modelItem(m)); });
  }

  function fetchModels() {
    return fetch('/api/models').then(readJson).then(function (j) {
      if (!j || !j.ok) return;
      state.hasKey = j.hasKey !== false;
      if (Array.isArray(j.groups) && j.groups.length) {
        state.modelGroups = j.groups;
        state.models = [];
        j.groups.forEach(function (g) { (g.models || []).forEach(function (m) { state.models.push(m); }); });
      } else {
        state.modelGroups = null;
        state.models = j.models || [];
      }
      state.activeModel = j.active || '';
      syncDrawerFoot();
      renderBrand();
      renderModels();
    }).catch(function () {});
  }
  window.lab936RefreshModels = function () { return fetchModels(); };

  function switchModel(id) {
    if (!findModel(id)) return;
    state.activeModel = id;
    if (window.lab936ActiveChanged) window.lab936ActiveChanged(id);
    renderBrand(); renderModels(); closeModelMenu();
  }

  function setBusy(b) {
    state.busy = b;
    renderBrand();
    sendBtn.disabled = b || !input.value.trim();
    input.placeholder = b ? t('chat.replying') : t('chat.inputPh');
  }

  function appendUser(text) {
    var wrap = document.createElement('div');
    wrap.className = 'msg msg--user';
    var bub = document.createElement('div');
    bub.className = 'msg__bubble';
    bub.textContent = text;
    wrap.appendChild(bub);
    chatList.appendChild(wrap);
  }

  function appendBotStreaming() {
    var wrap = document.createElement('div');
    wrap.className = 'msg msg--bot';
    var textEl = document.createElement('div');
    textEl.className = 'msg__text msg__cursor';
    wrap.appendChild(textEl);
    chatList.appendChild(wrap);
    return textEl;
  }

  function modelKind(id) {
    var m = findModel(id);
    return m && m.type === 'embedding' ? 'embedding' : 'chat';
  }

  function runReply(chat, history) {
    var textEl = appendBotStreaming();
    scrollBottom();
    var acc = '';
    function finish() {
      textEl.classList.remove('msg__cursor');
      if (!acc) { acc = t('chat.emptyReply'); textEl.textContent = acc; }
      chat.messages.push({ role: 'assistant', content: acc });
      chat.updatedAt = Date.now();
      saveStore();
      setBusy(false);
      renderChat();
      renderDrawer();
    }
    fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: state.activeModel, messages: history, max_tokens: 200, kind: modelKind(state.activeModel) })
    }).then(function (r) {
      if (!r.ok || !r.body) return readJson(r).then(function (j) { throw requestError(j, 'chat.genFail'); });
      var reader = r.body.getReader();
      var dec = new TextDecoder();
      var buf = '';
      function pump() {
        return reader.read().then(function (v) {
          if (v.done) return finish();
          buf += dec.decode(v.value, { stream: true });
          var idx;
          while ((idx = buf.indexOf('\n\n')) >= 0) {
            var frame = buf.slice(0, idx);
            buf = buf.slice(idx + 2);
            var ev = '', data = '';
            frame.split('\n').forEach(function (l) {
              if (l.indexOf('event:') === 0) ev = l.slice(6).trim();
              if (l.indexOf('data:') === 0) data += l.slice(5).trim();
            });
            if (ev === 'delta' && data) {
              try {
                acc = fixCjkSpaces(acc + (JSON.parse(data).text || ''));
                textEl.textContent = acc;
                if (nearBottom()) scrollBottom();
              } catch (e) {}
            } else if (ev === 'done') {
              return finish();
            } else if (ev === 'error' && data) {
              try { toast(JSON.parse(data).message || t('chat.genFail')); } catch (e) { toast(t('chat.genFail')); }
            }
          }
          return pump();
        });
      }
      return pump();
    }).catch(function (e) {
      textEl.classList.remove('msg__cursor');
      if (e && e.code === 'E_RATE_LIMITED') toast(t('chat.rateLimited'));
      else if (!acc) textEl.textContent = t('chat.genFailDetail', { message: errorMessage(e) });
      setBusy(false);
    });
  }

  function send() {
    var text = input.value.trim();
    if (!text || state.busy) return;
    if (!state.activeModel) { toast(t('chat.chooseModelFirst')); return; }
    if (!state.hasKey && state.activeModel.indexOf('local:') !== 0) {
      toast(t('chat.needKey'));
      if (window.lab936RequireKey) window.lab936RequireKey();
      return;
    }
    input.value = ''; updateSend();
    emptyState.style.display = 'none';

    var chat = touchChat(text.slice(0, 24), state.activeModel);
    chat.model = state.activeModel;
    var history = chat.messages.map(function (m) { return { role: m.role, content: m.content }; });
    history.push({ role: 'user', content: text });
    chat.messages.push({ role: 'user', content: text });
    chat.updatedAt = Date.now();

    appendUser(text);
    scrollBottom();
    setBusy(true);
    renderDrawer();
    runReply(chat, history);
  }

  function regenerate() {
    var chat = currentChat();
    if (!chat || state.busy) return;
    if (!state.activeModel) { toast(t('chat.chooseModelFirst')); return; }
    if (!state.hasKey && state.activeModel.indexOf('local:') !== 0) { toast(t('chat.needKey')); return; }
    while (chat.messages.length && chat.messages[chat.messages.length - 1].role === 'assistant') chat.messages.pop();
    if (!chat.messages.length) return;
    saveStore();
    renderChat();
    var history = chat.messages.map(function (m) { return { role: m.role, content: m.content }; });
    setBusy(true);
    runReply(chat, history);
  }

  /* ---------------- 事件绑定 ---------------- */
  function updateSend() {
    sendBtn.disabled = state.busy || !input.value.trim();
    sendBtn.classList.toggle('is-on', !!input.value.trim() && !state.busy);
  }
  input.addEventListener('input', updateSend);
  input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); }
  });
  sendBtn.addEventListener('click', send);
  $('menuBtn').addEventListener('click', openDrawer);
  $('drawerClose').addEventListener('click', closeDrawer);
  $('drawerScrim').addEventListener('click', closeDrawer);
  $('brandBtn').addEventListener('click', function () {
    if ($('modelMenu').classList.contains('is-open')) closeModelMenu(); else openModelMenu();
  });
  if ($('modelSelect')) $('modelSelect').addEventListener('click', function () {
    if ($('modelMenu').classList.contains('is-open')) closeModelMenu(); else openModelMenu();
  });
  $('sheetScrim').addEventListener('click', closeModelMenu);
  $('newBtn').addEventListener('click', newChat);
  $('drawerNew').addEventListener('click', function () { newChat(); closeDrawer(); });
  var searchWrap = $('drawerSearchWrap'), searchInput = $('drawerSearch');
  $('drawerSearchBtn').addEventListener('click', function () {
    var show = searchWrap.hidden;
    searchWrap.hidden = !show;
    if (show) { setTimeout(function () { searchInput.focus(); }, 0); }
    else { searchInput.value = ''; state.searchQuery = ''; renderDrawer(); }
  });
  searchInput.addEventListener('input', function () {
    state.searchQuery = searchInput.value;
    renderDrawer();
  });
  $('plusBtn').addEventListener('click', function () { toast(t('chat.attachmentUnsupported')); });
  $('micBtn').addEventListener('click', function () { toast(t('chat.voiceUnavailable')); });

  // 清除 API Key：第一次点击提示，4 秒内再次点击确认（不依赖系统 confirm 对话框）。
  var clearArmed = false, clearTimer = null;
  $('logoutBtn').addEventListener('click', function () {
    if (!clearArmed) {
      clearArmed = true;
      toast(t('drawer.clearKeyConfirm'));
      clearTimeout(clearTimer);
      clearTimer = setTimeout(function () { clearArmed = false; }, 4000);
      return;
    }
    clearArmed = false;
    clearTimeout(clearTimer);
    if (window.lab936Client) { window.lab936Client.logout(); return; }
    location.reload();
  });
  jumpBtn.addEventListener('click', function () { scrollBottom(); });
  chatScroll.addEventListener('scroll', function () {
    jumpBtn.classList.toggle('is-show', !nearBottom());
  });

  function newChat() {
    state.currentId = null;
    saveStore();
    renderChat(); renderDrawer();
    input.focus();
  }

  /* ---------------- 启动 ---------------- */
  renderChat();
  renderDrawer();
  updateSend();
  syncDrawerFoot();
  loadStore().then(fetchModels).then(function () {
    var chat = currentChat();
    if (chat && chat.model && chat.model !== state.activeModel && findModel(chat.model)) {
      // 上次对话所用模型与当前激活不同：仍用当前激活模型继续
      state.activeModel = chat.model;
      renderBrand();
    }
  });
})();
