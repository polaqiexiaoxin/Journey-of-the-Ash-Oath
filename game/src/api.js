/**
 * 卡牌战斗 · v2.0 R7 可选 Servlet 后端渐进增强（经典脚本，挂 window.BattleApi，同时支持 module.exports）
 *
 * 设计原则：
 * - 默认关闭；只有 http/https 部署、设置中开启 cloudEnabled 且填写昵称后才启用；
 * - file:// 单机版 / 桌面 exe 自动视为不可用，全部数据保存在本机 localStorage；
 * - 所有方法网络失败、超时、返回损坏一律静默返回 null / false，不 throw，不阻塞本地游玩。
 */
(function (root) {
  'use strict';

  const DEFAULT_TIMEOUT = 3500;
  const state = {
    enabled: false,
    baseUrl: '',
    nickname: '',
    fetchImpl: null,
    timeout: DEFAULT_TIMEOUT
  };

  function protocolOk() {
    if (typeof location === 'undefined' || !location) return true;   // Node 测试环境
    return location.protocol === 'http:' || location.protocol === 'https:';
  }
  function getFetch() {
    if (state.fetchImpl) return state.fetchImpl;
    if (typeof fetch === 'function') return fetch.bind(root);
    return null;
  }
  function normalizeNickname(v) {
    return String(v == null ? '' : v).trim().slice(0, 32);
  }
  function isAvailable() {
    return !!(state.enabled && state.nickname && protocolOk() && getFetch());
  }
  function configure(opts) {
    if (!opts || typeof opts !== 'object') return getConfig();
    if (Object.prototype.hasOwnProperty.call(opts, 'enabled')) state.enabled = opts.enabled === true;
    if (Object.prototype.hasOwnProperty.call(opts, 'nickname')) state.nickname = normalizeNickname(opts.nickname);
    if (Object.prototype.hasOwnProperty.call(opts, 'baseUrl')) state.baseUrl = String(opts.baseUrl || '').trim().replace(/\/+$/, '');
    if (Object.prototype.hasOwnProperty.call(opts, 'fetchImpl')) state.fetchImpl = typeof opts.fetchImpl === 'function' ? opts.fetchImpl : null;
    if (Object.prototype.hasOwnProperty.call(opts, 'timeout')) {
      const t = +opts.timeout;
      if (isFinite(t) && t >= 200 && t <= 15000) state.timeout = t;
    }
    return getConfig();
  }
  function getConfig() {
    return { enabled: state.enabled, nickname: state.nickname, baseUrl: state.baseUrl, timeout: state.timeout, available: isAvailable() };
  }

  async function request(path, options) {
    if (!isAvailable()) return null;
    const f = getFetch();
    if (!f) return null;
    const ctrl = (typeof AbortController === 'function') ? new AbortController() : null;
    let timer = null;
    if (ctrl) timer = setTimeout(() => { try { ctrl.abort(); } catch (e) {} }, state.timeout);
    try {
      const init = {
        method: (options && options.method) || 'GET',
        headers: { 'Content-Type': 'application/json' },
        signal: ctrl ? ctrl.signal : undefined
      };
      if (options && options.body !== undefined) init.body = options.body;
      const res = await f(state.baseUrl + path, init);
      if (!res || !res.ok) return null;
      const data = await res.json();
      return (data && typeof data === 'object') ? data : null;
    } catch (e) {
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function submitRun(payload) {
    if (!isAvailable() || !payload || typeof payload !== 'object') return false;
    const p = {
      nickname: normalizeNickname(payload.nickname || state.nickname),
      charId: String(payload.charId || 'knight'),
      result: payload.result === 'win' ? 'win' : 'lose',
      turns: Math.max(0, Math.floor(+payload.turns || 0)),
      dmgDealt: Math.max(0, Math.floor(+payload.dmgDealt || 0)),
      maxHit: Math.max(0, Math.floor(+payload.maxHit || 0)),
      ascension: Math.max(0, Math.floor(+payload.ascension || 0)),
      seed: Math.max(0, Math.floor(+payload.seed || 0)),
      dailyDate: payload.dailyDate ? String(payload.dailyDate).slice(0, 10) : null
    };
    const res = await request('/api/run', { method: 'POST', body: JSON.stringify(p) });
    return !!(res && res.ok);
  }

  async function getLeaderboard(opts) {
    if (!isAvailable()) return null;
    const daily = opts && opts.daily ? String(opts.daily) : '';
    const q = daily ? ('?daily=' + encodeURIComponent(daily)) : '?all=1';
    const res = await request('/api/leaderboard' + q);
    if (!res || !res.ok || !Array.isArray(res.items)) return null;
    return res.items.slice(0, 20).map((it) => ({
      nickname: normalizeNickname(it && it.nickname) || '匿名',
      charId: String((it && it.charId) || 'knight'),
      turns: Math.max(0, Math.floor(+((it && it.turns) || 0))),
      dmgDealt: Math.max(0, Math.floor(+((it && it.dmgDealt) || 0))),
      maxHit: Math.max(0, Math.floor(+((it && it.maxHit) || 0))),
      ascension: Math.max(0, Math.floor(+((it && it.ascension) || 0)))
    }));
  }

  async function fetchDaily(date) {
    if (!isAvailable()) return null;
    const d = String(date || '');
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
    if (!m) return null;
    const yy = +m[1], mm = +m[2], dd = +m[3];
    const dt = new Date(yy, mm - 1, dd);
    if (dt.getFullYear() !== yy || dt.getMonth() !== mm - 1 || dt.getDate() !== dd) return null;
    const res = await request('/api/daily?date=' + encodeURIComponent(d));
    if (!res || !res.ok || typeof res.seed !== 'number' || !isFinite(res.seed)) return null;
    return {
      ok: true,
      date: res.date === d ? res.date : d,
      seed: res.seed >>> 0,
      ascension: Math.max(0, Math.floor(+(res.ascension != null ? res.ascension : 0))),
      charId: String(res.charId || 'knight')
    };
  }

  async function pullSave(nickname) {
    if (!isAvailable()) return null;
    const nick = normalizeNickname(nickname || state.nickname);
    if (!nick) return null;
    const res = await request('/api/save?nickname=' + encodeURIComponent(nick));
    if (!res || !res.ok) return null;
    const save = res.save;
    return (save && typeof save === 'object') ? save : null;
  }

  async function pushSave(nickname, saveObj) {
    if (!isAvailable() || !saveObj || typeof saveObj !== 'object') return false;
    const nick = normalizeNickname(nickname || state.nickname);
    if (!nick) return false;
    const res = await request('/api/save?nickname=' + encodeURIComponent(nick), {
      method: 'POST',
      body: JSON.stringify({ nickname: nick, save: saveObj })
    });
    return !!(res && res.ok);
  }

  const BattleApi = {
    configure,
    getConfig,
    isAvailable,
    protocolOk,
    submitRun,
    getLeaderboard,
    fetchDaily,
    pullSave,
    pushSave
  };

  if (root) root.BattleApi = BattleApi;
  if (typeof module !== 'undefined' && module.exports) module.exports = BattleApi;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));