/**
 * 卡牌战斗 · 存档与设置持久化（v2.3：3 存档槽 + JSON 导入导出 + 设置持久化；v3.1：余烬残忆解锁第 4 槽）
 * 槽 1 沿用旧键 cb.save.v1（旧存档自动作为槽 1 读取，无需迁移）；槽 2/3/4 使用独立键；
 * 当前主用槽记录在 cb.save.active.v1（默认 1）。字段清洗在 rules.js。
 */
'use strict';

/* ---------- v1.2 P4-2 / v1.3：局内存档（localStorage['cb.save.v1']，schemaVersion 2；字段清洗在 rules.js） ---------- */
const SAVE_KEY = 'cb.save.v1';
const SAVE_SLOT_KEYS = { 1: 'cb.save.v1', 2: 'cb.save.slot2.v1', 3: 'cb.save.slot3.v1', 4: 'cb.save.slot4.v1' };
const SAVE_SLOT_COUNT = 3;
const SAVE_SLOT_MAX = 4;
const ACTIVE_SLOT_KEY = 'cb.save.active.v1';
const SAVE_BACKUP_KEY = 'cb.save.backup.v1';
const DAILY_SAVE_PREFIX = 'cb.save.daily.v1.';
const SETTINGS_KEY = 'cb.settings.v1';   // 无存档时（标题界面）的设置落地；有存档时与存档 settings 同步
/** 当前可用槽位数：默认 3；在余烬残忆解锁额外槽后为 4 */
function maxSaveSlots() {
  try {
    if (typeof window !== 'undefined' && window.EmberRules && typeof window.EmberRules.loadState === 'function') {
      if (window.EmberRules.loadState().extraSlot === true) return SAVE_SLOT_MAX;
    } else if (typeof localStorage !== 'undefined') {
      const raw = JSON.parse(localStorage.getItem('cb.ember.v1') || 'null');
      if (raw && raw.extraSlot === true) return SAVE_SLOT_MAX;
    }
  } catch (e) { /* 读取失败按未解锁处理 */ }
  return SAVE_SLOT_COUNT;
}
function clampSlot(n) {
  const v = Math.floor(Number(n) || 0);
  return (v >= 1 && v <= maxSaveSlots()) ? v : 1;
}
function slotKey(n) { return SAVE_SLOT_KEYS[clampSlot(n)]; }
function getActiveSlot() {
  try {
    const v = parseInt(localStorage.getItem(ACTIVE_SLOT_KEY), 10);
    return (v >= 1 && v <= maxSaveSlots()) ? v : 1;
  } catch (e) { return 1; }
}
function setActiveSlot(n) {
  const slot = clampSlot(n);
  try { localStorage.setItem(ACTIVE_SLOT_KEY, String(slot)); } catch (e) { /* 忽略 */ }
  return slot;
}
function readSlotRaw(n) {
  try { return localStorage.getItem(slotKey(n)); } catch (e) { return null; }
}
function collectSettings() {
  const mix = Sound.getMix();
  const v26 = (typeof window !== 'undefined' && window.V26 && typeof window.V26.collect === 'function') ? window.V26.collect() : null;
  const v27 = (typeof window !== 'undefined' && window.V27 && typeof window.V27.collect === 'function') ? window.V27.collect() : null;
  const v30 = (typeof window !== 'undefined' && window.V30 && typeof window.V30.collect === 'function') ? window.V30.collect() : null;
  const out = { preset: presetKey, sfxVol: mix.sfxVol, bgmVol: mix.bgmVol, ambVol: mix.ambVol, muted: mix.muted, anim: animLevel,
    lang: langMode, colorblind: colorblindMode, uiScale: uiScaleVal,
    mergeDmg: (typeof dmgMergeOn !== 'undefined' ? dmgMergeOn !== false : true),
    confirmReward: (typeof confirmRewardOn !== 'undefined' ? confirmRewardOn !== false : true) };
  if (v26) Object.assign(out, v26);
  if (v27) Object.assign(out, v27);
  if (v30) Object.assign(out, v30);
  return out;
}
function dailySaveKey(date) {
  return typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) ? DAILY_SAVE_PREFIX + date : null;
}
function parseStoredSave(raw) {
  try { return raw ? RULES.normalizeSave(JSON.parse(raw)) : null; }
  catch (e) { return null; }
}
function readDailySave(date) {
  const key = dailySaveKey(date);
  if (!key) return null;
  try {
    const save = parseStoredSave(localStorage.getItem(key));
    return save && save.run.daily === date ? save : null;
  } catch (e) { return null; }
}
/** 主线保存到指定槽，每日挑战保存到对应日期。 */
function saveRun(slot) {
  if (!Run || Run.trial) return false;
  const dailyKey = dailySaveKey(Run.daily);
  const target = (slot == null) ? getActiveSlot() : clampSlot(slot);
  const sv = RULES.makeSave(Run, { settings: collectSettings(), records: Records });
  if (!sv) return false;
  try {
    localStorage.setItem(dailyKey || slotKey(target), JSON.stringify(sv));
    if (!dailyKey) setActiveSlot(target);
    return true;
  } catch (e) { return false; }
}
/** 清除主用槽（或指定槽）的局内存档 */
function clearSave(slot) {
  const target = (slot == null) ? getActiveSlot() : clampSlot(slot);
  try { localStorage.removeItem(slotKey(target)); } catch (e) { /* 忽略 */ }
}
function clearRunSave() {
  if (!Run || Run.trial) return;
  const dailyKey = dailySaveKey(Run.daily);
  if (dailyKey) {
    try { localStorage.removeItem(dailyKey); } catch (e) { /* 忽略 */ }
  } else {
    clearSave();
  }
}
/** 读取主用槽（或指定槽）并清洗；无档/损坏返回 null */
function readSlot(slot) {
  return parseStoredSave(readSlotRaw(slot == null ? getActiveSlot() : slot));
}
function readSave(slot) { return readSlot(slot == null ? getActiveSlot() : slot); }
/** 槽位元信息（供界面卡片 / 续局入口使用；不修改存储） */
function inspectSlot(slot) {
  const n = clampSlot(slot);
  const raw = readSlotRaw(n);
  const save = parseStoredSave(raw);
  return { slot: n, key: slotKey(n), exists: raw != null, corrupt: raw != null && !save, valid: !!save, save: save, rawLength: raw ? raw.length : 0 };
}
function summarizeSave(sv) {
  if (!sv || !sv.run) return null;
  const r = sv.run;
  const ch = RULES.getCharacter(r.charId);
  return {
    charId: ch.id, charName: ch.name, charShort: ch.short, portrait: ch.portrait,
    chapter: r.chapter || 1, floor: r.floor || 0, mapPos: r.mapPos || null,
    hp: r.hp, maxHp: r.maxHp, ascension: r.ascension || 0, daily: r.daily || null,
    gold: r.gold || 0, deckSize: Array.isArray(r.deck) ? r.deck.length : 0,
    savedAt: sv.savedAt || 0
  };
}
/** 列出当前可用存档槽状态（默认 3 槽；余烬残忆解锁后 4 槽） */
function listSaveSlots() {
  const active = getActiveSlot();
  const out = [];
  const max = maxSaveSlots();
  for (let i = 1; i <= max; i++) {
    const inf = inspectSlot(i);
    out.push({
      slot: i, key: inf.key, active: i === active, exists: inf.exists, corrupt: inf.corrupt, valid: inf.valid,
      summary: inf.valid ? summarizeSave(inf.save) : null
    });
  }
  return out;
}
/** 最近写入的有效存档槽（标题「继续征程」入口用）；无有效存档返回 0 */
function latestSaveSlot() {
  let best = 0, bestAt = -1;
  for (let i = 1; i <= maxSaveSlots(); i++) {
    const inf = inspectSlot(i);
    if (inf.valid && inf.save) {
      const at = inf.save.savedAt || 0;
      if (at > bestAt || (at === bestAt && i === getActiveSlot())) { bestAt = at; best = i; }
    }
  }
  return best;
}
/** 删除槽位（先写入备份键 cb.save.backup.v1，便于误删恢复） */
function deleteSlot(slot) {
  const n = clampSlot(slot);
  const raw = readSlotRaw(n);
  if (raw == null) return false;
  try { localStorage.setItem(SAVE_BACKUP_KEY, raw); } catch (e) { /* 备份失败不阻塞删除 */ }
  try { localStorage.removeItem(slotKey(n)); } catch (e) { return false; }
  return true;
}
function exportSlotText(slot) {
  const sv = readSlot(slot);
  return sv ? RULES.exportSaveText(sv) : '';
}
/** 导入 JSON 到指定槽（默认主用槽）：先校验，成功后写入；失败保留原槽并保留备份键 */
function importSaveToSlot(text, slot) {
  const v = RULES.validateSaveImport(text);
  if (!v.ok) return v;
  const n = (slot == null) ? getActiveSlot() : clampSlot(slot);
  const key = slotKey(n);
  let prev = null;
  try { prev = localStorage.getItem(key); } catch (e) { prev = null; }
  try {
    if (prev != null) localStorage.setItem(SAVE_BACKUP_KEY, prev);
    localStorage.setItem(key, JSON.stringify(v.save));
  } catch (e) {
    if (prev != null) { try { localStorage.setItem(key, prev); } catch (e2) { /* 忽略 */ } }
    return { ok: false, reason: 'storage' };
  }
  return { ok: true, slot: n, save: v.save };
}
function readStoredSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    return raw ? RULES.normalizeSettings(JSON.parse(raw)) : null;
  } catch (e) { return null; }
}
/** 设置变更落地：写 cb.settings.v1；同步写入各有效存档槽的 settings（再次续局保持一致） */
function persistSettings(syncSlots = !(Run && (Run.daily || Run.trial))) {
  const st = collectSettings();
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(st)); } catch (e) { /* 忽略 */ }
  if (!syncSlots) return st;
  for (let i = 1; i <= maxSaveSlots(); i++) {
    try {
      const raw = localStorage.getItem(slotKey(i));
      if (!raw) continue;
      const sv = RULES.normalizeSave(JSON.parse(raw));
      if (sv) { sv.settings = st; localStorage.setItem(slotKey(i), JSON.stringify(sv)); }
    } catch (e) { /* 忽略单个槽 */ }
  }
  return st;
}
function renderSavePrompt(save, slot) {
  if (!save || !save.run) return;
  const r = save.run;
  const map = RULES.genMap(r.seed, r.chapter || 1, { ascension: r.ascension });
  const node = r.mapPos ? RULES.getMapNode(map, r.mapPos) : null;
  const nodeDone = !!(node && (r.mapPath || []).indexOf(node.id) >= 0);
  const ch = RULES.runChapter({ chapter: r.chapter });
  const actTag = `第 ${ch} / ${RULES.ACT_MAX} 幕 · `;
  let where = `<span>${actTag}第 <b>${r.floor + 1} / ${RULES.MAP_ROWS}</b> 层 · 起点</span>`;
  if (node) {
    const enc = RULES.mapNodeEncounter(node);
    const enemy = enc ? RULES.scaleEnemy(enc.enemyId, { floor: enc.floor, ascension: r.ascension, hpMult: enc.hpMult, atkBonus: enc.atkBonus }) : null;
    where = `<span>${actTag}第 <b>${node.row + 1} / ${RULES.MAP_ROWS}</b> 层 · ${node.name}${enemy ? ' · ' + enemy.name : ''}${nodeDone ? '（已通过）' : ''}</span>`;
  }
  $('saveSub').textContent = '检测到尚未完成的征程，是否继续？';
  $('saveInfo').innerHTML =
    `<span>存档槽 <b>${clampSlot(slot == null ? getActiveSlot() : slot)}</b> / ${maxSaveSlots()}</span>` +
    where +
    `<span>生命 <b>${r.hp}/${r.maxHp}</b></span>` +
    `<span>金币 <b>${r.gold}</b></span>` +
    `<span>牌组 <b>${r.deck.length}</b> 张</span>` +
    `<span>遗物 <b>${r.relics.length}</b> 件</span>` +
    `<span>药水 <b>${(r.potions || []).length}</b> 瓶</span>` +
    (r.ascension ? `<span>进阶 <b>${r.ascension}</b></span>` : '');
  const prompt = $('savePrompt');
  prompt.dataset.slot = String(clampSlot(slot == null ? getActiveSlot() : slot));
  prompt.classList.add('show');
}
function hideSavePrompt() {
  const el = $('savePrompt');
  if (el) el.classList.remove('show');
}
function openSavePrompt(slot) {
  const n = (slot == null) ? latestSaveSlot() || getActiveSlot() : clampSlot(slot);
  const save = readSlot(n);
  if (!save) return false;
  renderSavePrompt(save, n);
  return true;
}
function applySavedSettings(st) {
  if (!st) return;
  const s = RULES.normalizeSettings(st);
  // v3.2.1 Q4：A/B 数值组已从正式 HUD 剥离，旧存档 settings.preset='B' 不再生效（统一 A 组；仅调试钩子 __battle.setPreset 可临时切换）
  if (presetKey !== 'A') applyPreset('A', true);
  Sound.setSfxVol(s.sfxVol);
  Sound.setBgmVol(s.bgmVol);
  Sound.setAmbVol(s.ambVol);
  if (!!s.muted !== !!Sound.muted) { if (typeof setMutedState === 'function') setMutedState(s.muted); else Sound.setMuted(s.muted); }
  if (typeof setDmgMerge === 'function') setDmgMerge(s.mergeDmg);
  if (typeof applyConfirmReward === 'function') applyConfirmReward(s.confirmReward);
  setAnimLevel(s.anim);
  applyLang(s.lang);
  applyColorblind(s.colorblind);
  applyUiScale(s.uiScale);
  if (typeof window !== 'undefined' && window.V26 && typeof window.V26.applySettings === 'function') window.V26.applySettings(s);
  if (typeof window !== 'undefined' && window.V27 && typeof window.V27.applySettings === 'function') window.V27.applySettings(s);
  if (typeof window !== 'undefined' && window.V30 && typeof window.V30.applySettings === 'function') window.V30.applySettings(s);
  syncSettingsUI();
}
/** 恢复存档：若当前节点尚未完成（战斗中 / 商店 / 篝火 / 奇遇中途）则重进该节点；已完成则回到地图选下一站 */
function resumeRunAtSavedState() {
  if (!Run) { openMap(); return; }
  const map = RULES.getRunMap(Run);
  const node = Run.mapPos ? RULES.getMapNode(map, Run.mapPos) : null;
  const done = !!(node && (Run.mapPath || []).indexOf(node.id) >= 0);
  if (node && !done) { enterMapNode(node, true); return; }
  openMap();
}
/** 继续征程：slot 为指定槽（数字）；省略时取最近使用的有效槽 */
function continueSavedRun(slot) {
  const explicit = (typeof slot === 'number' && slot >= 1 && slot <= maxSaveSlots()) ? slot : null;
  const n = explicit || latestSaveSlot() || getActiveSlot();
  const raw = readSlotRaw(n);
  const save = parseStoredSave(raw);
  hideSavePrompt();
  hideTitleScreen();
  if (!save) { showTitleScreen(); return false; }
  if (save.run.daily) {
    const daily = readDailySave(save.run.daily);
    if (daily) return continueDailyRun(daily);
    // 旧每日档只在独立存档写入成功后腾出原槽。
    try {
      localStorage.setItem(dailySaveKey(save.run.daily), raw);
      if (readSlotRaw(n) === raw) clearSave(n);
    } catch (e) { /* 保留原槽，仍可继续旧档 */ }
    return continueDailyRun(save);
  }
  setActiveSlot(n);
  Run = save.run;
  applySavedSettings(save.settings);
  resumeRunAtSavedState();
  return true;
}
function continueDailyRun(save) {
  hideSavePrompt();
  hideTitleScreen();
  Run = save.run;
  applySavedSettings(readStoredSettings() || save.settings);
  resumeRunAtSavedState();
  return true;
}
/** v1.3：放弃存档后回到标题界面，重新选择难度开局（不再直接开局）；v2.3：仅清除指定/主用槽 */
function discardSaveAndStart(slot) {
  const n = (typeof slot === 'number') ? slot : getActiveSlot();
  clearSave(n);
  hideSavePrompt();
  Run = null;
  showTitleScreen();
  return true;
}
/** 启动入口：有可清洗的存档 → 取最近使用的有效槽弹续局提示；否则应用设置并显示标题界面 */
function bootWithSave() {
  if (readDailySave(currentDailyChallenge().date)) {
    applySavedSettings(readStoredSettings());
    showTitleScreen();
    return true;
  }
  const n = latestSaveSlot();
  if (n) {
    const save = readSlot(n);
    if (save) {
      applySavedSettings(save.settings);
      renderSavePrompt(save, n);
      return true;
    }
  }
  const st = readStoredSettings();
  if (st) applySavedSettings(st); else setAnimLevel(typeof defaultAnimLevel === 'function' ? defaultAnimLevel() : 'full');
  showTitleScreen();
  return false;
}

window.CardSave = {
  SAVE_KEY, SAVE_SLOT_KEYS, SAVE_SLOT_COUNT, SAVE_SLOT_MAX, ACTIVE_SLOT_KEY, SAVE_BACKUP_KEY, SETTINGS_KEY,
  maxSaveSlots, slotKey, getActiveSlot, setActiveSlot, collectSettings, saveRun, clearSave, readSave, readSlot, readSlotRaw, readDailySave,
  inspectSlot, summarizeSave, listSaveSlots, latestSaveSlot, deleteSlot, exportSlotText, importSaveToSlot,
  readStoredSettings, persistSettings, renderSavePrompt, hideSavePrompt, openSavePrompt, applySavedSettings,
  continueSavedRun, discardSaveAndStart, bootWithSave
};
