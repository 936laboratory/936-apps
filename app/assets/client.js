(() => {
  'use strict';
  if (!window.lab936Native && !window.Lab936Android && location.protocol === 'https:' && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
  const $ = id => document.getElementById(id), baseFetch = window.fetch.bind(window);
  let timer = null, started = false, user = null, deviceCache = null, localPanelTimer = null, localNotice = '';
  let activeModel = '', localModelsState = {};
  const callbacks = new Map();
  let sequence = 0;

  window.__lab936Receive = (id, result) => {
    const r = callbacks.get(String(id));
    if (!r) return;
    clearTimeout(r.timer);
    callbacks.delete(String(id));
    try {
      const j = typeof result === 'string' ? JSON.parse(result) : result;
      j.ok ? r.resolve(j.data) : r.reject(new Error(j.message || '操作未完成。'));
    } catch (e) { r.reject(e); }
  };
  async function call(action, payload = {}) {
    if (window.lab936Native) {
      const r = await window.lab936Native.invoke(action, payload);
      if (!r.ok) throw new Error(r.message || '操作未完成。');
      return r.data;
    }
    if (window.Lab936Android) return new Promise((resolve, reject) => {
      const id = String(++sequence), t = setTimeout(() => { callbacks.delete(id); reject(new Error('请求超时，请稍后重试。')); }, 150000);
      callbacks.set(id, { resolve, reject, timer: t });
      window.Lab936Android.postMessage(JSON.stringify({ id, action, payload }));
    });
    return webCall(action, payload);
  }

  let webToken = '', webProfile = null, webPending = null, webMode = '', authorizationWindow = null;
  const API = 'https://api.936laboratory.com', ACCOUNTS = 'https://accounts.936laboratory.com';
  const INSUFFICIENT = '此设备无法进行推理，可使用936 laboratory API来使用我们的模型';
  const LOCAL_MODELS = [
    { id: 'local:936-0.1', name: '936-0.1（local）', file: '936-0.1-Final-Q4_K_M.gguf', size: 91230560, minMemory: 2, minCores: 2, url: 'https://download.936laboratory.com/models/936-0.1-Final/936-0.1-Final-Q4_K_M.gguf' },
    { id: 'local:936-0.5', name: '936-0.5（local）', file: '936-0.5-exp-3-Q4_K_M.gguf', size: 397807520, minMemory: 4, minCores: 4, url: 'https://download.936laboratory.com/models/936-0.5-series/936-0.5-exp-3-Q4_K_M.gguf' }
  ];
  const RESERVED_MODELS = [{ id: '936-1-Hydrogen', local: true, enabled: false, visible: false }];

  async function webRequest(origin, path, method = 'GET', body) {
    let r;
    try {
      r = await baseFetch(origin + path, {
        method, credentials: 'omit', redirect: 'error',
        headers: { 'Content-Type': 'application/json', ...(webToken ? { Authorization: 'Bearer ' + webToken } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {})
      });
    } catch { throw new Error('服务暂时不可用，请检查网络后重试。'); }
    const raw = await r.text();
    let data = {};
    if (raw && raw.trim()) {
      try { data = JSON.parse(raw); } catch { throw new Error('服务暂时不可用，请稍后重试。'); }
    }
    return { status: r.status, data };
  }
  const base64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

  async function webCall(action, p) {
    if (action === 'status') return { loggedIn: false };
    if (action === 'deviceInfo') return { platform: 'web', memory: Number(navigator.deviceMemory) || 0, cores: Number(navigator.hardwareConcurrency) || 0 };
    if (action === 'localModels') return { models: LOCAL_MODELS.map(m => ({ id: m.id, downloaded: false, downloading: false, progress: 0 })) };
    if (action === 'localDownload') {
      const m = LOCAL_MODELS.find(x => x.id === p.id);
      if (!m) throw new Error('不支持的模型。');
      window.open(m.url, '_blank', 'noopener');
      return { opened: true };
    }
    if (action === 'chatLocal') throw new Error('本地推理当前仅在 Windows 与 Linux 客户端提供。');
    if (action === 'accountStart') {
      const verifier = base64(crypto.getRandomValues(new Uint8Array(32)));
      const challenge = base64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
      const r = await webRequest(ACCOUNTS, '/api/client-auth/start', 'POST', { client_id: '936-inference-service', code_challenge_method: 'S256', code_challenge: challenge });
      if (r.status !== 200) throw new Error('暂时无法登录。');
      webPending = { verifier, device: r.data.device_code };
      const u = new URL(r.data.verification_uri);
      if (u.origin !== ACCOUNTS || u.pathname !== '/auth') throw new Error('授权地址无效。');
      if (!authorizationWindow || authorizationWindow.closed) throw new Error('请允许打开授权窗口后重试。');
      authorizationWindow.location.href = u.href;
      return r.data;
    }
    if (action === 'accountPoll') {
      if (!webPending) throw new Error('请重新发起登录。');
      const r = await webRequest(ACCOUNTS, '/api/client-auth/poll', 'POST', { device_code: webPending.device, code_verifier: webPending.verifier });
      if ([202, 429].includes(r.status)) return { pending: true };
      if (r.status !== 200) throw new Error('授权未完成，请重新登录。');
      webToken = r.data.access_token;
      webProfile = { ...r.data.user, retainData: false };
      webMode = 'account'; webPending = null;
      return { loggedIn: true, user: webProfile, persistent: false };
    }
    if (action === 'logout') {
      if (webMode === 'account' && webToken) {
        const r = await webRequest(ACCOUNTS, '/api/client-auth/revoke', 'POST', {});
        if (r.status !== 200) throw new Error('退出未完成，请稍后重试。');
      }
      webToken = ''; webProfile = null;
      return { ok: true };
    }
    if (action === 'historyLoad') return { chats: [], currentId: null, retainData: false };
    if (action === 'historySave') return { ok: true };
    if (!webToken) throw new Error('请先登录。');
    if (action === 'models') {
      const r = await webRequest(API, '/v1/models');
      if (r.status !== 200) throw new Error('暂时无法载入模型。');
      return { models: (r.data.data || []).filter(m => ['936-0.1', '936-0.5'].includes(m.id)).map(m => ({ id: m.id, name: m.id, desc: '' })) };
    }
    if (action === 'chat') {
      const r = await webRequest(API, '/v1/chat/completions', 'POST', { model: p.model, messages: p.messages, max_tokens: 200, stream: false });
      if (r.status !== 200) throw new Error('暂时无法回复，请稍后重试。');
      return r.data;
    }
    throw new Error('不支持此操作。');
  }

  const response = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
  async function device() {
    if (deviceCache) return deviceCache;
    try { deviceCache = await call('deviceInfo'); } catch { deviceCache = { platform: 'web', memory: 0, cores: 0 }; }
    return deviceCache;
  }
  async function localStatus() {
    try {
      const r = await call('localModels');
      localModelsState = {};
      (r.models || []).forEach(m => { localModelsState[m.id] = m; });
    } catch { localModelsState = {}; }
    return localModelsState;
  }
  function hardware(info, m) {
    const memory = Number(info.memory) || 8, cores = Number(info.cores) || 8;
    return memory >= m.minMemory && cores >= m.minCores;
  }
  function sizeText(bytes) { return Math.round(bytes / 1000000) + ' MB'; }
  async function modelPayload() {
    const info = await device();
    const status = await localStatus();
    const localCapable = info.platform === 'win32' || info.platform === 'linux';
    const local = LOCAL_MODELS.map(m => {
      const st = status[m.id] || {};
      const ok = hardware(info, m);
      const downloaded = st.downloaded === true;
      const ready = localCapable && ok && downloaded;
      return { id: m.id, name: m.name, local: true, ready, locked: !ready, action: ready ? '' : 'download' };
    });
    let api = [];
    if (user) {
      try { api = (await call('models')).models || []; } catch { api = []; }
    }
    if (!api.length) api = [{ id: '936-0.1', name: '936-0.1' }, { id: '936-0.5', name: '936-0.5' }];
    const apiModels = api.map(m => ({ id: m.id, name: m.name || m.id, api: true, locked: !user, action: user ? '' : 'login' }));
    const selectable = local.filter(m => m.ready).concat(apiModels.filter(m => !m.locked));
    if (!selectable.some(m => m.id === activeModel)) {
      activeModel = selectable.length ? selectable[0].id : '';
    }
    return {
      ok: true, loggedIn: !!user, active: activeModel,
      groups: [
        { id: 'local', label: '', models: local },
        { id: 'api', label: '936 laboratory API models', models: apiModels, loginRequired: !user }
      ]
    };
  }

  window.fetch = async (resource, opts = {}) => {
    const p = String(resource);
    if (!p.startsWith('/api/')) throw new Error('不支持此请求。');
    try {
      if (p === '/api/me') return response({ ok: true, user });
      if (p === '/api/models') return response(await modelPayload());
      if (p === '/api/chats') {
        if (!user) return response({ ok: true, chats: [], currentId: null, retainData: false });
        if ((opts.method || 'GET') === 'PUT') { await call('historySave', JSON.parse(opts.body)); return response({ ok: true }); }
        return response({ ok: true, ...await call('historyLoad') });
      }
      if (p === '/api/chat') {
        const body = JSON.parse(opts.body);
        let j;
        if (String(body.model || '').indexOf('local:') === 0) {
          j = await call('chatLocal', { model: body.model.slice(6), messages: body.messages, max_tokens: 200 });
        } else {
          if (!user) throw new Error('请登录后使用 936 laboratory API models。');
          j = await call('chat', { model: body.model, messages: body.messages, max_tokens: 200 });
        }
        const text = j.choices && j.choices[0] && j.choices[0].message ? j.choices[0].message.content : '';
        if (typeof text !== 'string') throw new Error('未收到有效回复，请重试。');
        return new Response('event: delta\ndata: ' + JSON.stringify({ text }) + '\n\nevent: done\ndata: {}\n\n', { headers: { 'Content-Type': 'text/event-stream' } });
      }
      return response({ error: 'not_found' }, 404);
    } catch (e) { return response({ message: e.message || '操作未完成。' }, 503); }
  };
  window.lab936Client = {
    logout: async () => { try { await call('logout'); location.reload(); } catch (e) { alert(e.message); } },
    expired: () => location.reload()
  };
  window.lab936ActiveChanged = id => { activeModel = id; };

  function showError(e) { $('clientError').textContent = e.message || String(e); }
  function syncAccount() {
    const name = user && user.username ? String(user.username) : '未登录';
    if ($('drawerUser')) $('drawerUser').textContent = name;
    if ($('drawerAvatar')) $('drawerAvatar').textContent = (name.slice(0, 1) || '9').toUpperCase();
    if ($('logoutBtn')) $('logoutBtn').hidden = !user;
  }
  function ready(result) {
    clearTimeout(timer);
    user = result && result.user ? result.user : null;
    $('clientGate').hidden = true;
    $('clientApp').hidden = false;
    if (!started) {
      started = true;
      const script = document.createElement('script');
      script.src = 'assets/chat.js';
      script.onload = syncAccount;
      document.body.appendChild(script);
    } else {
      syncAccount();
      if (window.lab936RefreshModels) window.lab936RefreshModels();
    }
  }
  function busy(value) { $('accountLogin').disabled = value; $('localDownload').disabled = value; }
  function showGate(modal) {
    $('clientGate').hidden = false;
    $('clientGate').classList.toggle('is-modal', !!modal);
    $('gateClose').hidden = !modal;
    $('loginChoices').hidden = false;
    $('authStatus').hidden = true;
    $('clientError').textContent = '';
    clearTimeout(timer);
    busy(false);
  }
  window.lab936Login = () => showGate(true);

  $('accountLogin').onclick = async () => {
    if (!window.lab936Native && !window.Lab936Android) {
      authorizationWindow = window.open('about:blank', '_blank');
      if (authorizationWindow) authorizationWindow.opener = null;
    }
    busy(true); $('clientError').textContent = '';
    try {
      await call('accountStart');
      $('authStatus').hidden = false;
      $('authStatusText').textContent = '请在浏览器中完成登录和邮箱验证。';
      let failures = 0;
      async function poll() {
        try {
          const r = await call('accountPoll');
          if (r.loggedIn) { if (!activeModel || activeModel.indexOf('local:') !== 0) activeModel = '936-0.1'; return ready(r); }
          failures = 0;
          timer = setTimeout(poll, 3000);
        } catch (err) {
          if (++failures < 3) { timer = setTimeout(poll, 5000); return; }
          showError(err); busy(false); $('authStatus').hidden = true;
        }
      }
      timer = setTimeout(poll, 3000);
    } catch (e) {
      if (authorizationWindow && !authorizationWindow.closed) authorizationWindow.close();
      showError(e); busy(false);
    }
  };
  $('cancelAuth').onclick = () => { clearTimeout(timer); $('authStatus').hidden = true; busy(false); };
  $('gateClose').onclick = () => { clearTimeout(timer); $('clientGate').hidden = true; };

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
    const info = await device(), status = await localStatus();
    const localCapable = info.platform === 'win32' || info.platform === 'linux';
    if ($('localLead')) $('localLead').textContent = localCapable
      ? '选择 936 模型下载。下载完成后可直接在本地对话。'
      : '选择 936 模型下载。Android 与网页端下载的权重可在桌面客户端使用。';
    const list = $('localList');
    list.innerHTML = '';
    let downloading = false;
    LOCAL_MODELS.forEach(m => {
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
      name.textContent = m.name;
      const meta = document.createElement('span');
      meta.className = 'local-model__meta';
      meta.textContent = sizeText(m.size) + '，需 ' + m.minMemory + ' GB 内存 / ' + m.minCores + ' 核';
      head.append(name, meta);
      row.appendChild(head);
      const line = document.createElement('p');
      line.className = 'local-model__desc';
      line.textContent = 'Q4_K_M 权重';
      row.appendChild(line);
      if (!ok) {
        const warn = document.createElement('p');
        warn.className = 'local-model__warn';
        warn.textContent = INSUFFICIENT;
        row.appendChild(warn);
      } else if (st.downloading) {
        const track = document.createElement('div');
        track.className = 'local-model__track';
        const bar = document.createElement('i');
        bar.style.width = Math.max(2, Number(st.progress) || 0) + '%';
        track.appendChild(bar);
        const label = document.createElement('span');
        label.className = 'local-model__state';
        label.textContent = '下载中 ' + Math.floor(Number(st.progress) || 0) + '%';
        row.append(track, label);
      } else if (downloaded) {
        const state = document.createElement('span');
        state.className = 'local-model__state';
        state.textContent = '已下载';
        row.appendChild(state);
        if (localCapable) {
          const use = document.createElement('button');
          use.type = 'button'; use.className = 'client-button client-button--small';
          use.textContent = '使用此模型';
          use.onclick = () => { activeModel = m.id; closeLocalPanel(); if (window.lab936RefreshModels) window.lab936RefreshModels(); };
          row.appendChild(use);
        }
      } else {
        const btn = document.createElement('button');
        btn.type = 'button'; btn.className = 'client-button client-button--small';
        btn.textContent = '下载权重';
        btn.onclick = async () => {
          btn.disabled = true;
          try {
            if (!window.lab936Native && !window.Lab936Android) {
              window.open(m.url, '_blank', 'noopener');
              localNotice = '已在浏览器中打开权重下载。';
              $('localNote').textContent = localNotice;
              btn.disabled = false;
              return;
            }
            const r = await call('localDownload', { id: m.id });
            if (r && r.opened) localNotice = '已在浏览器中打开权重下载。';
            refreshLocalPanel(highlight);
          } catch (e) { localNotice = e.message || '下载未开始，请稍后重试。'; $('localNote').textContent = localNotice; btn.disabled = false; }
        };
        row.appendChild(btn);
      }
      list.appendChild(row);
    });
    $('localNote').textContent = localNotice || (localCapable
      ? '下载完成后，可在模型菜单中选择对应的本地模型直接对话。'
      : '本地推理目前由 Windows 与 Linux 客户端提供；Android 与网页端可下载权重，或登录后使用 936 laboratory API models。');
    if (!downloading) clearInterval(localPanelTimer);
  }
  $('localClose').onclick = closeLocalPanel;
  $('localScrim').onclick = closeLocalPanel;
  $('localDownload').onclick = () => { ready({ user: null }); openLocalPanel(); };
  window.lab936ModelAction = m => {
    if (m.action === 'login') return showGate(true);
    if (m.action === 'download') return openLocalPanel(m.id);
  };

  call('status').then(r => {
    if (r.loggedIn) { activeModel = '936-0.1'; ready(r); }
  }).catch(showError);
})();
