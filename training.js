/* ==========================================================================
   숨결 — training.js
   마이크로 숨소리의 '세기'를 가늠해 하는 호흡 훈련 2종 + 박자 따라 하기 1종
     · 공 띄우기       (입술을 좁혀 '슈웁—' 세게 당겨 마시기: 세기에 따라 공 1·2·3개)
     · 일정하게 마시기 (입술을 좁혀 '스—' 소리 나게 마시기: 초록 칸에 공을 두는 동안 폐가 차오름)
     · 3번 나눠 마시고 내쉬기 (마이크 없음. 3·2·1 뒤 코로 3번 나눠 0→100%, 멈춤, 입으로 3번 나눠 100→0%.
                               칸 3개가 시간에 맞춰 차오름. 속도 3가지, 다음 회를 탭으로 시작하기 선택)
     · 스— 길게 내쉬기 (스— 소리를 같은 세기로 8→16초. 소리 크기를 선 그래프로 그리고,
                        처음 1.5초 평균을 기준선으로 한 띠 안에 머문 시간(일정도 %)을 잼. 크게/조용히 맞추기 없음)
     · 끊어 내쉬기     (한 숨에 스·스·스 4→12번. 소리가 올라오는 횟수를 셈)
     · 내 기록 재기    (아— 또는 스—를 가장 길게 낸 시간을 날짜별로 저장. 평가·기준치 없음)
   흐름: 방법 안내(그림 3줄) → 마이크 맞추기 → 연습 1회 → 본 훈련 5회
   - 소리는 기기 안에서만 분석. 녹음/저장/전송 없음.
   - 실제 호흡량(mL)이 아니라, 숨소리 크기로 본 '상대적 세기'.
   - 마이크 없이도 체험 가능(화면을 길게 눌러 불기).
   ========================================================================== */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /* ---------- 기록(최고 점수) ---------- */
  const KEY = 'sumgyeol.train.v1';
  let rec = {};
  try { rec = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { rec = {}; }
  const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(rec)); } catch (e) { /* noop */ } };

  const REPS = 5;
  const GAMES = {
    balls: { title: '공 띄우기', thresholds: [0.25, 0.5, 0.8], labels: ['약', '중', '강'], holdGoal: 2 },
    // v2.13: 스— 길게 내쉬기와 같은 방식(선 그래프 + 기준선 띠). 들숨 소리는 날숨보다 작고 더 흔들려서
    //   lo(시작 감지: 주변 소리 + lo + 3.6dB)는 낮게, band(띠 폭)는 넓게, fade(끝났다고 보는 낙폭)는 작게 잡았다.
    //   별은 띠 안에 머문 시간이 fillGoal초 이상일 때. tMax = 그래프 가로 길이(초)
    steady: { title: '일정하게 마시기', fillGoal: 3, baseFrom: 0.3, baseT: 1.5, band: 5, span: 14, lo: 2.5, fade: 9, tMax: 7 },
    // 마이크 없이 박자에 맞춰 따라 하는 훈련. step=한 번에 걸리는 시간(움직임 move + 잠깐 쉼), 단위 초
    // 한 회 = (준비/숨 고르기) → 3·2·1 → 마시기 3번 → 멈춤 → 내쉬기 3번. 한 모금 시간은 SPEEDS에서 고른다 (v2.12)
    split: { title: '3번 나눠 마시고 내쉬기', hold: 3, rest: 2.5, count: 3 },
    // 내쉬기 훈련 (v2.10). goals = 회차별 목표(스—는 초, 끊어 내쉬기는 번)
    // v2.12: 크게/조용히 맞추기 없이, 처음 baseT초의 평균 세기를 기준선으로 잡고 ±band(dB) 띠 안에 머문 시간을 잰다
    hiss: { title: '스— 길게 내쉬기', goals: [8, 10, 12, 14, 16], baseFrom: 0.3, baseT: 1.5, band: 4, span: 12, lo: 4, fade: 12 },
    pulse: { title: '끊어 내쉬기', goals: [4, 6, 8, 10, 12], on: 0.3, off: 0.16 },
    record: { title: '내 기록 재기', reps: 3 },
  };
  // 나눠 마시기 속도: move = 한 모금이 차오르는 시간, gap = 모금 사이 잠깐 멈춤 (초). 예전 값은 0.6 / 0.7
  const SPEEDS = {
    slow: { label: '느리게', move: 1.6, gap: 1.0 },
    normal: { label: '보통', move: 1.2, gap: 0.8 },
    fast: { label: '빠르게', move: 0.8, gap: 0.5 },
  };
  const splitOpt = () => {
    const o = rec.splitOpt || {};
    return { speed: SPEEDS[o.speed] ? o.speed : 'normal', tap: !!o.tap };
  };
  const isPaced = () => G.game === 'split';
  const isGraph = () => G.game === 'hiss' || G.game === 'steady'; // 선 그래프로 하는 훈련
  const isExhale = () => G.game === 'hiss' || G.game === 'pulse' || G.game === 'record';
  const repsN = () => (G.game && GAMES[G.game].reps) || REPS;
  const goalNow = () => {
    const g = GAMES[G.game];
    if (!g.goals) return 0;
    return G.state === 'practice' ? g.goals[0] : g.goals[Math.min(G.reps.length, g.goals.length - 1)];
  };
  const KINDS = { a: '아—', s: '스—' };
  const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

  /* ---------- 방법 안내 (그림 + 한 줄) ---------- */
  const PHONE = '<div class="g-art g-phone"><i class="face"></i><i class="gap"></i><i class="phone"></i></div>';
  const GUIDES = {
    balls: [
      { art: PHONE, text: '폰을 입 앞 <b>한 뼘</b>에' },
      { art: '<div class="g-art g-tubes"><i></i><i></i><i></i></div>', text: '<em>슈웁—</em>입술을 좁혀 <b>세게 당겨</b> 마시기' },
      { art: '<div class="g-art g-star"><i></i><i></i><i></i><b>2초</b></div>', text: '공 3개를 <b>2초</b> 버티면 ⭐' },
    ],
    steady: [
      { art: PHONE, text: '폰을 입 앞 <b>한 뼘</b>에' },
      { art: '<div class="g-art g-line"><u></u><i></i></div>', text: '<em>스—</em>입술을 좁혀 소리 나게, 처음 <b>세기 그대로</b> 마시기' },
      { art: '<div class="g-art g-hold"><b>3초</b></div>', text: '선이 <b>초록 띠</b> 안에 <b>3초</b> 머물면 ⭐' },
    ],
    split: [
      { art: '<div class="g-art g-hold"><b>3·2·1</b></div>', text: '<b>3·2·1</b>을 세고 시작해요. 칸이 차오르는 동안 마시기' },
      { art: '<div class="g-art g-thirds"><i>1</i><i>2</i><i>3</i></div>', text: '<em>코로</em><b>3번 나눠</b> 가득 마시기' },
      { art: '<div class="g-art g-hold"><b>3초</b></div>', text: '가득 찬 채로 <b>멈춤</b>' },
      { art: '<div class="g-art g-thirds down"><i>1</i><i>2</i><i>3</i></div>', text: '<em>입으로</em><b>3번 나눠</b> 끝까지 내쉬기' },
    ],
    hiss: [
      { art: PHONE, text: '폰을 입 앞 <b>한 뼘</b>에' },
      { art: '<div class="g-art g-line"><u></u><i></i></div>', text: '<em>스—</em>처음 낸 <b>세기 그대로</b>. 선이 <b>초록 띠</b> 안에 머물게' },
      { art: '<div class="g-art g-hold"><b>8초</b></div>', text: '<b>8초</b>부터 16초까지. 버티면 ⭐' },
    ],
    pulse: [
      { art: PHONE, text: '폰을 입 앞 <b>한 뼘</b>에' },
      { art: '<div class="g-art g-pips"><i></i><i></i><i></i><i></i></div>', text: '<em>스 · 스 · 스</em>한 숨으로 <b>짧게 끊어</b> 내쉬기' },
      { art: '<div class="g-art g-hold"><b>4번</b></div>', text: '<b>4번</b>부터 12번까지. 채우면 ⭐' },
    ],
    record: [
      { art: PHONE, text: '폰을 입 앞 <b>한 뼘</b>에' },
      { art: '<div class="g-art g-hold"><b>아—</b></div>', text: '가득 마시고 <b>최대한 길게</b> 소리 내기' },
      { art: '<div class="g-art g-hold"><b>3번</b></div>', text: '3번 재서 <b>가장 긴 것</b>만 남겨요. 어지러우면 멈추기' },
    ],
  };

  /* ---------- 캐릭터 · 별 그림 (v2.14) ----------
     호흡 화면의 '웃는 물' 얼굴을 떼어 낸 캐릭터. 몸 색은 CSS 변수 --body 로 바꾼다.
     화면에는 심볼(<use>)로 쓰고, 선 그래프(canvas)에는 같은 그림을 이미지로 만들어 그린다. */
  const BODY = (c) => `<path d="M60 6c8 0 10 6 20 10 19 8 32 26 32 48 0 29-23 50-52 50S8 93 8 64c0-22 13-40 32-48 10-4 12-10 20-10Z" fill="${c}"/><path d="M60 114c29 0 52-21 52-50 0-6-1-12-3-17 0 30-20 55-52 55-17 0-32-7-41-19 9 19 25 31 44 31Z" fill="rgba(27,31,42,.10)"/><ellipse cx="38" cy="34" rx="13" ry="7" fill="#fff" opacity=".55" transform="rotate(-28 38 34)"/>`;
  const FACE_OK = '<ellipse cx="30" cy="76" rx="8" ry="5" fill="#F59A95" opacity=".7"/><ellipse cx="90" cy="76" rx="8" ry="5" fill="#F59A95" opacity=".7"/><ellipse cx="44" cy="60" rx="5.8" ry="10" fill="#1B1F2A"/><circle cx="46" cy="56" r="2" fill="#fff"/><ellipse cx="76" cy="60" rx="5.8" ry="10" fill="#1B1F2A"/><circle cx="78" cy="56" r="2" fill="#fff"/><path d="M47 80q13 12 26 0" fill="none" stroke="#1B1F2A" stroke-width="4.5" stroke-linecap="round"/>';
  const FACE_WOW = '<ellipse cx="28" cy="74" rx="9" ry="5.500" fill="#F59A95" opacity=".85"/><ellipse cx="92" cy="74" rx="9" ry="5.500" fill="#F59A95" opacity=".85"/><path d="M36 60q8-11 16 0M68 60q8-11 16 0" fill="none" stroke="#1B1F2A" stroke-width="4.5" stroke-linecap="round"/><path d="M44 74h32c0 13-7 20-16 20s-16-7-16-20Z" fill="#1B1F2A"/><path d="M50 88c3-5 17-5 20 0-3 4-17 4-20 0Z" fill="#F59A95"/>';
  document.body.insertAdjacentHTML('beforeend', `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
    <symbol id="sg-mong" viewBox="0 0 120 120">${BODY('var(--body,#8DB8F5)')}${FACE_OK}</symbol>
    <symbol id="sg-wow" viewBox="0 0 120 120">${BODY('var(--body,#8DB8F5)')}${FACE_WOW}</symbol>
    <symbol id="sg-star" viewBox="0 0 24 24"><path d="M12 1.8l3 6.3 6.9 1-5 4.8 1.2 6.9L12 17.500 5.900 20.800l1.200-6.900-5-4.800 6.900-1z" stroke-linejoin="round" stroke-width="1.6"/></symbol>
  </defs></svg>`);
  // 캐릭터 한 마리. 감싸는 요소에 .wow 를 붙이면 신난 얼굴로 바뀐다
  const MONG = '<svg class="sg-mong" viewBox="0 0 120 120" aria-hidden="true"><use class="f-ok" href="#sg-mong"/><use class="f-wow" href="#sg-wow"/></svg>';
  const STAR = (on) => `<svg viewBox="0 0 24 24"${on ? ' class="on"' : ''}><use href="#sg-star"/></svg>`;
  const mongImg = new Image();
  mongImg.src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120">${BODY('#F8B596')}${FACE_OK}</svg>`);

  /* ---------- 박자 신호음 (나눠 마시기용) + 효과음 ---------- */
  const Tick = (() => {
    let ctx = null;
    return {
      init() {
        try {
          if (!ctx) { const AC = window.AudioContext || window.webkitAudioContext; ctx = new AC(); }
          if (ctx.state === 'suspended') ctx.resume();
        } catch (e) { ctx = null; }
      },
      play(freq, len = 0.16) {
        const st = window.__sumgyeol && window.__sumgyeol.store.settings;
        if (!ctx || (st && st.sound === false)) return;
        const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
        o.type = 'sine'; o.frequency.value = freq;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.22, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + len);
        o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + len + 0.02);
      },
    };
  })();
  // 효과음은 마이크로 재는 동안에는 내지 않는다(측정에 섞인다). 한 회가 끝난 직후와 결과 화면에서만.
  const notes = (list, gap = 0.1) => { Tick.init(); list.forEach((f, i) => setTimeout(() => Tick.play(f, 0.2), i * gap * 1000)); };
  const Sfx = {
    star() { notes([988, 1319], 0.09); },                               // 한 회 성공(⭐)
    done(good) { notes(good ? [523, 659, 784, 1047] : [523, 659], 0.11); }, // 5회를 다 마쳤을 때
  };
  let wake = null;
  const keepAwake = (on) => {
    try {
      if (on && navigator.wakeLock) navigator.wakeLock.request('screen').then((w) => { wake = w; }).catch(() => {});
      else if (!on && wake) { wake.release().catch(() => {}); wake = null; }
    } catch (e) { /* noop */ }
  };

  /* ---------- 마이크 입력 ---------- */
  const Mic = (() => {
    let ctx = null, stream = null, analyser = null, buf = null;
    let gen = 0; // 요청 번호. 새로 요청하거나 끄면 올라가서, 늦게 도착한 옛 요청을 가려낸다
    const stale = () => Object.assign(new Error('stale'), { stale: true });
    return {
      async start() {
        const my = ++gen;
        // 허락 창에 대답이 없으면 이 줄에서 끝없이 기다릴 수 있다(기다리는 동안의 안내는 begin이 맡는다)
        const s = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
        });
        let c = null;
        try {
          if (my !== gen) throw stale(); // 기다리는 사이 다시 시도했거나 화면을 나갔다: 이 마이크는 쓰지 않는다
          const AC = window.AudioContext || window.webkitAudioContext;
          c = new AC();
          if (c.state === 'suspended') await c.resume();
          if (my !== gen) throw stale();
          const src = c.createMediaStreamSource(s);
          const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 180; // 낮은 웅웅거림 제거
          const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5000;
          const an = c.createAnalyser(); an.fftSize = 1024;
          src.connect(hp); hp.connect(lp); lp.connect(an); // 스피커로는 연결하지 않음(하울링 방지)
          stream = s; ctx = c; buf = new Float32Array(an.fftSize); analyser = an;
        } catch (e) {
          // 마이크는 얻었는데 쓰지 못하게 됐다(소리 장치 실패·늦게 도착): 마이크를 쥔 채로 남지 않게 놓고 오류를 그대로 알린다
          s.getTracks().forEach((t) => t.stop());
          if (c) c.close().catch(() => {});
          throw e;
        }
      },
      read() {
        analyser.getFloatTimeDomainData(buf);
        let s = 0;
        for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
        return 20 * Math.log10(Math.sqrt(s / buf.length) + 1e-7);
      },
      stop() {
        gen += 1;
        if (stream) stream.getTracks().forEach((t) => t.stop());
        if (ctx) ctx.close().catch(() => {});
        ctx = stream = analyser = null;
      },
      active: () => !!analyser,
    };
  })();

  /* ---------- DOM ---------- */
  const el = {
    menu: $('#trainMenu'), game: $('#trainGame'), area: $('#tubeArea'), title: $('#gameTitle'),
    msg: $('#gameMsg'), sub: $('#gameSub'), dots: $('#repDots'), start: $('#gameStart'),
    demo: $('#demoToggle'), meter: $('#meterFill'), pill: $('#micPill'), pillText: $('#micPillText'),
    back: $('#gameBack'), bestBalls: $('#bestBalls'), bestSteady: $('#bestSteady'), bestSplit: $('#bestSplit'),
    guide: $('#gameGuide'), play: $('#gamePlay'), help: $('#gameHelp'),
    bestHiss: $('#bestHiss'), bestPulse: $('#bestPulse'), bestRecord: $('#bestRecord'), recPanel: $('#recPanel'),
    view: $('#view-train'), result: $('#gameResult'), back2: $('#resultBack'), timer: $('#gTimer'), donut: $('#gDonut'),
    say: $('#gameSay'), holdbar: $('#holdBar'), flow: $('#splitFlow'),
  };

  /* ---------- 상태 ---------- */
  const G = {
    game: null, state: 'idle', demo: false, t: 0,
    dbS: -100, floor: -70, peak: -20, samples: [], calibrated: false,
    n: 0, demoN: 0, pressed: false,
    pos: [0, 0, 0], ballPos: 0, fill: 0,
    reps: [], rep: null, lowT: 0, highT: 0, cool: 0,
    practice: false, afterCool: null, pkey: '',
    kind: 'a', lastCount: 0,
    lead: 0, wait: false, L: 0, out: false, next: -1, // 나눠 마시기: 준비 시간, 탭 기다림, 칸 높이(0~5), 내쉬는 중, 다음 칸
    dbG: -100, graph: null,                           // 스— 길게: 그래프용 소리 크기(dB), 그리는 중인 그래프
    micT: 9, micMax: -200,                            // 마이크가 켜진 뒤 지난 시간, 그동안 들어온 가장 큰 값(무음 확인용)
    raf: 0, last: 0,
  };

  /* ---------- 내 기록 (가장 길게 낸 소리, 날짜별) ---------- */
  const recList = (kind) => (rec.record && rec.record[kind]) || [];
  const recBest = (kind) => recList(kind).reduce((m, x) => Math.max(m, x.s), 0);
  function renderRecPanel() {
    const on = G.game === 'record';
    const hist = $('#recHist');
    el.recPanel.hidden = !on; hist.hidden = !on;
    if (G.game === 'split') {
      // 속도와 시작 방식 고르기 (훈련 중에는 숨긴다)
      const o = splitOpt();
      const sp = Object.keys(SPEEDS).map((k) => `<button class="rec-chip${k === o.speed ? ' on' : ''}" data-speed="${k}">${SPEEDS[k].label}</button>`).join('');
      const tp = [['0', '자동으로 이어서'], ['1', '탭해서 시작']].map(([v, lb]) => `<button class="rec-chip${(o.tap ? '1' : '0') === v ? ' on' : ''}" data-tap="${v}">${lb}</button>`).join('');
      el.recPanel.innerHTML = `<p class="opt-label">속도</p><div class="rec-chips">${sp}</div><p class="opt-label">다음 회 시작</p><div class="rec-chips">${tp}</div>`;
      el.recPanel.hidden = G.state === 'paced';
      return;
    }
    if (!on) return;
    const list = recList(G.kind).slice(-7), top = Math.max(1, ...list.map((x) => x.s));
    const chips = Object.keys(KINDS).map((k) => `<button class="rec-chip${k === G.kind ? ' on' : ''}" data-kind="${k}">${KINDS[k]}</button>`).join('');
    const rows = list.length
      ? list.map((x) => `<li><span>${Number(x.d.slice(5, 7))}.${Number(x.d.slice(8))}</span><i><u style="width:${Math.round((x.s / top) * 100)}%"></u></i><b>${x.s.toFixed(1)}초</b></li>`).join('')
      : '<li class="empty">아직 기록이 없어요</li>';
    el.recPanel.innerHTML = `<div class="rec-chips">${chips}</div>`;
    hist.innerHTML = `<p class="rec-head">내 기록 <em>${KINDS[G.kind]} 가장 길게 낸 시간</em></p><ul class="rec-list">${rows}</ul>`;
  }

  function renderBest() {
    const b = rec.balls, s = rec.steady;
    el.bestBalls.textContent = b ? `최고 ⭐ ${b.bestStars}/${REPS} · ${b.bestHold.toFixed(1)}초` : '';
    el.bestSteady.textContent = s ? `최고 ⭐ ${s.bestStars}/${REPS} · 일정도 ${s.bestPct}%` : '';
    el.bestSplit.textContent = rec.split ? `${rec.split.plays}번 완료` : '';
    const h = rec.hiss, p = rec.pulse, ba = recBest('a'), bs = recBest('s');
    el.bestHiss.textContent = h ? `최고 ⭐ ${h.bestStars}/${REPS} · ${h.bestSecs.toFixed(1)}초${h.bestPct != null ? ` · 일정도 ${h.bestPct}%` : ''}` : '';
    el.bestPulse.textContent = p ? `최고 ⭐ ${p.bestStars}/${REPS} · ${p.bestCount}번` : '';
    el.bestRecord.textContent = [ba ? `아— ${ba.toFixed(1)}초` : '', bs ? `스— ${bs.toFixed(1)}초` : ''].filter(Boolean).join(' · ');
  }

  function buildTubes() {
    el.area.innerHTML = '';
    el.area.classList.toggle('steady', false);
    el.area.classList.toggle('graph', isGraph());
    el.area.classList.toggle('split', G.game === 'split');
    el.area.classList.toggle('solo', G.game === 'pulse' || G.game === 'record');
    el.area.classList.toggle('rec', G.game === 'record');
    renderRecPanel();
    if (G.game === 'split') {
      // 고리 3조각(모금) + 조각 사이 '잠깐 멈춤' 짧은 호 2개 + 가운데에서 부푸는 캐릭터.
      // 조각은 오른쪽 위(1) → 아래(2) → 왼쪽 위(3) 순서로 차오르고, 내쉴 때는 3번부터 빠진다
      const arc = (cls, rot, len) => `<circle class="${cls}" r="120" pathLength="360" stroke-dasharray="${len} 360" transform="rotate(${rot})"/>`;
      const s = document.createElement('div'); s.className = 'stage';
      s.innerHTML = `<svg class="ring" viewBox="0 0 300 300"><g transform="translate(150 150)">${
        [0, 1, 2].map((i) => arc('seg-bg', -78 + i * 120, 96)).join('')}${[0, 1].map((i) => arc('gap-bg', 25 + i * 120, 10)).join('')}${
        [0, 1, 2].map((i) => arc('seg', -78 + i * 120, 0)).join('')}${[0, 1].map((i) => arc('gap-f', 25 + i * 120, 0)).join('')
      }</g></svg><div class="s-hero">${MONG}</div><span class="num" style="left:84.7%;top:30%">1</span><span class="num" style="left:50%;top:90%">2</span><span class="num" style="left:15.3%;top:30%">3</span>`;
      el.area.appendChild(s);
    } else if (isGraph()) {
      const c = document.createElement('canvas'); c.className = 'hiss-graph';
      el.area.appendChild(c);
      G.graph = null;
    } else if (G.game === 'balls') {
      GAMES.balls.labels.forEach((lb, i) => {
        const c = document.createElement('div'); c.className = 'chamber';
        c.innerHTML = `${i === 2 ? '<span class="goal"></span>' : ''}<span class="wind"></span><span class="tag">${lb}</span><span class="ball">${MONG}</span>`;
        el.area.appendChild(c);
      });
    } else if (G.game === 'pulse' || G.game === 'record') {
      const c = document.createElement('div'); c.className = 'chamber wide';
      c.innerHTML = `<span class="wind"></span><span class="ball">${MONG}</span>`;
      el.area.appendChild(c);
      if (G.game === 'pulse') { const p = document.createElement('div'); p.className = 'pips'; el.area.appendChild(p); buildPips(); }
    } else {
      const [lo, hi] = GAMES[G.game].zone;
      const c = document.createElement('div'); c.className = 'chamber wide';
      const H = 260 - 78; // 공이 움직이는 높이
      const top = 8 + 54 / 2; // 공 중심 기준
      const zoneBottom = top + lo * H - 27, zoneH = (hi - lo) * H;
      c.innerHTML = `<span class="zone" style="bottom:${zoneBottom}px;height:${zoneH + 54}px"></span><span class="ball"></span>`;
      el.area.appendChild(c);
      const l = document.createElement('div'); l.className = 'lungs';
      l.innerHTML = '<span class="trachea"></span><span class="lobe l"><i></i></span><span class="lobe r"><i></i></span><b class="lung-pct">0%</b>';
      el.area.appendChild(l);
    }
    el.dots.innerHTML = Array.from({ length: repsN() }, () => '<i></i>').join('');
  }
  function buildPips() {
    const p = el.area.querySelector('.pips'); if (!p) return;
    p.innerHTML = Array.from({ length: goalNow() }, () => '<i></i>').join('');
  }

  function setMsg(m, s = '', big = false, help = false, diag = '') {
    el.msg.textContent = m; el.sub.textContent = s; el.msg.classList.toggle('big', big); el.msg.classList.toggle('long', m.length > 11);
    el.sub.classList.toggle('help', help); // help: 여러 줄 안내(마이크가 안 될 때 푸는 순서)
    if (diag) { // diag: 안내 맨 아래 작은 글씨(원인을 가리는 진단 정보)
      const d = document.createElement('small'); d.className = 'diag'; d.textContent = diag; el.sub.appendChild(d);
      micPerm(d);
    }
  }

  /* ---------- 마이크가 안 될 때 안내 ---------- */
  // 앱(크롬이 띄운 화면)에서는 한 번 거부하면 다시 묻지 않는다. 그래서 폰 설정에서 켜는 길을 알려 준다.
  const MIC_WAIT_MS = 6000; // 마이크 요청에 이만큼 대답이 없으면(허락 창이 안 뜨는 폰) 설정 안내를 보여 준다
  let micTry = 0;           // 화면 쪽 요청 번호: 다시 시도·체험·나가기를 하면 올라가서 옛 요청의 뒤처리를 막는다
  const QUICK = "화면 위를 쓸어내려 '마이크 접근' 켜기";
  const micEnv = () => {
    const ua = navigator.userAgent || '';
    const v = /SamsungBrowser\/(\d+)/.exec(ua), c = /Chrome\/(\d+)/.exec(ua);
    let app = false;
    try { app = matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches; } catch (e) { /* noop */ }
    if (window.SUMGYEOL_APP) return { native: true, inApp: false, app: true, browser: `WebView ${c ? c[1] : '?'}`, addr: '' }; // 설치한 앱(Capacitor)
    return {
      inApp: /KAKAOTALK|Instagram|FBAN|FBAV|FB_IAB|NAVER\(inapp|DaumApps|Line\/|; wv\)/i.test(ua) || !navigator.mediaDevices, // 카톡·인스타 등의 안쪽 화면
      app, // 홈 화면 아이콘·설치한 앱으로 연 화면(주소창 없음)
      browser: v ? `Samsung ${v[1]}` : c ? `Chrome ${c[1]}` : '기타 브라우저',
      addr: (location.host + location.pathname).replace(/\/(index\.html)?$/, ''),
    };
  };
  // 권한이 막혔을 때 푸는 순서(갤럭시 기준). 허락 창이 안 뜨고 대답이 없을 때도 같은 순서를 보여 준다
  function micSteps() {
    const env = micEnv();
    if (env.native) return `① 폰 설정 > 애플리케이션 > 숨결 > 권한 > 마이크를 '앱 사용 중에만 허용'으로\n② ${QUICK}\n③ 돌아와서 다시 시도`;
    if (env.inApp) return `${navigator.mediaDevices ? '카톡·인스타 같은 앱 안에서 열린 화면이에요' : '이 브라우저 화면은 마이크를 지원하지 않아요'}\n① 오른쪽 위 ⋮ 메뉴에서 '다른 브라우저로 열기'\n② 또는 Chrome 주소창에 ${env.addr} 입력`;
    return "① 폰 설정 > 애플리케이션 > Chrome(쓰는 브라우저) > 권한 > 마이크를 '앱 사용 중에만 허용'으로 ('항상 확인'이면 바꿔 주세요)\n"
      + `② ${QUICK}\n`
      + '③ 크롬 설정 > 사이트 설정 > 마이크에서 이 주소 허용\n'
      + (env.app ? `④ 그래도 안 되면 Chrome 주소창에 ${env.addr} 을 직접 열어 보세요` : '④ 돌아와서 다시 시도');
  }
  function micHelp(e) {
    const n = (e && e.name) || '';
    if (micEnv().inApp) return ['이 화면에서는 마이크를 쓸 수 없어요', micSteps()];
    if (n === 'NotAllowedError' || n === 'SecurityError') return ['마이크가 막혀 있어요', micSteps()];
    if (n === 'NotReadableError' || n === 'AbortError') return ['지금은 마이크를 쓸 수 없어요', `① 통화·녹음 앱을 닫아 주세요\n② ${QUICK}\n③ 다시 시도`];
    if (n === 'NotFoundError' || n === 'OverconstrainedError') return ['마이크를 찾지 못했어요', '이어폰·블루투스 연결을 확인하고 다시 시도해 주세요'];
    return ['마이크를 켜지 못했어요', '다시 시도하거나 아래 체험을 눌러 보세요'];
  }
  // 진단 한 줄: 무엇이 실패했는지(오류 이름·브라우저가 준 설명) · 어떻게 열었는지 · 어느 브라우저인지. 캡처를 받으면 원인을 가릴 수 있다
  function micDiag(e) {
    const env = micEnv();
    const what = typeof e === 'string' ? e : [(e && e.name) || '알 수 없는 오류', String((e && e.message) || '').slice(0, 48)].filter(Boolean).join(' / ');
    return `진단: ${what} · ${env.native ? '설치 앱' : env.inApp ? '앱 안쪽 화면' : env.app ? '앱 화면' : '브라우저 탭'} · ${env.browser}`;
  }
  // 브라우저에 저장된 마이크 허락 상태(granted·denied·prompt)를 진단 줄 끝에 덧붙인다. 읽기만 하고 판단에는 쓰지 않는다
  function micPerm(node) {
    try {
      navigator.permissions.query({ name: 'microphone' }).then((p) => { node.textContent += ` · 권한 ${p.state}`; }).catch(() => {});
    } catch (e) { /* 권한 조회를 지원하지 않는 브라우저 */ }
  }
  // 마이크가 켜진 뒤 2초 동안 들어온 값이 바닥(-130dB 아래 = 완전 무음)이면 폰이 마이크를 막고 있는 것으로 본다.
  // 조용한 방이라도 진짜 마이크는 이보다 훨씬 큰 잡음을 낸다. 판정 기준(맞추기·별)과는 상관없는 값이다.
  const SILENT_SECS = 2, SILENT_DB = -130;
  function micSilent() {
    Mic.stop(); G.state = 'idle'; G.reps = []; G.rep = null; G.graph = null; setPill('off'); renderDots();
    idleScreen(); el.start.textContent = '다시 시도';
    setMsg('소리가 전혀 들어오지 않아요',
      `① ${QUICK}\n② 통화 중이거나 다른 앱이 마이크를 쓰고 있지 않은지 확인\n③ 다시 시도`, false, true, micDiag('소리 없음(2초)'));
  }
  function setPill(mode) {
    el.pill.classList.toggle('live', mode === 'live'); el.pill.classList.toggle('demo', mode === 'demo');
    el.pillText.textContent = mode === 'live' ? '마이크 켜짐' : mode === 'demo' ? '체험' : '대기';
  }
  function renderDots() {
    const d = el.dots.children;
    for (let i = 0; i < d.length; i++) {
      d[i].className = G.reps[i] ? (G.reps[i].star ? 'star' : 'done') : (i === G.reps.length && (G.state === 'play' || G.state === 'paced') ? 'cur' : '');
    }
  }

  /* ---------- 방법 안내 ---------- */
  function hideResult() {
    el.result.hidden = true; el.result.innerHTML = ''; el.back2.hidden = true; el.game.classList.remove('show-result');
  }
  /* 결과 화면 (모든 훈련 공통). o = { k: 큰 숫자의 이름, v: 큰 숫자, unit, bars: 회차별 막대, stats: 아래 두 칸,
     stars: 별 개수(없으면 null), ribbon: '최고 기록!' 같은 리본 글자 } */
  const CONF = [[8, '#FFC83D', 0], [24, '#fff', -1.1], [40, '#F97F34', -2.2], [60, '#FFC83D', -0.6], [76, '#F8B596', -1.8], [92, '#fff', -2.8]]
    .map(([x, c, d]) => `<i class="conf" style="left:${x}%;background:${c};animation-delay:${d}s"></i>`).join('');
  function showResult(o) {
    const good = !!o.ribbon || o.stars == null || o.stars >= 3;
    const bars = o.bars && o.bars.length
      ? `<div class="bars">${o.bars.map((b) => `<i${b.lo ? ' class="lo"' : ''} style="height:${Math.round(clamp(b.h, 0, 1) * 100)}%" data-v="${b.label}"></i>`).join('')}</div>` : '';
    el.result.innerHTML = `<span class="rays"></span>${good ? CONF : ''}${o.ribbon ? `<span class="ribbon">${o.ribbon}</span>` : ''}`
      + `<div class="cheer${good ? ' wow' : ''}">${MONG}</div>`
      + (o.stars == null ? '' : `<div class="bigstars">${Array.from({ length: REPS }, (_, i) => STAR(i < o.stars)).join('')}</div>`)
      + `<div class="card"><p class="k">${o.k}</p><p class="v">${o.v}<small>${o.unit || ''}</small></p>${bars}`
      + `<div class="rstat">${o.stats.map(([v, lb]) => `<div><b>${v}</b>${lb}</div>`).join('')}</div></div>`;
    el.guide.hidden = true; el.play.hidden = true; el.result.hidden = false; el.back2.hidden = false; el.game.classList.add('show-result');
    el.start.textContent = '한 번 더'; el.start.disabled = false; el.demo.hidden = true;
    Sfx.done(good);
  }

  function showGuide(on) {
    hideResult();
    el.guide.hidden = !on; el.play.hidden = on;
    if (on) {
      el.guide.innerHTML = GUIDES[G.game].map((s, i) =>
        `<div class="g-row"><span class="g-num">${i + 1}</span>${s.art}<p>${s.text}</p></div>`).join('');
      el.start.textContent = isPaced() || G.game === 'record' ? '시작' : '연습 1회 해보기'; el.start.disabled = false; el.demo.hidden = false;
    }
  }
  const IDLE = {
    balls: '슈웁— 세게 당기기', steady: '스— 선을 초록 띠 안에', split: '코로 3번 · 멈춤 · 입으로 3번',
    hiss: '스— 선을 초록 띠 안에', pulse: '스 · 스 · 스 끊어 내쉬기', record: '가장 길게 소리 내기',
  };
  const guideOpen = () => !el.guide.hidden;
  function markSeen() { rec.seen = rec.seen || {}; rec.seen[G.game] = true; persist(); }

  /* ---------- 흐름 ---------- */
  function idleScreen() {
    showGuide(false);
    setMsg(IDLE[G.game], `${repsN()}회`);
    el.start.textContent = '시작'; el.start.disabled = false; el.demo.hidden = false;
    renderRecPanel();
  }

  /* ---------- 3번 나눠 마시고 내쉬기 (박자 따라 하기, 마이크 없음) ----------
     한 회의 시간표: 준비(또는 숨 고르기) → 3·2·1 → 마시기(모금·멈춤·모금·멈춤·모금) → 멈춤 → 내쉬기(같은 박자)
     칸 높이 L(0~5): 0~1 첫 칸, 1~2 첫 멈춤 막대, 2~3 둘째 칸, 3~4 둘째 멈춤 막대, 4~5 셋째 칸 */
  function pacedAt(t) {
    const g = GAMES.split, sp = SPEEDS[splitOpt().speed];
    const seg = [sp.move, sp.gap, sp.move, sp.gap, sp.move], len = 3 * sp.move + 2 * sp.gap;
    const level = (x) => { // 구간 안에서 지난 시간 x → { i: 몇 번째 조각, L: 칸 높이 }
      let i = 0;
      while (i < 4 && x >= seg[i]) { x -= seg[i]; i += 1; }
      return { i, L: i + clamp(x / seg[i], 0, 1), left: seg[i] - x };
    };
    if (t < G.lead) return { ph: 'lead', L: 0 };
    t -= G.lead;
    if (t < g.count) return { ph: 'count', n: g.count - Math.floor(t), L: 0 };
    t -= g.count;
    if (t < len) { const p = level(t); return { ph: 'in', k: p.i >> 1, gap: p.i % 2 === 1, L: p.L }; }
    t -= len;
    if (t < g.hold) return { ph: 'hold', L: 5, left: g.hold - t };
    t -= g.hold;
    if (t < len) { const p = level(t); return { ph: 'out', k: p.i >> 1, gap: p.i % 2 === 1, L: 5 - p.L }; }
    return { ph: 'end', L: 0 };
  }
  const sipsOf = (L) => [0, 2, 4].reduce((a, j) => a + clamp(L - j, 0, 1), 0) / 3; // 칸 높이 → 폐가 찬 정도(0~1)
  function startPaced() {
    showGuide(false);
    G.state = 'paced'; G.t = 0; G.lead = 1; G.wait = false; G.reps = []; G.fill = 0; G.L = 0; G.pkey = '';
    el.start.textContent = '그만하기'; el.start.disabled = false;
    Tick.init(); keepAwake(true); renderDots(); renderRecPanel();
  }
  function stopPaced() { keepAwake(false); G.fill = 0; G.L = 0; G.out = false; G.next = -1; G.wait = false; G.pkey = ''; }
  function tapPaced() { // '탭해서 시작'일 때: 화면을 누르면 다음 회의 3·2·1이 시작된다
    if (G.state !== 'paced' || !G.wait) return;
    G.wait = false; G.t = 0; G.lead = 0.4; G.pkey = ''; Tick.init();
  }
  function updatePaced() {
    if (G.wait) { G.L = 0; G.out = false; G.next = 0; setMsg('숨 고르기', '준비되면 화면을 탭'); return; }
    const p = pacedAt(G.t);
    if (p.ph === 'end') {
      G.reps.push({ star: false }); G.pkey = ''; G.L = 0; G.fill = 0; G.out = false; renderDots();
      if (G.reps.length >= REPS) {
        G.state = 'result'; stopPaced();
        rec.split = { plays: ((rec.split && rec.split.plays) || 0) + 1 }; persist();
        if (navigator.vibrate) navigator.vibrate([40, 60, 40]);
        setMsg(`${REPS}회 완료`, '');
        renderRecPanel();
        const sp = SPEEDS[splitOpt().speed];
        showResult({ k: '끝까지 했어요', v: REPS, unit: '회 완료', stars: null, ribbon: rec.split.plays === 1 ? '첫 완료!' : '',
          stats: [[sp.label, '속도'], [`${rec.split.plays}번`, '지금까지 완료']] });
        return;
      }
      if (splitOpt().tap) { G.wait = true; return; }
      G.t = 0; G.lead = GAMES.split.rest; // 숨 고르기 뒤 다시 3·2·1
      return;
    }
    // 신호: 3·2·1마다 낮은 틱, 모금이 시작되는 순간마다 틱 + 진동
    const key = p.ph + (p.n || '') + (p.k != null ? p.k : '') + (p.gap ? 'g' : '');
    if (key !== G.pkey) {
      G.pkey = key;
      const buzz = (ms) => { if (navigator.vibrate) navigator.vibrate(ms); };
      if (p.ph === 'count') { Tick.play(392, 0.1); buzz(12); }
      else if (p.ph === 'in' && !p.gap) { Tick.play(520 + p.k * 130); buzz(30); }
      else if (p.ph === 'out' && !p.gap) { Tick.play(520 - p.k * 90); buzz(30); }
      else if (p.ph === 'hold') Tick.play(880, 0.3);
    }
    G.L = p.L; G.fill = sipsOf(p.L); G.out = p.ph === 'out';
    // 다음에 시작될 칸(테두리로 미리 알려 준다): 시작 전에는 1번, 모금 사이 멈춤에는 다음 칸, 가득 멈춤에는 3번(내쉬기 첫 칸)
    G.next = p.ph === 'lead' || p.ph === 'count' ? 0
      : p.ph === 'hold' ? 2
      : p.gap ? (p.ph === 'in' ? p.k + 1 : 1 - p.k) : -1;
    const round = `${G.reps.length + 1} / ${REPS}회`;
    if (p.ph === 'lead') setMsg(G.reps.length ? '숨 고르기' : '준비', round);
    else if (p.ph === 'count') setMsg(String(p.n), '곧 코로 마시기', true);
    else if (p.ph === 'hold') setMsg('멈춤', `${Math.ceil(p.left)} · 곧 입으로 내쉬기`);
    else if (p.gap) setMsg('잠깐 멈춤', `다음 ${p.k + 2}번째`);
    else setMsg(p.ph === 'in' ? '코로 마시기' : '입으로 내쉬기', `${p.k + 1} / 3`);
    // 아래 띠: 마시기 → 멈춤 → 내쉬기 중 지금 어디인지
    Array.from(el.flow.children).forEach((c) => {
      const f = c.dataset.f, on = f === p.ph;
      c.classList.toggle('on', on);
      const txt = f === 'hold' ? (on ? `${Math.ceil(p.left)}초` : `${GAMES.split.hold}초`) : on ? `${p.k + 1} / 3` : f === 'in' ? '코로 3번' : '입으로 3번';
      const s = c.lastChild; if (s.textContent !== txt) s.textContent = txt;
    });
  }

  function openGame(game) {
    G.game = game; G.demo = false; G.state = 'idle'; G.reps = []; G.rep = null; G.calibrated = false; G.practice = false; G.fill = 0;
    el.menu.hidden = true; el.game.hidden = false; el.view.classList.add('in-game');
    el.game.dataset.game = game; el.game.dataset.tone = isExhale() ? 'warm' : 'cool';
    el.title.textContent = GAMES[game].title;
    el.game.classList.toggle('no-mic', game === 'split');
    buildTubes(); renderDots(); setPill('off');
    if (rec.seen && rec.seen[game]) idleScreen(); else showGuide(true);
    G.last = performance.now(); cancelAnimationFrame(G.raf); G.raf = requestAnimationFrame(frame);
  }

  function closeGame() {
    cancelAnimationFrame(G.raf); micTry += 1; Mic.stop(); stopPaced();
    G.state = 'idle'; G.pressed = false; G.demoN = 0;
    el.game.hidden = true; el.menu.hidden = false; el.view.classList.remove('in-game'); hideResult(); renderBest(); setPill('off');
  }

  async function begin(demo, practice) {
    G.demo = demo; G.practice = practice; G.reps = []; G.rep = null; G.pos = [0, 0, 0]; G.ballPos = 0; G.fill = 0; G.cool = 0; G.graph = null; G.demoN = 0; renderDots();
    showGuide(false);
    el.start.disabled = true; el.demo.hidden = true;
    const my = ++micTry;
    if (demo) {
      Mic.stop(); // 마이크 대답을 기다리다 체험으로 넘어온 경우: 늦게 켜지는 마이크는 버린다
      setPill('demo'); G.calibrated = true; G.t = 0; G.state = 'ready';
      setMsg('준비', isGraph() ? '그래프를 길게 누르면 스— 소리를 내는 거예요' : '공 있는 곳을 길게 누르면 숨을 마시는 거예요');
      return;
    }
    // 허락 창이 안 뜨고 대답도 없는 폰이 있다: 기다리게만 두지 않고 설정 안내와 '다시 시도'를 보여 준다
    const slow = setTimeout(() => {
      if (my !== micTry) return;
      el.start.disabled = false; el.demo.hidden = false; el.start.textContent = '다시 시도';
      setMsg(micEnv().inApp ? '이 화면에서는 마이크를 쓸 수 없어요' : '허락 창이 안 보이나요?', micSteps(), false, true, micDiag('대답 없음(6초)'));
    }, MIC_WAIT_MS);
    try {
      setMsg('마이크 연결 중…', '허용을 눌러 주세요');
      await Mic.start();
    } catch (e) {
      clearTimeout(slow);
      if (my !== micTry || e.stale) return; // 다시 시도했거나 화면을 나간 뒤 도착한 옛 대답: 지금 화면을 건드리지 않는다
      setPill('off'); el.start.disabled = false; el.demo.hidden = false; el.start.textContent = '다시 시도';
      const [m, s] = micHelp(e);
      setMsg(m, s, false, true, micDiag(e));
      return;
    }
    clearTimeout(slow);
    if (my !== micTry) return;
    el.start.disabled = true; el.demo.hidden = true; // 안내가 떠 있던 중에 늦게 켜졌으면 안내를 거두고 그대로 진행
    G.micT = 0; G.micMax = -200;
    // 스— 길게 내쉬기는 크게/조용히 맞추기를 하지 않는다. 주변 소리만 1초 남짓 듣고 바로 시작한다
    setPill('live'); G.samples = []; G.dbS = -100; G.t = 0; G.state = isGraph() ? 'settle' : 'calib-quiet';
  }

  function startPractice() {
    G.state = 'practice'; G.t = 0; G.rep = null; G.lowT = 0; G.highT = 0;
    el.start.textContent = '그만하기'; el.start.disabled = false;
    setMsg('연습 1회', G.game === 'balls' ? '입술을 좁혀 슈웁— 세게' : G.game === 'hiss' ? '가득 마시고 스— 길게' : G.game === 'pulse' ? '가득 마시고 스 · 스 · 스' : '입술을 좁혀 스— 고르게 마시기');
    buildPips();
  }
  function startPlay() {
    G.state = 'play'; G.practice = false; G.t = 0; G.rep = null; G.lowT = 0; G.highT = 0;
    el.start.textContent = '그만하기'; el.start.disabled = false;
    idleMsg(); renderDots();
  }
  function idleMsg() {
    const sub = G.game === 'balls' ? '슈웁— 세게'
      : G.game === 'hiss' ? `가득 마시고 스— ${goalNow()}초`
      : G.game === 'pulse' ? `가득 마시고 스 · 스 · 스 ${goalNow()}번`
      : G.game === 'record' ? `가득 마시고 ${KINDS[G.kind]} 최대한 길게`
      : '스— 같은 세기로 마시기';
    setMsg(`${G.reps.length + 1} / ${repsN()}`, sub);
    G.lastCount = 0; buildPips();
  }

  /* ---------- 한 번의 호흡(rep) 판정 ---------- */
  function updateRep(dt) {
    const n = G.n, g = GAMES[G.game];
    if (!G.rep) {
      G.highT = n > 0.12 ? G.highT + dt : 0;
      if (G.highT > (G.game === 'pulse' ? 0.03 : 0.15)) { G.rep = { t: 0, hold: 0, peakBalls: 0, zone: 0, best: 0, run: 0, maxN: 0, on: 0, count: 0, up: false }; G.lowT = 0; }
      return;
    }
    const r = G.rep; r.t += dt; r.maxN = Math.max(r.maxN, n);
    // 그래프 훈련: 기준선보다 한참(fade dB) 작아지면 소리가 끝난 것으로 본다
    const faded = isGraph() && r.base != null && G.dbG < r.base - g.fade;
    if (n >= 0.08 && !faded) r.on = r.t; // 소리가 이어진 시간(끝의 조용한 구간은 빼고 잰다)
    if (isGraph()) {
      const goal = goalNow(), hs = G.game === 'hiss';
      if (!r.pts) { r.pts = []; r.sum = 0; r.cnt = 0; r.base = null; r.inT = 0; r.allT = 0; G.graph = r; r.goal = goal; }
      r.pts.push(r.t, G.dbG);
      if (r.base == null) {
        // 처음 1.5초(맨 앞 0.3초는 소리가 올라오는 중이라 뺀다)의 평균이 기준선
        if (r.t >= g.baseFrom) { r.sum += G.dbG; r.cnt += 1; }
        if (r.t >= g.baseT && r.cnt) r.base = r.sum / r.cnt;
        setMsg('기준 잡는 중', '그 세기 그대로');
      } else {
        const d = G.dbG - r.base, inB = Math.abs(d) <= g.band;
        if (d > -2 * g.band) r.onG = r.t; // 소리가 꺼지며 뚝 떨어지는 꼬리는 그래프·점수에서 뺀다
        if (!faded) { r.allT += dt; if (inB) r.inT += dt; }
        r.pctNow = Math.round((r.inT / Math.max(r.allT, 0.2)) * 100); // 화면 표시용(초·일정도는 큰 숫자와 고리로 따로 보여 준다)
        const done = hs ? r.on >= goal : r.inT >= g.fillGoal;
        setMsg(inB ? (done ? '좋아요, 끝까지!' : '그대로!') : d < 0 ? '조금 더 세게 ↑' : '조금 약하게 ↓', '일정도 · 초록 길 안에 머문 시간');
      }
    } else if (G.game === 'pulse') {
      if (!r.up && n > g.on) { r.up = true; r.count += 1; G.lastCount = r.count; } else if (r.up && n < g.off) r.up = false;
      setMsg('스 · 스 · 스', `${r.count} / ${goalNow()}번`);
    } else if (G.game === 'record') {
      setMsg(`${r.on.toFixed(1)}초`, '끝까지 길게');
    } else if (G.game === 'balls') {
      const up = g.thresholds.filter((t) => n > t).length;
      r.peakBalls = Math.max(r.peakBalls, up);
      if (n > g.thresholds[2]) { r.run += dt; r.hold = Math.max(r.hold, r.run); } else r.run = 0;
      setMsg(up === 3 ? '그대로!' : up > 0 ? `${up}개 떴어요` : '더 세게', up === 3 ? `${r.run.toFixed(1)} / ${g.holdGoal}초` : '더 세게 ↑');
    }
    G.lowT = n < 0.08 || faded ? G.lowT + dt : 0;
    if (G.lowT > (G.game === 'pulse' ? 1.0 : 0.6)) finishRep();
  }

  function finishRep() {
    const r = G.rep; G.rep = null; G.highT = 0; G.lowT = 0;
    if (!r || (G.game === 'pulse' ? r.count < 2 : r.t < 1.2)) { if (G.graph === r) G.graph = null; if (G.state === 'play') idleMsg(); return; } // 짧은 잡음은 무시
    const g = GAMES[G.game];
    if (isGraph()) r.pct = hissPct(r);
    const res = G.game === 'balls'
      ? { star: r.hold >= g.holdGoal, hold: r.hold, peakBalls: r.peakBalls, t: r.t }
      : G.game === 'hiss'
        ? { star: r.on >= goalNow(), secs: r.on, pct: r.pct }
        : G.game === 'pulse'
          ? { star: r.count >= goalNow(), count: r.count }
          : G.game === 'record'
            ? { star: false, secs: r.on }
            : { star: (r.inT || 0) >= g.fillGoal, zone: r.inT || 0, pct: r.pct, t: r.t };
    if (G.state === 'practice') {
      // 연습은 기록하지 않는다. 결과만 알려 주고 본 훈련으로.
      const ok = G.game === 'balls' ? res.peakBalls > 0 : G.game === 'hiss' ? res.secs > 2 : G.game === 'pulse' ? res.count >= 2 : res.t > 2;
      setMsg(ok ? '좋아요!' : '입술을 좁혀 소리 나게', isGraph() && res.pct != null ? `일정도 ${res.pct}% · 이제 ${REPS}회 시작` : `이제 ${REPS}회 시작`);
      G.cool = 2.2; G.afterCool = startPlay;
      return;
    }
    G.reps.push(res); renderDots();
    if (navigator.vibrate) navigator.vibrate(res.star ? [40, 60, 40] : 30);
    if (G.reps.length >= repsN()) return finishGame();
    if (res.star) Sfx.star(); // 이 뒤 1.8초 이상은 소리를 재지 않는 숨 고르기 시간이라 측정에 섞이지 않는다
    if (G.game === 'record') setMsg(`${res.secs.toFixed(1)}초`, '숨 고르기');
    else if (G.game === 'hiss') setMsg(res.star ? '⭐ 성공' : '한 번 더', `${res.secs.toFixed(1)}초${res.pct != null ? ` · 일정도 ${res.pct}%` : ''} · 숨 고르기`);
    else if (G.game === 'pulse') setMsg(res.star ? '⭐ 성공' : '한 번 더', `${res.count}번 · 숨 고르기`);
    else setMsg(res.star ? '⭐ 성공' : '한 번 더', `${res.pct != null ? `일정도 ${res.pct}% · ` : ''}숨 고르기`);
    G.cool = isExhale() ? 3 : 1.8; G.afterCool = idleMsg;
  }

  function finishGame() {
    G.state = 'result';
    const stars = G.reps.filter((x) => x.star).length;
    // 결과 화면에 쓸 것들. 리본: 예전 기록이 있었고 그걸 넘었으면 '최고 기록!', 처음이면 '첫 기록!'
    let R = null;
    const ribbon = (had, beat) => (!had ? '첫 기록!' : beat ? '최고 기록!' : '');
    const pctBars = () => G.reps.map((x) => ({ h: (x.pct || 0) / 100, label: x.pct != null ? x.pct : '–', lo: !x.star }));
    if (G.game === 'hiss') {
      const bestSecs = Math.max(...G.reps.map((x) => x.secs));
      // 일정도 = 기준선 띠 안에 머문 시간의 비율. 너무 짧아 기준선을 못 잡은 회차는 평균에서 뺀다
      const scored = G.reps.filter((x) => x.pct != null);
      const avg = scored.length ? Math.round(scored.reduce((a, x) => a + x.pct, 0) / scored.length) : null;
      const cur = rec.hiss || { bestStars: 0, bestSecs: 0, plays: 0 };
      rec.hiss = { bestStars: Math.max(cur.bestStars, stars), bestSecs: Math.max(cur.bestSecs, bestSecs), plays: cur.plays + 1 };
      if (avg != null) rec.hiss.bestPct = Math.max(cur.bestPct || 0, avg); else if (cur.bestPct != null) rec.hiss.bestPct = cur.bestPct;
      setMsg(avg != null ? `일정도 ${avg}%` : `⭐ ${stars} / ${REPS}`, avg != null ? `띠 안에 머문 시간 · ⭐ ${stars} / ${REPS} · 가장 길게 ${bestSecs.toFixed(1)}초` : `가장 길게 ${bestSecs.toFixed(1)}초`);
      R = avg != null
        ? { k: '일정도', v: avg, unit: '%', bars: pctBars(), ribbon: ribbon(cur.bestPct != null, avg > cur.bestPct),
          stats: [[`${bestSecs.toFixed(1)}초`, '가장 길게'], [`${rec.hiss.bestPct}%`, '내 최고 일정도']] }
        : { k: '가장 길게', v: bestSecs.toFixed(1), unit: '초', ribbon: ribbon(cur.plays > 0, bestSecs > cur.bestSecs),
          bars: G.reps.map((x) => ({ h: x.secs / Math.max(bestSecs, 1), label: x.secs.toFixed(1), lo: !x.star })),
          stats: [[`${stars} / ${REPS}`, '별'], [`${rec.hiss.bestSecs.toFixed(1)}초`, '내 최고']] };
    } else if (G.game === 'pulse') {
      const bestCount = Math.max(...G.reps.map((x) => x.count));
      const cur = rec.pulse || { bestStars: 0, bestCount: 0, plays: 0 };
      rec.pulse = { bestStars: Math.max(cur.bestStars, stars), bestCount: Math.max(cur.bestCount, bestCount), plays: cur.plays + 1 };
      setMsg(`⭐ ${stars} / ${REPS}`, `한 숨에 가장 많이 ${bestCount}번`);
      R = { k: '한 숨에 가장 많이', v: bestCount, unit: '번', ribbon: ribbon(cur.plays > 0, bestCount > cur.bestCount),
        bars: G.reps.map((x) => ({ h: x.count / Math.max(bestCount, 1), label: x.count, lo: !x.star })),
        stats: [[`${stars} / ${REPS}`, '별'], [`${rec.pulse.bestCount}번`, '내 최고']] };
    } else if (G.game === 'record') {
      // 날짜별로 그날 가장 긴 기록 하나만 남긴다. 평가·기준치는 보여 주지 않는다.
      const secs = Math.round(Math.max(...G.reps.map((x) => x.secs)) * 10) / 10;
      rec.record = rec.record || {};
      const list = rec.record[G.kind] = rec.record[G.kind] || [];
      const d = todayKey(), last = list[list.length - 1], before = recBest(G.kind);
      if (last && last.d === d) last.s = Math.max(last.s, secs); else list.push({ d, s: secs });
      if (list.length > 90) list.splice(0, list.length - 90);
      setMsg(`오늘 ${KINDS[G.kind]} ${secs.toFixed(1)}초`, `내 최고 ${recBest(G.kind).toFixed(1)}초`);
      renderRecPanel();
      R = { k: `오늘 ${KINDS[G.kind]} 가장 길게`, v: secs.toFixed(1), unit: '초', stars: null, ribbon: ribbon(before > 0, secs > before),
        bars: G.reps.map((x) => ({ h: x.secs / Math.max(secs, 1), label: x.secs.toFixed(1) })),
        stats: [[`${recBest(G.kind).toFixed(1)}초`, '내 최고'], [`${list.length}일`, '기록한 날']] };
    } else if (G.game === 'balls') {
      const bestHold = Math.max(...G.reps.map((x) => x.hold));
      const cur = rec.balls || { bestStars: 0, bestHold: 0, plays: 0 };
      rec.balls = { bestStars: Math.max(cur.bestStars, stars), bestHold: Math.max(cur.bestHold, bestHold), plays: cur.plays + 1 };
      setMsg(`⭐ ${stars} / ${REPS}`, `공 3개 최장 ${bestHold.toFixed(1)}초`);
      R = { k: '셋 다 띄우고 버틴 시간', v: bestHold.toFixed(1), unit: '초', ribbon: ribbon(cur.plays > 0, bestHold > cur.bestHold),
        bars: G.reps.map((x) => ({ h: x.hold / Math.max(bestHold, GAMES.balls.holdGoal), label: x.hold.toFixed(1), lo: !x.star })),
        stats: [[`${stars} / ${REPS}`, '별'], [`${rec.balls.bestHold.toFixed(1)}초`, '내 최고']] };
    } else {
      const bestZone = Math.max(...G.reps.map((x) => x.zone));
      const scored = G.reps.filter((x) => x.pct != null);
      const avg = scored.length ? Math.round(scored.reduce((a, x) => a + x.pct, 0) / scored.length) : null;
      const cur = rec.steady || { bestStars: 0, bestZone: 0, bestPct: 0, plays: 0 };
      rec.steady = { bestStars: Math.max(cur.bestStars, stars), bestZone: Math.max(cur.bestZone, bestZone), bestPct: Math.max(cur.bestPct || 0, avg || 0), plays: cur.plays + 1 };
      setMsg(avg != null ? `일정도 ${avg}%` : `⭐ ${stars} / ${REPS}`, avg != null ? `띠 안에 머문 시간 · ⭐ ${stars} / ${REPS}` : '');
      R = avg != null
        ? { k: '일정도', v: avg, unit: '%', bars: pctBars(), ribbon: ribbon(cur.plays > 0, avg > (cur.bestPct || 0)),
          stats: [[`${bestZone.toFixed(1)}초`, '초록 길 안 최장'], [`${rec.steady.bestPct}%`, '내 최고 일정도']] }
        : { k: '별', v: stars, unit: ` / ${REPS}`, ribbon: '', stats: [[`${bestZone.toFixed(1)}초`, '초록 길 안 최장'], [`${rec.steady.bestStars}개`, '내 최고 별']] };
    }
    persist(); Mic.stop(); setPill('off');
    if (R.stars === undefined) R.stars = stars;
    showResult(R);
  }

  /* ---------- 스— 길게 내쉬기: 일정도 점수와 실시간 선 그래프 ---------- */
  // 기준선이 잡힌 뒤부터 소리가 끝나기 직전까지, 띠(기준선 ±band dB) 안에 있던 시간의 비율(%)
  function hissPct(r) {
    const g = GAMES[G.game];
    if (!r.pts || r.base == null) return null;
    const end = Math.min(r.on, r.onG || r.on) - 0.15; // 소리가 꺼지는 꼬리는 점수에서 뺀다
    let all = 0, inB = 0;
    for (let i = 2; i < r.pts.length; i += 2) {
      const t = r.pts[i], d = t - r.pts[i - 2];
      if (t < g.baseT || t > end) continue;
      all += d; if (Math.abs(r.pts[i + 1] - r.base) <= g.band) inB += d;
    }
    return all >= 1 ? Math.round((inB / all) * 100) : null;
  }
  // 선 색: 띠 안 초록 / 벗어나면 연한 주황 / 많이 벗어나면 진한 주황(혼나는 느낌의 빨강은 쓰지 않는다)
  const HC = { ok: '#3BB273', warn: '#F7A654', bad: '#E8622A', pre: '#B7C0CF', ink: '#1B1F2A' };
  const rrect = (c, x, y, w, h, r) => { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); };
  function drawHiss() {
    const cv = el.area.querySelector('.hiss-graph'); if (!cv) return;
    const g = GAMES[G.game], dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
    if (!W || !H) return;
    if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
    const r = G.graph, goal = g.goals ? (r ? r.goal : goalNow()) : 0;
    const padL = 10, padR = 10, plotW = W - padL - padR, mid = H / 2, unit = (H / 2 - 12) / g.span; // 1dB가 몇 px인지
    const tMax = Math.max(goal ? goal * 1.12 : g.tMax, r ? r.t : 0);
    const X = (t) => padL + (t / tMax) * plotW;
    // 기준선이 아직 없으면 지금까지의 평균을 가운데로 삼아 그린다(1.5초 뒤에 기준선으로 고정)
    const center = !r ? 0 : r.base != null ? r.base : r.cnt ? r.sum / r.cnt : r.pts[1];
    const Y = (db) => clamp(mid - (db - center) * unit, 4, H - 4);
    // 허용 띠와 기준선
    const has = r && r.base != null;
    // 허용 띠 = 둥근 '초록 길'. 가운데 점선이 기준선
    c.fillStyle = has ? '#DDF3E6' : 'rgba(27,31,42,.05)';
    rrect(c, 0, mid - g.band * unit, W, g.band * 2 * unit, 20); c.fill();
    c.setLineDash([2, 12]); c.lineCap = 'round'; c.lineWidth = 3; c.strokeStyle = '#fff';
    c.beginPath(); c.moveTo(padL, mid); c.lineTo(padL + plotW, mid); c.stroke();
    c.setLineDash([]);
    c.font = '800 11.5px Pretendard, "Noto Sans KR", sans-serif';
    // 목표 시간 = 깃발
    if (goal) {
      const gx = X(goal);
      c.strokeStyle = HC.ink; c.lineWidth = 3; c.beginPath(); c.moveTo(gx, 14); c.lineTo(gx, H - 10); c.stroke();
      c.fillStyle = '#F97F34'; c.beginPath(); c.moveTo(gx, 14); c.lineTo(gx - 36, 14); c.lineTo(gx - 28, 25); c.lineTo(gx - 36, 36); c.lineTo(gx, 36); c.closePath(); c.fill();
      c.fillStyle = '#fff'; c.textAlign = 'center'; c.fillText(`${goal}초`, gx - 15, 29);
    }
    if (!r || r.pts.length < 4) return;
    // 기준을 잡는 구간 표시
    c.fillStyle = 'rgba(27,31,42,.05)'; rrect(c, 0, 0, X(g.baseT), H, 18); c.fill();
    c.fillStyle = 'rgba(27,31,42,.5)'; c.textAlign = 'center'; c.fillText('기준', X(g.baseT) / 2, 20);
    const tEnd = r.base != null && G.rep !== r ? Math.min(r.on, r.onG || r.on) - 0.05 : r.on + 0.05; // 끝난 뒤에는 소리가 꺼지는 꼬리를 그리지 않는다
    // 선: 띠 안 초록, 벗어나면 주황, 많이 벗어나면(띠의 2배) 빨강. 기준선이 잡히기 전은 회색
    c.lineWidth = 6; c.lineCap = 'round'; c.lineJoin = 'round';
    const colorAt = (t, db) => {
      if (r.base == null || t < g.baseT) return HC.pre;
      const d = Math.abs(db - r.base);
      return d <= g.band ? HC.ok : d <= g.band * 2 ? HC.warn : HC.bad;
    };
    let col = null, last = 0;
    for (let i = 2; i < r.pts.length; i += 2) {
      if (r.pts[i] > tEnd) break;
      last = i;
      const k = colorAt(r.pts[i], r.pts[i + 1]);
      if (k !== col) {
        if (col) c.stroke();
        col = k; c.strokeStyle = k; c.beginPath(); c.moveTo(X(r.pts[i - 2]), Y(r.pts[i - 1]));
      }
      c.lineTo(X(r.pts[i]), Y(r.pts[i + 1]));
    }
    if (col) c.stroke();
    // 지금 위치(소리 내는 중일 때만): 선 끝에 캐릭터. 그림이 아직 안 준비됐으면 점으로
    if (G.rep === r) {
      const hx = clamp(X(r.pts[last]), 20, W - 20), hy = clamp(Y(r.pts[last + 1]), 20, H - 20);
      if (mongImg.complete && mongImg.naturalWidth) c.drawImage(mongImg, hx - 19, hy - 19, 38, 38);
      else { c.fillStyle = col || HC.pre; c.beginPath(); c.arc(hx, hy, 7, 0, Math.PI * 2); c.fill(); }
    }
  }

  /* ---------- 프레임 루프 ---------- */
  function frame(now) {
    G.raf = requestAnimationFrame(frame);
    const dt = Math.min((now - G.last) / 1000, 0.1); G.last = now;

    // 1) 입력 → 정규화 세기 n (0..1)
    let rawN = 0;
    if (G.demo) {
      // 누를수록 서서히 차오름. 끊어 내쉬기는 톡톡 눌러야 해서 빠르게, 스—는 초록 칸 근처까지만.
      const top = isGraph() ? 0.58 : 1, rate = G.game === 'pulse' ? 16 : G.pressed ? (isExhale() || isGraph() ? 5 : 1.8) : 5;
      G.demoN += ((G.pressed ? top : 0) - G.demoN) * (1 - Math.exp(-dt * rate));
      rawN = G.demoN;
      // 체험: 누르는 동안 살짝 흔들리는 가짜 소리 크기를 그래프에 그린다
      if (isGraph()) G.dbG = -56 + G.demoN * 52 + Math.sin(now / 230) * 1.6 + Math.sin(now / 1700) * 3.2;
    } else if (Mic.active()) {
      const db = Mic.read();
      if (G.micT < SILENT_SECS) {
        G.micT += dt; G.micMax = Math.max(G.micMax, db);
        if (G.micT >= SILENT_SECS && G.micMax < SILENT_DB) micSilent();
      }
      G.dbG += (db - G.dbG) * (1 - Math.exp(-dt * 10)); // 그래프용: 오르내림을 같은 빠르기로 따라간다
      G.dbS += (db - G.dbS) * (1 - Math.exp(-dt * (db > G.dbS ? 40 : G.game === 'pulse' ? 18 : 7))); // 끊어 내쉬기는 소리가 빨리 떨어져야 셀 수 있다
      if (G.state === 'calib-quiet' || G.state === 'calib-peak') {
        rawN = clamp((G.dbS + 75) / 50, 0, 1); // 보정 중에는 대략적인 소리 크기만 표시
      } else if (G.state === 'settle') {
        rawN = clamp((G.dbS + 75) / 50, 0, 1);
      } else if (G.calibrated && isGraph()) {
        // 크게 내 보는 단계가 없으니 주변 소리(floor)보다 얼마나 큰지만 본다. 날숨 약 8dB, 들숨 약 6dB 넘으면 소리 시작
        const lo = GAMES[G.game].lo;
        rawN = clamp((G.dbS - G.floor - lo) / 30, 0, 1);
        // 숨 쉬는 사이사이 조용할 때 주변 소리 크기를 천천히 다시 맞춘다
        if (!G.rep && G.dbS < G.floor + lo + 1) G.floor += (G.dbS - G.floor) * (1 - Math.exp(-dt * 0.8));
      } else if (G.calibrated) {
        const lo = G.floor + 6, hi = Math.max(G.peak - 3, lo + 8);
        rawN = clamp((G.dbS - lo) / (hi - lo), 0, 1);
      }
    }
    G.n += (rawN - G.n) * (1 - Math.exp(-dt * 30));
    el.meter.style.width = `${(G.n * 100).toFixed(1)}%`;

    // 2) 상태
    G.t += dt;
    if (G.state === 'settle') {
      // 마이크가 켜진 직후 1.2초: 주변 소리 크기만 잰다(사용자가 할 일은 없다)
      if (G.t > 0.4) G.samples.push(G.dbS);
      setMsg('마이크 준비 중…', '가득 마실 준비');
      if (G.t >= 1.2) {
        const s = G.samples.slice().sort((a, b) => a - b); G.floor = s[Math.floor(s.length / 2)] || -70;
        G.calibrated = true; G.dbG = G.dbS;
        if (G.practice) startPractice(); else startPlay();
      }
    } else if (G.state === 'calib-quiet') {
      G.samples.push(G.dbS);
      const left = Math.max(0, 2 - G.t);
      setMsg('① 조용히', `${Math.ceil(left)}`);
      if (G.t >= 2) {
        const s = G.samples.slice().sort((a, b) => a - b); G.floor = s[Math.floor(s.length / 2)] || -70;
        G.peak = G.floor; G.t = 0; G.state = 'calib-peak';
      }
    } else if (G.state === 'calib-peak') {
      G.peak = Math.max(G.peak, G.dbS);
      const left = Math.max(0, 4 - G.t);
      setMsg(!isExhale() ? '② 슈웁— 가장 세게 마시기' : G.game === 'record' ? `② ${KINDS[G.kind]} 크게 소리 내기` : '② 스— 크게 소리 내기', `${Math.ceil(left)}`);
      if (G.t >= 4) {
        if (G.peak - G.floor < 10) {
          Mic.stop(); setPill('off'); G.state = 'idle';
          el.start.textContent = '다시 맞추기'; el.start.disabled = false; el.demo.hidden = false;
          setMsg('소리가 너무 작아요', '폰을 더 가까이, 입술을 좁혀 소리 나게');
        } else { G.calibrated = true; G.t = 0; G.state = 'ready'; setMsg('좋아요', ''); }
      }
    } else if (G.state === 'ready') {
      if (G.t > 1.2) { if (G.practice) startPractice(); else startPlay(); }
    } else if (G.state === 'play' || G.state === 'practice') {
      if (G.cool > 0) {
        G.cool -= dt;
        if (G.cool <= 0) { const f = G.afterCool; G.afterCool = null; if (f) f(); }
      } else updateRep(dt);
    } else if (G.state === 'paced') updatePaced();

    // 3) 그리기
    const g = GAMES[G.game];
    // 공통: 버튼 모양(진행 중이면 흰 '그만하기'), 큰 초 표시, 일정도 고리, 버티기 막대, 아래 띠
    if (el.game.dataset.state !== G.state) el.game.dataset.state = G.state;
    const live = G.state === 'play' || G.state === 'practice', rp = G.rep;
    const showT = live && (isGraph() || G.game === 'record');
    if (el.timer.hidden === showT) el.timer.hidden = !showT;
    if (showT) {
      const st = G.game === 'steady';
      const tv = (!rp ? 0 : st ? Math.min(rp.inT || 0, g.fillGoal) : rp.on).toFixed(1);
      const tu = st ? `/ ${g.fillGoal}초` : G.game === 'hiss' ? `/ ${rp && rp.goal ? rp.goal : goalNow()}초` : '초';
      const b = el.timer.firstChild, u = el.timer.lastChild;
      if (b.textContent !== tv) b.textContent = tv;
      if (u.textContent !== tu) u.textContent = tu;
    }
    const showD = live && isGraph() && !!rp && rp.base != null;
    if (el.donut.hidden === showD) { el.donut.hidden = !showD; el.say.classList.toggle('has-donut', showD); }
    if (showD) {
      const pv = String(rp.pctNow || 0);
      if (el.donut.dataset.v !== pv) { el.donut.dataset.v = pv; el.donut.style.setProperty('--pct', pv); el.donut.firstChild.innerHTML = `${pv}<small>%</small>`; }
    }
    const showH = G.game === 'balls' && live;
    if (el.holdbar.hidden === showH) el.holdbar.hidden = !showH;
    if (showH) {
      const hp = clamp((rp ? rp.run : 0) / g.holdGoal, 0, 1);
      el.holdbar.style.setProperty('--p', hp.toFixed(3)); el.holdbar.classList.toggle('full', hp >= 1);
    }
    const showF = G.game === 'split' && G.state === 'paced';
    if (el.flow.hidden === showF) el.flow.hidden = !showF;

    if (G.game === 'split') {
      // 고리 3조각과 멈춤 호 2개: 지금 조각이 시간에 맞춰 차오르고, 다음에 시작될 번호는 테두리로 미리 알려 준다
      const stg = el.area.querySelector('.stage');
      stg.style.setProperty('--fill', G.fill.toFixed(3));
      stg.classList.toggle('full', G.fill > 0.985 && !G.out);
      stg.classList.toggle('out', G.out);
      stg.querySelector('.s-hero').classList.toggle('wow', G.fill > 0.985 && !G.out);
      const segs = stg.querySelectorAll('.seg'), gaps = stg.querySelectorAll('.gap-f'), nums = stg.querySelectorAll('.num');
      for (let j = 0; j < 5; j++) {
        const p = clamp(G.L - j, 0, 1), c = j % 2 === 0 ? segs[j / 2] : gaps[(j - 1) / 2];
        c.setAttribute('stroke-dasharray', `${(p * (j % 2 === 0 ? 96 : 10)).toFixed(2)} 360`);
        c.style.opacity = p > 0.004 ? 1 : 0;
        if (j % 2 === 0) { nums[j / 2].classList.toggle('on', p > 0.55); nums[j / 2].classList.toggle('next', G.state === 'paced' && G.next === j / 2); }
      }
    } else if (isGraph()) {
      drawHiss();
    } else if (G.game === 'balls') {
      const balls = el.area.querySelectorAll('.ball'), winds = el.area.querySelectorAll('.wind');
      balls.forEach((b, i) => {
        const target = G.state === 'calib-quiet' || G.state === 'calib-peak' ? 0 : (G.n > g.thresholds[i] ? 1 : 0);
        G.pos[i] += (target - G.pos[i]) * (1 - Math.exp(-dt * 9));
        b.style.setProperty('--y', G.pos[i].toFixed(3));
        b.classList.toggle('up', G.pos[i] > 0.5); b.classList.toggle('wow', G.pos[i] > 0.85);
        winds[i].style.setProperty('--w', live ? clamp(G.n * 1.6, 0, 1).toFixed(2) : '0'); // 마이크 맞추는 동안에는 바람을 그리지 않는다
      });
    } else {
      G.ballPos += (G.n - G.ballPos) * (1 - Math.exp(-dt * (G.game === 'pulse' ? 30 : 16)));
      const ball = el.area.querySelector('.ball'); ball.style.setProperty('--y', G.ballPos.toFixed(3));
      ball.classList.toggle('wow', G.ballPos > 0.5);
      const wd = el.area.querySelector('.wind'); if (wd) wd.style.setProperty('--w', clamp(G.n * 1.6, 0, 1).toFixed(2));
      const zn = g.zone || [0, 1], inZ = G.n >= zn[0] && G.n <= zn[1];
      const z = el.area.querySelector('.zone'); if (z) z.classList.toggle('hit', inZ);
      const lungs = el.area.querySelector('.lungs');
      if (lungs) {
        // 폐: 초록 칸 안에 머문 시간만큼 차오르고, 숨이 끝나면 천천히 빠진다
        const target = G.rep ? clamp(G.rep.zone / g.fillGoal, 0, 1) : 0;
        G.fill += (target - G.fill) * (1 - Math.exp(-dt * (target >= G.fill ? 12 : 1.6)));
        lungs.classList.toggle('filling', !!G.rep && inZ);
        lungs.classList.toggle('full', G.fill > 0.985);
        lungs.style.setProperty('--fill', G.fill.toFixed(3));
        lungs.querySelector('.lung-pct').textContent = `${Math.round(G.fill * 100)}%`;
      }
      const pips = el.area.querySelectorAll('.pips i');
      const cnt = G.rep ? G.rep.count : G.lastCount;
      pips.forEach((p, i) => p.classList.toggle('on', i < cnt));
    }
  }

  /* ---------- 이벤트 ---------- */
  $('#trainMenu').addEventListener('click', (e) => {
    const c = e.target.closest('.game-card'); if (c) openGame(c.dataset.game);
  });
  el.back.addEventListener('click', closeGame);
  el.help.addEventListener('click', () => {
    if (G.state !== 'idle' && G.state !== 'result') return; // 훈련 중에는 열지 않는다
    if (guideOpen()) idleScreen(); else showGuide(true);
  });
  el.start.addEventListener('click', () => {
    if (G.state === 'play' || G.state === 'practice' || G.state === 'paced') {
      Mic.stop(); stopPaced(); G.state = 'idle'; G.demo = false; G.pressed = false; setPill('off'); G.reps = []; G.rep = null; renderDots();
      idleScreen(); setMsg('멈췄어요', '');
      return;
    }
    if (isPaced()) { markSeen(); startPaced(); return; }
    const seen = guideOpen(), practice = seen && G.game !== 'record';
    if (seen) markSeen();
    begin(el.game.classList.contains('show-result') && G.demo, practice); // 결과 화면의 '한 번 더'는 방금 한 방식(마이크/체험) 그대로
  });
  el.back2.addEventListener('click', closeGame);
  el.demo.addEventListener('click', () => {
    const seen = guideOpen(), practice = seen && G.game !== 'record';
    if (seen) markSeen();
    begin(true, practice);
  });
  el.recPanel.addEventListener('click', (e) => {
    const c = e.target.closest('.rec-chip');
    if (!c || (G.state !== 'idle' && G.state !== 'result')) return; // 재는 중에는 바꾸지 않는다
    if (c.dataset.speed || c.dataset.tap) {
      const o = splitOpt();
      if (c.dataset.speed) o.speed = c.dataset.speed; else o.tap = c.dataset.tap === '1';
      rec.splitOpt = o; persist(); renderRecPanel();
      return;
    }
    G.kind = c.dataset.kind; renderRecPanel();
  });
  const press = (v) => { G.pressed = v; };
  el.area.addEventListener('pointerdown', (e) => { if (G.demo) { e.preventDefault(); press(true); } else tapPaced(); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => el.area.addEventListener(ev, () => press(false)));
  document.addEventListener('keydown', (e) => {
    if (e.code !== 'Space' || el.game.hidden) return;
    if (G.demo) { e.preventDefault(); press(true); } else if (G.wait) { e.preventDefault(); tapPaced(); }
  });
  document.addEventListener('keyup', (e) => { if (e.code === 'Space') press(false); });

  // 다른 탭으로 나가거나 앱이 가려지면 마이크를 즉시 끈다
  document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => { if (t.dataset.view !== 'train' && !el.game.hidden) closeGame(); }));
  document.addEventListener('visibilitychange', () => { if (document.hidden && !el.game.hidden) closeGame(); });
  window.addEventListener('pagehide', () => Mic.stop());

  renderBest();
  window.__train = { G, Mic, openGame };
})();
