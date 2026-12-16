/* ==========================================================================
   숨결 — transfer.js
   기록을 한 덩어리로 모으고(내보내기), 확인하고, 합치는(가져오기) 공용 코드.
   웹·앱·옮기기 페이지(move.html)가 같은 파일을 쓴다. 서버로 보내는 코드는 없다.

   파일 모양(format 2):
     { app:'sumgyeol', format:2, exportedAt, store:{호흡 기록·설정}, train:{훈련 최고 기록}, tip:숫자 }
   v2.14.2까지의 내보내기 파일(store만 그대로 들어 있음)도 읽는다.
   ========================================================================== */
(() => {
  'use strict';
  const KEYS = { store: 'sumgyeol.v1', train: 'sumgyeol.train.v1', tip: 'sumgyeol.tip.n', legacy: 'breathingExerciseHistory' };
  const DAY = /^\d{4}-\d{2}-\d{2}$/;
  const MAX_CHARS = 5e6; // 이보다 큰 것은 숨결 기록이 아니라고 본다

  const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
  const num = (v, max = 1e9) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.min(v, max) : 0);
  const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };

  /* ---------- 들어온 값 거르기: 아는 항목만, 맞는 종류만 받는다 ---------- */
  function cleanSession(s) {
    if (!isObj(s) || !Number.isFinite(new Date(s.at).getTime()) || s.at == null) return null;
    const o = { at: typeof s.at === 'number' ? s.at : String(s.at).slice(0, 40), r: String(s.r || 'r1').slice(0, 8), done: num(s.done, 1000), planned: num(s.planned, 1000), secs: num(s.secs, 86400) };
    o.effort = [1, 2, 3].includes(s.effort) ? s.effort : null;
    return o;
  }
  function cleanDay(v) {
    if (!isObj(v)) return null;
    const sessions = (Array.isArray(v.sessions) ? v.sessions : []).slice(0, 500).map(cleanSession).filter(Boolean);
    return { count: num(v.count, 1e5), seconds: num(v.seconds, 1e6), sessions };
  }
  function cleanStore(s) {
    const out = { days: {}, settings: {}, onboarded: !!(s && s.onboarded) };
    if (!isObj(s)) return out;
    for (const [k, v] of Object.entries(isObj(s.days) ? s.days : {})) {
      const d = DAY.test(k) && cleanDay(v);
      if (d && d.count > 0) out.days[k] = d;
    }
    const t = isObj(s.settings) ? s.settings : {};
    for (const k of ['chime', 'haptics', 'checkin', 'wakeLock', 'sound']) if (typeof t[k] === 'boolean') out.settings[k] = t[k];
    if (typeof t.volume === 'number') out.settings.volume = Math.round(num(t.volume, 100));
    if (['m1', 'm2', 'm3', 'off'].includes(t.music)) out.settings.music = t.music;
    if (/^r[1-6]$/.test(t.rhythm)) out.settings.rhythm = t.rhythm;
    if ([1, 3, 5, 10].includes(t.cycles)) out.settings.cycles = t.cycles;
    return out;
  }
  // 훈련 기록: 게임마다 숫자 항목만. 목록(record)은 날짜별 최고 초
  const GAMES = {
    balls: ['bestStars', 'bestHold', 'plays'], steady: ['bestStars', 'bestZone', 'bestPct', 'plays'],
    hiss: ['bestStars', 'bestSecs', 'bestPct', 'plays'], pulse: ['bestStars', 'bestCount', 'plays'], split: ['plays'],
  };
  function cleanTrain(t) {
    const out = {};
    if (!isObj(t)) return out;
    for (const [g, fields] of Object.entries(GAMES)) {
      if (!isObj(t[g])) continue;
      out[g] = {};
      for (const f of fields) if (typeof t[g][f] === 'number') out[g][f] = num(t[g][f], f === 'bestPct' ? 100 : f === 'bestStars' ? 5 : 1e6);
      if (g !== 'split' && out[g].bestStars == null) out[g].bestStars = 0;
      if (out[g].plays == null) out[g].plays = 0;
    }
    if (isObj(t.record)) {
      out.record = {};
      for (const kind of ['a', 's']) {
        if (!Array.isArray(t.record[kind])) continue;
        out.record[kind] = t.record[kind].filter((x) => isObj(x) && DAY.test(x.d) && num(x.s, 600) > 0).map((x) => ({ d: x.d, s: num(x.s, 600) }));
      }
    }
    if (isObj(t.seen)) { out.seen = {}; for (const k of [...Object.keys(GAMES), 'record']) if (t.seen[k] === true) out.seen[k] = true; }
    if (isObj(t.splitOpt) && ['slow', 'normal', 'fast'].includes(t.splitOpt.speed)) out.splitOpt = { speed: t.splitOpt.speed, tap: !!t.splitOpt.tap };
    return out;
  }

  /* ---------- 모으기 ---------- */
  function collect() {
    let store = read(KEYS.store);
    if (!isObj(store)) { // 아주 오래된 기록만 있는 폰(앱을 업데이트 뒤 한 번도 안 연 경우)
      store = { version: 1, days: {}, settings: {} };
      const old = read(KEYS.legacy);
      if (isObj(old)) for (const [k, v] of Object.entries(old)) if (DAY.test(k) && v && v.count > 0) store.days[k] = { count: v.count, seconds: v.count * 43, sessions: [] };
    }
    return { app: 'sumgyeol', format: 2, exportedAt: new Date().toISOString(), store, train: read(KEYS.train) || {}, tip: Number(read(KEYS.tip)) || 0 };
  }

  /* ---------- 읽기: 숨결 기록이 아니면 오류 ---------- */
  function parse(text) {
    if (typeof text !== 'string' || text.length > MAX_CHARS) throw new Error('숨결 기록 파일이 아니에요');
    let j;
    try { j = JSON.parse(text.replace(/^﻿/, '')); } catch (e) { throw new Error('파일을 읽지 못했어요'); }
    if (isObj(j) && j.app === 'sumgyeol') {
      if (j.format !== 2) throw new Error('더 새로운 숨결에서 만든 파일이에요. 앱을 업데이트해 주세요');
      return { store: cleanStore(j.store), train: cleanTrain(j.train), tip: num(j.tip, 1e6) };
    }
    if (isObj(j) && isObj(j.days) && isObj(j.settings)) return { store: cleanStore(j), train: {}, tip: 0, old: true };
    throw new Error('숨결 기록 파일이 아니에요');
  }

  /* ---------- 요약: 가져오기 전에 무엇이 들어 있는지 보여 준다 ---------- */
  function summary(p) {
    const t = p.train || {};
    const days = Object.keys(p.store.days).length;
    const games = Object.keys(GAMES).filter((g) => t[g] && t[g].plays > 0).length + (t.record && ['a', 's'].some((k) => (t.record[k] || []).length) ? 1 : 0);
    return { days, games, empty: !days && !games };
  }

  /* ---------- 합치기: 두 번 가져와도 늘어나지 않고, 지금 기록을 줄이지 않는다 ---------- */
  function mergeDay(a, b) {
    if (!a) return b;
    if (!b) return a;
    const sum = (list, f) => list.reduce((n, s) => n + (s[f] || 0), 0);
    const A = a.sessions || [], B = b.sessions || [];
    const id = (s) => new Date(s.at).getTime();
    const seen = new Set(A.map(id));
    const sessions = A.concat(B.filter((s) => !seen.has(id(s)))).sort((x, y) => id(x) - id(y));
    // 회차 목록이 없는 옛 기록 몫(합계 - 목록)은 큰 쪽 하나만 남긴다
    const rest = (f, g) => Math.max((a[f] || 0) - sum(A, g), (b[f] || 0) - sum(B, g), 0);
    return { count: rest('count', 'done') + sum(sessions, 'done'), seconds: rest('seconds', 'secs') + sum(sessions, 'secs'), sessions };
  }
  function mergeTrain(a, b) {
    const out = JSON.parse(JSON.stringify(a || {}));
    for (const [g, fields] of Object.entries(GAMES)) {
      if (!b[g]) continue;
      out[g] = out[g] || {};
      for (const f of fields) if (b[g][f] != null || out[g][f] != null) out[g][f] = Math.max(out[g][f] || 0, b[g][f] || 0);
    }
    if (b.record) {
      out.record = out.record || {};
      for (const kind of ['a', 's']) {
        const best = new Map();
        for (const x of [...(out.record[kind] || []), ...(b.record[kind] || [])]) best.set(x.d, Math.max(best.get(x.d) || 0, x.s));
        if (!best.size) continue;
        const list = [...best].map(([d, s]) => ({ d, s })).sort((x, y) => (x.d < y.d ? -1 : 1));
        // 앱은 최근 90일만 남긴다. 내 최고 기록이 그보다 오래됐으면 그 하루는 함께 남긴다
        const top = list.reduce((m, x) => (x.s > m.s ? x : m));
        const last = list.slice(-90);
        out.record[kind] = last.includes(top) ? last : [top, ...last.slice(1)];
      }
    }
    if (b.seen) out.seen = { ...(out.seen || {}), ...b.seen };
    if (b.splitOpt && !out.splitOpt) out.splitOpt = b.splitOpt;
    return out;
  }
  function apply(p) {
    const now = read(KEYS.store), cur = isObj(now) ? now : { version: 1, days: {}, settings: {} };
    const fresh = !Object.keys(cur.days || {}).length; // 아직 기록이 없는 앱이면 설정도 따라온다
    const days = { ...(cur.days || {}) };
    for (const [k, v] of Object.entries(p.store.days)) days[k] = mergeDay(days[k], v);
    const store = { ...cur, days, onboarded: !!(cur.onboarded || p.store.onboarded), settings: fresh ? { ...(cur.settings || {}), ...p.store.settings } : cur.settings };
    // 저장이 중간에 실패하면 원래대로 되돌린다
    const before = [KEYS.store, KEYS.train, KEYS.tip].map((k) => [k, localStorage.getItem(k)]);
    try {
      localStorage.setItem(KEYS.store, JSON.stringify(store));
      localStorage.setItem(KEYS.train, JSON.stringify(mergeTrain(read(KEYS.train), p.train)));
      localStorage.setItem(KEYS.tip, String(Math.max(Number(read(KEYS.tip)) || 0, p.tip || 0)));
    } catch (e) {
      for (const [k, v] of before) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (_) { /* noop */ } }
      throw new Error('저장 공간이 부족해 가져오지 못했어요');
    }
  }

  /* ---------- 주소로 넘길 때 쓰는 글자 변환(base64url) ---------- */
  function encode(text) {
    const b = new TextEncoder().encode(text); let s = '';
    for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function decode(code) {
    const s = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
    return new TextDecoder().decode(Uint8Array.from(s, (c) => c.charCodeAt(0)));
  }

  window.SumgyeolTransfer = { KEYS, collect, parse, summary, apply, mergeDay, mergeTrain, encode, decode };
})();
