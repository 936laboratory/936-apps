/* ============================================================
   936 laboratory 客户端渲染层（1.3.0）
   鉴权改为 API Key：status / keySave / keyClear；
   模型列表来自 /v1/models，下载清单来自 /v1/downloads。
   ============================================================ */
(() => {
  'use strict';
  if (!window.lab936Native && !window.Lab936Android && location.protocol === 'https:' && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
  const $ = id => document.getElementById(id), baseFetch = window.fetch.bind(window);
  const I18N = () => window.L936I18N;
  const t = (key, vars) => (I18N() ? I18N().t(key, vars) : key);
  const errorText = (code, fallback) => (I18N() ? I18N().errorText(code, fallback) : (fallback || code || ''));

  let timer = null, started = false, hasKey = false, deviceCache = null, localPanelTimer = null, localNotice = '';
  let activeModel = '', modelsCache = [], modelTypes = {}, downloadsCache = null;
  const callbacks = new Map();
  let sequence = 0;

  function makeError(code, message) {
    const err = new Error(message || errorText(code) || 'operation failed');
    if (code) err.code = code;
    return err;
  }

  window.__lab936Receive = (id, result) => {
    const r = callbacks.get(String(id));
    if (!r) return;
    clearTimeout(r.timer);
    callbacks.delete(String(id));
    try {
      const j = typeof result === 'string' ? JSON.parse(result) : result;
      if (j && j.ok) r.resolve(j.data || {});
      else r.reject(makeError(j && j.code, j && j.message));
    } catch (e) { r.reject(e); }
  };

  async function call(action, payload = {}) {
    if (window.lab936Native) {
      const r = await window.lab936Native.invoke(action, payload);
      if (!r || !r.ok) throw makeError(r && r.code, r && r.message);
      return r.data || {};
    }
    if (window.Lab936Android) return new Promise((resolve, reject) => {
      const id = String(++sequence);
      const guard = setTimeout(() => { callbacks.delete(id); reject(makeError('E_NETWORK')); }, 150000);
      callbacks.set(id, { resolve, reject, timer: guard });
      window.Lab936Android.postMessage(JSON.stringify({ id, action, payload }));
    });
    return webCall(action, payload);
  }

  /* ---------------- 网页版兜底：Key 只存内存 ---------------- */
  const API = 'https://api.936laboratory.com';
  let webKey = '', webDownloads = null;

  function apiError(status) {
    if (status === 401) return makeError('E_KEY_INVALID');
    if (status === 429) return makeError('E_RATE_LIMITED');
    return makeError('E_UPSTREAM');
  }

  async function webRequest(path, method = 'GET', body, withKey = true) {
    let r;
    try {
      r = await baseFetch(API + path, {
        method, credentials: 'omit', redirect: 'error',
        headers: { 'Content-Type': 'application/json', ...(withKey && webKey ? { Authorization: 'Bearer ' + webKey } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {})
      });
    } catch { throw makeError('E_NETWORK'); }
    const raw = await r.text();
    let data = {};
    if (raw && raw.trim()) {
      try { data = JSON.parse(raw); } catch { throw makeError('E_UPSTREAM'); }
    }
    return { status: r.status, data };
  }

  function modelMap(list) {
    return (Array.isArray(list) ? list : []).map(m => ({
      id: m.id,
      name: m.name || m.id,
      type: m.type === 'embedding' ? 'embedding' : 'chat',
      dimensions: Number(m.dimensions) || 0,
      desc: m.desc || ''
    }));
  }

  async function webDownloadsList(force) {
    if (webDownloads && !force) return webDownloads;
    const r = await webRequest('/v1/downloads', 'GET', null, false);
    if (r.status !== 200) throw apiError(r.status);
    webDownloads = Array.isArray(r.data.data) ? r.data.data : [];
    return webDownloads;
  }

  async function webCall(action, p) {
    if (action === 'status') return { hasKey: !!webKey, persistent: false };
    if (action === 'keySave') {
      const key = String(p.key || '').trim();
      if (!key) throw makeError('E_KEY_MISSING');
      let r;
      try {
        r = await baseFetch(API + '/v1/models', { method: 'GET', credentials: 'omit', redirect: 'error', headers: { Authorization: 'Bearer ' + key } });
      } catch { throw makeError('E_NETWORK'); }
      if (r.status === 401) throw makeError('E_KEY_INVALID');
      if (r.status !== 200) throw apiError(r.status);
      let data = {};
      try { data = await r.json(); } catch { throw makeError('E_UPSTREAM'); }
      webKey = key;
      return { ok: true, models: modelMap(data.data) };
    }
    if (action === 'keyClear') { webKey = ''; return { ok: true }; }
    if (action === 'deviceInfo') return { platform: 'web', memory: Number(navigator.deviceMemory) || 0, cores: Number(navigator.hardwareConcurrency) || 0 };
    if (action === 'downloads') return { models: await webDownloadsList() };
    if (action === 'localModels') {
      const list = await webDownloadsList();
      return { models: list.map(m => ({ id: m.id, downloaded: false, downloading: false, progress: 0, size: m.size, error: '' })) };
    }
    if (action === 'localDownload') {
      const list = await webDownloadsList();
      const m = list.find(x => x.id === p.id);
      if (!m || !m.url) throw makeError('E_MODEL_UNKNOWN');
      window.open(m.url, '_blank', 'noopener');
      return { opened: true };
    }
    if (action === 'chatLocal') throw makeError('E_LOCAL_UNAVAILABLE', t('web.localUnavailable'));
    if (action === 'historyLoad') return { chats: [], currentId: null, retainData: false };
    if (action === 'historySave') return { ok: true };
    if (action === 'models') {
      if (!webKey) throw makeError('E_KEY_MISSING');
      const r = await webRequest('/v1/models');
      if (r.status !== 200) throw apiError(r.status);
      return { models: modelMap(r.data.data) };
    }
    if (action === 'chat') {
      if (!webKey) throw makeError('E_KEY_MISSING');
      const r = await webRequest('/v1/chat/completions', 'POST', { model: p.model, messages: p.messages, max_tokens: 200, stream: false });
      if (r.status !== 200) throw apiError(r.status);
      return r.data;
    }
    if (action === 'embedding') {
      if (!webKey) throw makeError('E_KEY_MISSING');
      const input = String(p.input || '').slice(0, 8192);
      const r = await webRequest('/v1/embeddings', 'POST', { model: p.model, input, encoding_format: 'float' });
      if (r.status !== 200) throw apiError(r.status);
      const vec = r.data && r.data.data && r.data.data[0] && r.data.data[0].embedding;
      if (!Array.isArray(vec)) throw makeError('E_UPSTREAM');
      return { model: (r.data && r.data.model) || p.model, dimensions: vec.length, embedding: vec };
    }
    throw makeError('E_UNSUPPORTED');
  }

  /* ---------------- 设备、本地权重、模型 ---------------- */
  const response = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
  const sse = text => new Response('event: delta\ndata: ' + JSON.stringify({ text }) + '\n\nevent: done\ndata: {}\n\n', { headers: { 'Content-Type': 'text/event-stream' } });

  async function device() {
    if (deviceCache) return deviceCache;
    try { deviceCache = await call('deviceInfo'); } catch { deviceCache = { platform: 'web', memory: 0, cores: 0 }; }
    return deviceCache;
  }
  async function localStatus() {
    try {
      const r = await call('localModels');
      const map = {};
      (r.models || []).forEach(m => { map[m.id] = m; });
      return map;
    } catch {
      return {};
    }
  }
  function hardware(info, m) {
    const memory = Number(info.memory) || 8, cores = Number(info.cores) || 8;
    return memory >= (Number(m.min_memory_gb) || 2) && cores >= (Number(m.min_cores) || 2);
  }
  function sizeText(bytes) { return Math.round((Number(bytes) || 0) / 1000000) + ' MB'; }

  async function downloads(force) {
    if (downloadsCache && !force) return downloadsCache;
    try {
      const r = await call('downloads');
      downloadsCache = Array.isArray(r && r.models) ? r.models : [];
    } catch { if (!downloadsCache) downloadsCache = []; }
    return downloadsCache;
  }
  async function apiModels(force) {
    if (!hasKey) return [];
    if (modelsCache.length && !force) return modelsCache;
    try {
      const r = await call('models');
      modelsCache = Array.isArray(r && r.models) ? r.models : [];
    } catch { if (!modelsCache.length) modelsCache = []; }
    modelTypes = {};
    modelsCache.forEach(m => { modelTypes[m.id] = m.type === 'embedding' ? 'embedding' : 'chat'; });
    return modelsCache;
  }

  async function modelPayload() {
    const info = await device();
    const status = await localStatus();
    const list = await downloads();
    const localCapable = info.platform === 'win32' || info.platform === 'linux';
    const local = list.map(m => {
      const st = status[m.id] || {};
      const ok = hardware(info, m);
      const downloaded = st.downloaded === true;
      const ready = localCapable && ok && downloaded;
      return { id: m.id, name: m.name || m.model || m.id, type: 'chat', local: true, ready, locked: !ready, action: ready ? '' : 'download' };
    });
    const api = await apiModels();
    const apiList = api.map(m => {
      const name = m.name || m.id;
      const dims = m.type === 'embedding' && m.dimensions ? name + ' ' + t('chat.embeddingDims', { dims: m.dimensions }) : name;
      return { id: m.id, name: dims, type: m.type || 'chat', dimensions: m.dimensions || 0, desc: m.desc || '', api: true, locked: !hasKey, action: hasKey ? '' : 'key' };
    });
    const selectable = local.filter(m => m.ready).concat(apiList.filter(m => !m.locked));
    if (!selectable.some(m => m.id === activeModel)) activeModel = selectable.length ? selectable[0].id : '';
    return {
      ok: true, hasKey, active: activeModel,
      groups: [
        { id: 'local', label: '', models: local },
        { id: 'api', label: t('chat.apiGroup'), models: apiList, keyRequired: !hasKey }
      ]
    };
  }

  /* ---------------- chat.js 使用的 /api/* 适配 ---------------- */
  window.fetch = async (resource, opts = {}) => {
    const p = String(resource);
    if (!p.startsWith('/api/')) throw makeError('E_UNSUPPORTED');
    try {
      if (p === '/api/me') return response({ ok: true, hasKey });
      if (p === '/api/models') return response(await modelPayload());
      if (p === '/api/chats') {
        if ((opts.method || 'GET') === 'PUT') { await call('historySave', JSON.parse(opts.body)); return response({ ok: true }); }
        return response({ ok: true, ...await call('historyLoad') });
      }
      if (p === '/api/chat') {
        const body = JSON.parse(opts.body);
        const msgs = Array.isArray(body.messages) ? body.messages : [];
        const model = String(body.model || '');
        if (body.kind === 'embedding' || modelTypes[model] === 'embedding') {
          const last = [...msgs].reverse().find(m => m && m.role === 'user' && typeof m.content === 'string' && m.content.trim());
          if (!last) throw makeError(null, t('chat.emptyMessage'));
          const vec = await call('embedding', { model, input: last.content.slice(0, 8192) });
          return sse(JSON.stringify({ model: vec.model || model, dimensions: vec.dimensions, embedding: vec.embedding }));
        }
        let j;
        if (model.indexOf('local:') === 0) {
          j = await call('chatLocal', { model: model.slice(6), messages: body.messages, max_tokens: 200 });
        } else {
          if (!hasKey) throw makeError('E_KEY_MISSING');
          j = await call('chat', { model, messages: body.messages, max_tokens: 200 });
        }
        const text = j && j.choices && j.choices[0] && j.choices[0].message ? j.choices[0].message.content : '';
        if (typeof text !== 'string') throw makeError('E_UPSTREAM');
        return sse(text);
      }
      return response({ error: 'not_found' }, 404);
    } catch (e) {
      return response({ message: e.message || errorText(e.code), code: e.code || '' }, 503);
    }
  };

  window.lab936Client = {
    logout: async () => { try { await call('keyClear'); } catch (e) {} hasKey = false; location.reload(); },
    clearKey: async () => { try { await call('keyClear'); } catch (e) {} hasKey = false; location.reload(); },
    expired: () => location.reload()
  };
  window.lab936ActiveChanged = id => { activeModel = id; };

  /* ---------------- 门禁与抽屉底部 ---------------- */
  function showError(e) {
    const box = $('clientError');
    if (!box) return;
    box.textContent = e ? errorText(e.code, e.message || String(e)) : '';
  }
  function syncConnection() {
    if ($('drawerUser')) $('drawerUser').textContent = t('drawer.apiName');
    const state = $('drawerState');
    if (state) {
      state.textContent = t(hasKey ? 'drawer.connected' : 'drawer.disconnected');
      state.classList.toggle('is-on', hasKey);
    }
    if ($('logoutBtn')) $('logoutBtn').hidden = !hasKey;
  }
  function ready(keyPresent) {
    clearTimeout(timer);
    hasKey = !!keyPresent;
    $('clientGate').hidden = true;
    $('clientApp').hidden = false;
    syncConnection();
    if (!started) {
      started = true;
      const script = document.createElement('script');
      script.src = 'assets/chat.js';
      script.onload = syncConnection;
      document.body.appendChild(script);
    } else if (window.lab936RefreshModels) {
      window.lab936RefreshModels();
    }
  }
  function busy(value) {
    ['apiContinue', 'localDownload', 'keySubmit', 'cancelAuth'].forEach(id => { if ($(id)) $(id).disabled = value; });
  }
  function resetGate() {
    clearTimeout(timer);
    if ($('gateChoices')) $('gateChoices').hidden = false;
    if ($('keyForm')) $('keyForm').hidden = true;
    if ($('apiKeyInput')) $('apiKeyInput').value = '';
    if ($('authStatusText')) $('authStatusText').hidden = true;
    if ($('clientError')) $('clientError').textContent = '';
    if ($('cancelAuth')) $('cancelAuth').hidden = true;
    if ($('gateClose')) $('gateClose').hidden = !$('clientGate').classList.contains('is-modal');
    busy(false);
  }
  function showGate(modal) {
    $('clientGate').hidden = false;
    $('clientGate').classList.toggle('is-modal', !!modal);
    resetGate();
  }
  function openKeyForm() {
    if ($('gateChoices')) $('gateChoices').hidden = true;
    if ($('keyForm')) $('keyForm').hidden = false;
    if ($('cancelAuth')) $('cancelAuth').hidden = false;
    if ($('gateClose')) $('gateClose').hidden = true;
    if ($('clientError')) $('clientError').textContent = '';
    if ($('authStatusText')) $('authStatusText').hidden = true;
    setTimeout(() => { if ($('apiKeyInput')) $('apiKeyInput').focus(); }, 0);
  }
  window.lab936RequireKey = () => showGate(true);

  if ($('apiContinue')) $('apiContinue').onclick = openKeyForm;
  if ($('keyForm')) $('keyForm').onsubmit = async event => {
    event.preventDefault();
    const key = $('apiKeyInput') ? $('apiKeyInput').value.trim() : '';
    if (!key) { showError(makeError('E_KEY_MISSING')); return; }
    busy(true);
    showError(null);
    if ($('authStatusText')) { $('authStatusText').textContent = t('gate.verifying'); $('authStatusText').hidden = false; }
    try {
      modelsCache = []; modelTypes = {};
      const r = await call('keySave', { key });
      if (r && Array.isArray(r.models) && r.models.length) {
        modelsCache = r.models;
        r.models.forEach(m => { modelTypes[m.id] = m.type === 'embedding' ? 'embedding' : 'chat'; });
      }
      if ($('authStatusText')) $('authStatusText').hidden = true;
      if ($('apiKeyInput')) $('apiKeyInput').value = '';
      if ($('keyForm')) $('keyForm').hidden = true;
      activeModel = '';
      ready(true);
    } catch (e) {
      if ($('authStatusText')) $('authStatusText').hidden = true;
      showError(e);
      busy(false);
    }
  };
  if ($('cancelAuth')) $('cancelAuth').onclick = resetGate;
  if ($('gateClose')) $('gateClose').onclick = () => { clearTimeout(timer); $('clientGate').hidden = true; };

  /* ---------------- 本地权重 ---------------- */
  function openLocalPanel(highlight) {
    localNotice = '';
    $('localSheet').hidden = false;
    refreshLocalPanel(highlight);
    clearInterval(localPanelTimer);
    localPanelTimer = setInterval(() => {
      if ($('localSheet').hidden) { clearInterval(localPanelTimer); return; }
      refreshLocalPanel(highlight);
    }, 900);
  }
  function closeLocalPanel() { $('localSheet').hidden = true; clearInterval(localPanelTimer); }
  async function refreshLocalPanel(highlight) {
    const info = await device(), status = await localStatus(), list0 = await downloads();
    const localCapable = info.platform === 'win32' || info.platform === 'linux';
    if ($('localLead')) $('localLead').textContent = localCapable ? t('local.leadDesktop') : t('local.leadOther');
    const list = $('localList');
    list.innerHTML = '';
    let downloading = false;
    list0.forEach(m => {
      const st = status[m.id] || {};
      const ok = hardware(info, m);
      const downloaded = st.downloaded === true;
      if (st.downloading) downloading = true;
      const row = document.createElement('div');
      row.className = 'local-model' + (highlight === m.id ? ' is-highlight' : '');
      const head = document.createElement('div');
      head.className = 'local-model__head';
      const name = document.createElement('span');
      name.className = 'local-model__name';
      name.textContent = m.name || m.model || m.id;
      const meta = document.createElement('span');
      meta.className = 'local-model__meta';
      meta.textContent = t('local.meta', {
        size: sizeText(m.size),
        memory: Number(m.min_memory_gb) || 2,
        cores: Number(m.min_cores) || 2
      });
      head.append(name, meta);
      row.appendChild(head);
      const line = document.createElement('p');
      line.className = 'local-model__desc';
      line.textContent = t('local.desc', { quantization: m.quantization || 'Q4_K_M' });
      row.appendChild(line);
      if (!ok) {
        const warn = document.createElement('p');
        warn.className = 'local-model__warn';
        warn.textContent = t('local.insufficient');
        row.appendChild(warn);
      } else if (st.downloading) {
        const track = document.createElement('div');
        track.className = 'local-model__track';
        const bar = document.createElement('i');
        bar.style.width = Math.max(2, Number(st.progress) || 0) + '%';
        track.appendChild(bar);
        const label = document.createElement('span');
        label.className = 'local-model__state';
        label.textContent = t('local.downloading', { percent: Math.floor(Number(st.progress) || 0) });
        row.append(track, label);
      } else if (downloaded) {
        const state = document.createElement('span');
        state.className = 'local-model__state';
        state.textContent = t('local.downloaded');
        row.appendChild(state);
        if (localCapable) {
          const use = document.createElement('button');
          use.type = 'button';
          use.className = 'client-button client-button--small';
          use.textContent = t('local.use');
          use.onclick = () => {
            activeModel = m.id;
            closeLocalPanel();
            if (window.lab936RefreshModels) window.lab936RefreshModels();
          };
          row.appendChild(use);
        }
      } else {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'client-button client-button--small';
        btn.textContent = t('local.download');
        btn.onclick = async () => {
          btn.disabled = true;
          try {
            if (!window.lab936Native && !window.Lab936Android) {
              if (!m.url) { localNotice = t('local.downloadFail'); $('localNote').textContent = localNotice; btn.disabled = false; return; }
              window.open(m.url, '_blank', 'noopener');
              localNotice = t('local.openedBrowser');
              $('localNote').textContent = localNotice;
              btn.disabled = false;
              return;
            }
            const r = await call('localDownload', { id: m.id });
            if (r && r.opened) localNotice = t('local.openedBrowser');
            refreshLocalPanel(highlight);
          } catch (e) {
            localNotice = errorText(e.code, e.message) || t('local.downloadFail');
            $('localNote').textContent = localNotice;
            btn.disabled = false;
          }
        };
        row.appendChild(btn);
      }
      list.appendChild(row);
    });
    $('localNote').textContent = localNotice || (list0.length
      ? (localCapable ? t('local.noteDesktop') : t('local.noteOther'))
      : t('local.loadFail'));
    if (!downloading) clearInterval(localPanelTimer);
  }
  if ($('localClose')) $('localClose').onclick = closeLocalPanel;
  if ($('localScrim')) $('localScrim').onclick = closeLocalPanel;
  if ($('localDownload')) $('localDownload').onclick = () => { ready(hasKey); openLocalPanel(); };

  window.lab936ModelAction = m => {
    if (!m) return;
    if (m.action === 'key') return showGate(true);
    if (m.action === 'download') return openLocalPanel(m.id);
    if (m.url) window.open(m.url, '_blank', 'noopener');
  };

  /* ---------------- 启动 ---------------- */
  call('status').then(r => {
    if (r && r.hasKey) ready(true);
    else showGate(false);
  }).catch(e => {
    showGate(false);
    showError(e);
  });
})();
