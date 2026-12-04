/* ==========================================================================
   숨결 — training.js
   마이크로 숨소리의 '세기'를 가늠해 하는 호흡 훈련 2종 + 박자 따라 하기 1종
     · 공 띄우기       (입술을 좁혀 '슈웁—' 세게 당겨 마시기: 세기에 따라 공 1·2·3개)
     · 일정하게 마시기 (입술을 좁혀 '스—' 소리 나게 마시기: 초록 칸에 공을 두는 동안 폐가 차오름)
     · 3번 나눠 마시고 내쉬기 (마이크 없음. 코로 3번 나눠 0→100%, 멈춤, 입으로 3번 나눠 100→0%)
     · 스— 길게 내쉬기 (스— 소리를 같은 세기로 8→16초. 폐 그림이 100%에서 빠짐)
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
    steady: { title: '일정하게 마시기', zone: [0.38, 0.62], fillGoal: 4 },
    // 마이크 없이 박자에 맞춰 따라 하는 훈련. step=한 번에 걸리는 시간(움직임 move + 잠깐 쉼), 단위 초
    split: { title: '3번 나눠 마시고 내쉬기', step: 1.3, move: 0.6, hold: 3, rest: 2.5 },
    // 내쉬기 훈련 (v2.10). goals = 회차별 목표(스—는 초, 끊어 내쉬기는 번)
    hiss: { title: '스— 길게 내쉬기', zone: [0.35, 0.8], goals: [8, 10, 12, 14, 16] },
    pulse: { title: '끊어 내쉬기', goals: [4, 6, 8, 10, 12], on: 0.3, off: 0.16 },
    record: { title: '내 기록 재기', reps: 3 },
  };
  const isPaced = () => G.game === 'split';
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
      { art: '<div class="g-art g-zone"><u></u><i></i></div>', text: '<em>스—</em>입술을 좁혀 소리 나게 마셔서 공을 <b>초록 칸</b>에' },
      { art: '<div class="g-art g-lungs"><span class="lobe l"><i></i></span><span class="lobe r"><i></i></span></div>', text: '칸 안에 있는 동안 <b>폐가 차요</b>. 가득 채우면 ⭐' },
    ],
    split: [
      { art: '<div class="g-art g-thirds"><i>1</i><i>2</i><i>3</i></div>', text: '<em>코로</em><b>3번 나눠</b> 가득 마시기' },
      { art: '<div class="g-art g-hold"><b>3초</b></div>', text: '가득 찬 채로 <b>멈춤</b>' },
      { art: '<div class="g-art g-thirds down"><i>1</i><i>2</i><i>3</i></div>', text: '<em>입으로</em><b>3번 나눠</b> 끝까지 내쉬기' },
    ],
    hiss: [
      { art: PHONE, text: '폰을 입 앞 <b>한 뼘</b>에' },
      { art: '<div class="g-art g-zone"><u></u><i></i></div>', text: '<em>스—</em>가득 마시고 <b>같은 세기</b>로 길게 내쉬기' },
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

  /* ---------- 박자 신호음 (나눠 마시기용) ---------- */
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
    return {
      async start() {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
        });
        const AC = window.AudioContext || window.webkitAudioContext;
        ctx = new AC();
        if (ctx.state === 'suspended') await ctx.resume();
        const src = ctx.createMediaStreamSource(stream);
        const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 180; // 낮은 웅웅거림 제거
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5000;
        analyser = ctx.createAnalyser(); analyser.fftSize = 1024;
        buf = new Float32Array(analyser.fftSize);
        src.connect(hp); hp.connect(lp); lp.connect(analyser); // 스피커로는 연결하지 않음(하울링 방지)
      },
      read() {
        analyser.getFloatTimeDomainData(buf);
        let s = 0;
        for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
        return 20 * Math.log10(Math.sqrt(s / buf.length) + 1e-7);
      },
      stop() {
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
    raf: 0, last: 0,
  };

  /* ---------- 내 기록 (가장 길게 낸 소리, 날짜별) ---------- */
  const recList = (kind) => (rec.record && rec.record[kind]) || [];
  const recBest = (kind) => recList(kind).reduce((m, x) => Math.max(m, x.s), 0);
  function renderRecPanel() {
    const on = G.game === 'record';
    const hist = $('#recHist');
    el.recPanel.hidden = !on; hist.hidden = !on;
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
    el.bestSteady.textContent = s ? `최고 ⭐ ${s.bestStars}/${REPS} · 안정도 ${s.bestPct}%` : '';
    el.bestSplit.textContent = rec.split ? `${rec.split.plays}번 완료` : '';
    const h = rec.hiss, p = rec.pulse, ba = recBest('a'), bs = recBest('s');
    el.bestHiss.textContent = h ? `최고 ⭐ ${h.bestStars}/${REPS} · ${h.bestSecs.toFixed(1)}초` : '';
    el.bestPulse.textContent = p ? `최고 ⭐ ${p.bestStars}/${REPS} · ${p.bestCount}번` : '';
    el.bestRecord.textContent = [ba ? `아— ${ba.toFixed(1)}초` : '', bs ? `스— ${bs.toFixed(1)}초` : ''].filter(Boolean).join(' · ');
  }

  function buildTubes() {
    el.area.innerHTML = '';
    el.area.classList.toggle('steady', G.game === 'steady' || G.game === 'hiss');
    el.area.classList.toggle('split', G.game === 'split');
    el.area.classList.toggle('solo', G.game === 'pulse' || G.game === 'record');
    el.area.classList.toggle('rec', G.game === 'record');
    renderRecPanel();
    if (G.game === 'split') {
      const cuts = '<span class="cut" style="bottom:33.3%"></span><span class="cut" style="bottom:66.6%"></span>';
      const l = document.createElement('div'); l.className = 'lungs';
      l.innerHTML = `<span class="trachea"></span><span class="lobe l"><i></i>${cuts}</span><span class="lobe r"><i></i>${cuts}</span><b class="lung-pct">0%</b>`;
      el.area.appendChild(l);
      const t = document.createElement('div'); t.className = 'thirds';
      t.innerHTML = '<i>1</i><i>2</i><i>3</i>';
      el.area.appendChild(t);
    } else if (G.game === 'balls') {
      GAMES.balls.labels.forEach((lb) => {
        const c = document.createElement('div'); c.className = 'chamber';
        c.innerHTML = `<span class="tag">${lb}</span><span class="ball"></span>`;
        el.area.appendChild(c);
      });
    } else if (G.game === 'pulse' || G.game === 'record') {
      const c = document.createElement('div'); c.className = 'chamber wide';
      c.innerHTML = '<span class="ball"></span>';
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

  function setMsg(m, s = '') { el.msg.textContent = m; el.sub.textContent = s; }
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
  function showGuide(on) {
    el.guide.hidden = !on; el.play.hidden = on;
    if (on) {
      el.guide.innerHTML = GUIDES[G.game].map((s, i) =>
        `<div class="g-row"><span class="g-num">${i + 1}</span>${s.art}<p>${s.text}</p></div>`).join('');
      el.start.textContent = isPaced() || G.game === 'record' ? '시작' : '연습 1회 해보기'; el.start.disabled = false; el.demo.hidden = false;
    }
  }
  const IDLE = {
    balls: '슈웁— 세게 당기기', steady: '스— 초록 칸에 맞추기', split: '코로 3번 · 멈춤 · 입으로 3번',
    hiss: '스— 같은 세기로 길게', pulse: '스 · 스 · 스 끊어 내쉬기', record: '가장 길게 소리 내기',
  };
  const guideOpen = () => !el.guide.hidden;
  function markSeen() { rec.seen = rec.seen || {}; rec.seen[G.game] = true; persist(); }

  /* ---------- 흐름 ---------- */
  function idleScreen() {
    showGuide(false);
    setMsg(IDLE[G.game], `${repsN()}회`);
    el.start.textContent = '시작'; el.start.disabled = false; el.demo.hidden = false;
  }

  /* ---------- 3번 나눠 마시고 내쉬기 (박자 따라 하기, 마이크 없음) ---------- */
  function pacedAt(t) {
    const g = GAMES.split, tin = 3 * g.step;
    const part = (x) => {
      const k = Math.min(2, Math.floor(x / g.step));
      const u = clamp((x - k * g.step) / g.move, 0, 1);
      return { k, v: (k + u * u * (3 - 2 * u)) / 3 };
    };
    if (t < tin) { const p = part(t); return { ph: 'in', k: p.k, fill: p.v }; }
    t -= tin;
    if (t < g.hold) return { ph: 'hold', k: 0, fill: 1, left: g.hold - t };
    t -= g.hold;
    if (t < tin) { const p = part(t); return { ph: 'out', k: p.k, fill: 1 - p.v }; }
    return { ph: 'rest', k: 0, fill: 0 };
  }
  function startPaced() {
    showGuide(false);
    G.state = 'paced'; G.t = -3; G.reps = []; G.fill = 0; G.pkey = '';
    el.start.textContent = '그만하기'; el.start.disabled = false;
    Tick.init(); keepAwake(true); renderDots();
  }
  function stopPaced() { keepAwake(false); G.fill = 0; G.pkey = ''; }
  function updatePaced() {
    const g = GAMES.split, L = 6 * g.step + g.hold + g.rest;
    if (G.t < 0) { setMsg('준비', `${Math.ceil(-G.t)}`); return; }
    if (G.t >= L) {
      G.reps.push({ star: false }); G.t -= L; G.pkey = ''; renderDots();
      if (G.reps.length >= REPS) {
        G.state = 'result'; stopPaced();
        rec.split = { plays: ((rec.split && rec.split.plays) || 0) + 1 }; persist();
        if (navigator.vibrate) navigator.vibrate([40, 60, 40]);
        setMsg(`${REPS}회 완료`, '');
        el.start.textContent = '다시 하기'; el.start.disabled = false;
        return;
      }
    }
    const p = pacedAt(G.t), key = p.ph + p.k;
    if (key !== G.pkey) {
      G.pkey = key;
      if (p.ph === 'in') { Tick.play(520 + p.k * 130); if (navigator.vibrate) navigator.vibrate(25); }
      else if (p.ph === 'out') { Tick.play(520 - p.k * 90); if (navigator.vibrate) navigator.vibrate(25); }
      else if (p.ph === 'hold') Tick.play(880, 0.3);
    }
    G.fill = p.fill;
    if (p.ph === 'in') setMsg('코로 마시기', `${p.k + 1} / 3`);
    else if (p.ph === 'hold') setMsg('멈춤', `${Math.ceil(p.left)}`);
    else if (p.ph === 'out') setMsg('입으로 내쉬기', `${p.k + 1} / 3`);
    else setMsg('숨 고르기', `${G.reps.length + 1} / ${REPS}`);
  }

  function openGame(game) {
    G.game = game; G.demo = false; G.state = 'idle'; G.reps = []; G.rep = null; G.calibrated = false; G.practice = false; G.fill = 0;
    el.menu.hidden = true; el.game.hidden = false;
    el.title.textContent = GAMES[game].title;
    el.game.classList.toggle('no-mic', game === 'split');
    buildTubes(); renderDots(); setPill('off');
    if (rec.seen && rec.seen[game]) idleScreen(); else showGuide(true);
    G.last = performance.now(); cancelAnimationFrame(G.raf); G.raf = requestAnimationFrame(frame);
  }

  function closeGame() {
    cancelAnimationFrame(G.raf); Mic.stop(); stopPaced();
    G.state = 'idle'; G.pressed = false; G.demoN = 0;
    el.game.hidden = true; el.menu.hidden = false; renderBest(); setPill('off');
  }

  async function begin(demo, practice) {
    G.demo = demo; G.practice = practice; G.reps = []; G.rep = null; G.pos = [0, 0, 0]; G.ballPos = 0; G.fill = 0; G.cool = 0; renderDots();
    showGuide(false);
    el.start.disabled = true; el.demo.hidden = true;
    if (demo) {
      setPill('demo'); G.calibrated = true; G.t = 0; G.state = 'ready';
      setMsg('준비', '공 있는 곳을 길게 누르면 숨을 마시는 거예요');
      return;
    }
    try {
      setMsg('마이크 연결 중…', '허용을 눌러 주세요');
      await Mic.start();
    } catch (e) {
      setPill('off'); el.start.disabled = false; el.demo.hidden = false; el.start.textContent = '다시 시도';
      setMsg('마이크를 쓸 수 없어요', '마이크를 허용하거나 아래 체험을 눌러 보세요');
      return;
    }
    setPill('live'); G.samples = []; G.dbS = -100; G.t = 0; G.state = 'calib-quiet';
  }

  function startPractice() {
    G.state = 'practice'; G.t = 0; G.rep = null; G.lowT = 0; G.highT = 0;
    el.start.textContent = '그만하기'; el.start.disabled = false;
    setMsg('연습 1회', G.game === 'balls' ? '입술을 좁혀 슈웁— 세게' : G.game === 'hiss' ? '가득 마시고 스— 길게' : G.game === 'pulse' ? '가득 마시고 스 · 스 · 스' : '입술을 좁혀 스— 초록 칸에');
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
      : '스— 초록 칸에';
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
    if (n >= 0.08) r.on = r.t; // 소리가 이어진 시간(끝의 조용한 구간은 빼고 잰다)
    if (G.game === 'hiss') {
      const goal = goalNow(), inZ = n >= g.zone[0] && n <= g.zone[1];
      if (inZ) r.zone += dt;
      setMsg(r.on >= goal ? '좋아요, 끝까지!' : inZ ? '그대로!' : n < g.zone[0] ? '조금 더 세게 ↑' : '조금 약하게 ↓', `${r.on.toFixed(1)} / ${goal}초`);
    } else if (G.game === 'pulse') {
      if (!r.up && n > g.on) { r.up = true; r.count += 1; G.lastCount = r.count; } else if (r.up && n < g.off) r.up = false;
      setMsg('스 · 스 · 스', `${r.count} / ${goalNow()}번`);
    } else if (G.game === 'record') {
      setMsg(`${r.on.toFixed(1)}초`, '끝까지 길게');
    } else if (G.game === 'balls') {
      const up = g.thresholds.filter((t) => n > t).length;
      r.peakBalls = Math.max(r.peakBalls, up);
      if (n > g.thresholds[2]) { r.run += dt; r.hold = Math.max(r.hold, r.run); } else r.run = 0;
      setMsg(up === 3 ? '그대로!' : up > 0 ? `공 ${up}개` : '더 세게', up === 3 ? `${r.run.toFixed(1)} / ${g.holdGoal}초` : '더 세게 ↑');
    } else {
      const inZ = n >= g.zone[0] && n <= g.zone[1];
      if (inZ) { r.zone += dt; r.run += dt; r.best = Math.max(r.best, r.run); } else r.run = 0;
      const pct = Math.round(clamp(r.zone / g.fillGoal, 0, 1) * 100);
      setMsg(pct >= 100 ? '가득!' : inZ ? '그대로!' : n < g.zone[0] ? '더 세게 ↑' : '약하게 ↓', `${pct}%`);
    }
    G.lowT = n < 0.08 ? G.lowT + dt : 0;
    if (G.lowT > (G.game === 'pulse' ? 1.0 : 0.6)) finishRep();
  }

  function finishRep() {
    const r = G.rep; G.rep = null; G.highT = 0; G.lowT = 0;
    if (!r || (G.game === 'pulse' ? r.count < 2 : r.t < 1.2)) { if (G.state === 'play') idleMsg(); return; } // 짧은 잡음은 무시
    const g = GAMES[G.game];
    const res = G.game === 'balls'
      ? { star: r.hold >= g.holdGoal, hold: r.hold, peakBalls: r.peakBalls, t: r.t }
      : G.game === 'hiss'
        ? { star: r.on >= goalNow(), secs: r.on, pct: Math.round(clamp(r.zone / Math.max(r.on, 0.5), 0, 1) * 100) }
        : G.game === 'pulse'
          ? { star: r.count >= goalNow(), count: r.count }
          : G.game === 'record'
            ? { star: false, secs: r.on }
            : { star: r.zone >= g.fillGoal, zone: r.zone, pct: Math.round(clamp(r.zone / Math.max(r.t - 0.5, 0.5), 0, 1) * 100), t: r.t };
    if (G.state === 'practice') {
      // 연습은 기록하지 않는다. 결과만 알려 주고 본 훈련으로.
      const ok = G.game === 'balls' ? res.peakBalls > 0 : G.game === 'hiss' ? res.secs > 2 : G.game === 'pulse' ? res.count >= 2 : res.zone > 0.5;
      setMsg(ok ? '좋아요!' : '입술을 좁혀 소리 나게', `이제 ${REPS}회 시작`);
      G.cool = 2.2; G.afterCool = startPlay;
      return;
    }
    G.reps.push(res); renderDots();
    if (navigator.vibrate) navigator.vibrate(res.star ? [40, 60, 40] : 30);
    if (G.reps.length >= repsN()) return finishGame();
    if (G.game === 'record') setMsg(`${res.secs.toFixed(1)}초`, '숨 고르기');
    else if (G.game === 'hiss') setMsg(res.star ? '⭐ 성공' : '한 번 더', `${res.secs.toFixed(1)}초 · 숨 고르기`);
    else if (G.game === 'pulse') setMsg(res.star ? '⭐ 성공' : '한 번 더', `${res.count}번 · 숨 고르기`);
    else setMsg(res.star ? '⭐ 성공' : '한 번 더', '숨 고르기');
    G.cool = isExhale() ? 3 : 1.8; G.afterCool = idleMsg;
  }

  function finishGame() {
    G.state = 'result';
    const stars = G.reps.filter((x) => x.star).length;
    if (G.game === 'hiss') {
      const bestSecs = Math.max(...G.reps.map((x) => x.secs));
      const avg = Math.round(G.reps.reduce((a, x) => a + x.pct, 0) / G.reps.length);
      const cur = rec.hiss || { bestStars: 0, bestSecs: 0, plays: 0 };
      rec.hiss = { bestStars: Math.max(cur.bestStars, stars), bestSecs: Math.max(cur.bestSecs, bestSecs), plays: cur.plays + 1 };
      setMsg(`⭐ ${stars} / ${REPS}`, `가장 길게 ${bestSecs.toFixed(1)}초 · 고르기 ${avg}%`);
    } else if (G.game === 'pulse') {
      const bestCount = Math.max(...G.reps.map((x) => x.count));
      const cur = rec.pulse || { bestStars: 0, bestCount: 0, plays: 0 };
      rec.pulse = { bestStars: Math.max(cur.bestStars, stars), bestCount: Math.max(cur.bestCount, bestCount), plays: cur.plays + 1 };
      setMsg(`⭐ ${stars} / ${REPS}`, `한 숨에 가장 많이 ${bestCount}번`);
    } else if (G.game === 'record') {
      // 날짜별로 그날 가장 긴 기록 하나만 남긴다. 평가·기준치는 보여 주지 않는다.
      const secs = Math.round(Math.max(...G.reps.map((x) => x.secs)) * 10) / 10;
      rec.record = rec.record || {};
      const list = rec.record[G.kind] = rec.record[G.kind] || [];
      const d = todayKey(), last = list[list.length - 1];
      if (last && last.d === d) last.s = Math.max(last.s, secs); else list.push({ d, s: secs });
      if (list.length > 90) list.splice(0, list.length - 90);
      setMsg(`오늘 ${KINDS[G.kind]} ${secs.toFixed(1)}초`, `내 최고 ${recBest(G.kind).toFixed(1)}초`);
      renderRecPanel();
    } else if (G.game === 'balls') {
      const bestHold = Math.max(...G.reps.map((x) => x.hold));
      const cur = rec.balls || { bestStars: 0, bestHold: 0, plays: 0 };
      rec.balls = { bestStars: Math.max(cur.bestStars, stars), bestHold: Math.max(cur.bestHold, bestHold), plays: cur.plays + 1 };
      setMsg(`⭐ ${stars} / ${REPS}`, `공 3개 최장 ${bestHold.toFixed(1)}초`);
    } else {
      const bestZone = Math.max(...G.reps.map((x) => x.zone));
      const avg = Math.round(G.reps.reduce((a, x) => a + x.pct, 0) / G.reps.length);
      const cur = rec.steady || { bestStars: 0, bestZone: 0, bestPct: 0, plays: 0 };
      rec.steady = { bestStars: Math.max(cur.bestStars, stars), bestZone: Math.max(cur.bestZone, bestZone), bestPct: Math.max(cur.bestPct, avg), plays: cur.plays + 1 };
      setMsg(`⭐ ${stars} / ${REPS}`, `안정도 ${avg}%`);
    }
    persist(); Mic.stop(); setPill('off');
    el.start.textContent = '다시 하기'; el.start.disabled = false; el.demo.hidden = false;
  }

  /* ---------- 프레임 루프 ---------- */
  function frame(now) {
    G.raf = requestAnimationFrame(frame);
    const dt = Math.min((now - G.last) / 1000, 0.1); G.last = now;

    // 1) 입력 → 정규화 세기 n (0..1)
    let rawN = 0;
    if (G.demo) {
      // 누를수록 서서히 차오름. 끊어 내쉬기는 톡톡 눌러야 해서 빠르게, 스—는 초록 칸 근처까지만.
      const top = G.game === 'hiss' ? 0.58 : 1, rate = G.game === 'pulse' ? 16 : G.pressed ? (isExhale() ? 5 : 1.8) : 5;
      G.demoN += ((G.pressed ? top : 0) - G.demoN) * (1 - Math.exp(-dt * rate));
      rawN = G.demoN;
    } else if (Mic.active()) {
      const db = Mic.read();
      G.dbS += (db - G.dbS) * (1 - Math.exp(-dt * (db > G.dbS ? 40 : G.game === 'pulse' ? 18 : 7))); // 끊어 내쉬기는 소리가 빨리 떨어져야 셀 수 있다
      if (G.state === 'calib-quiet' || G.state === 'calib-peak') {
        rawN = clamp((G.dbS + 75) / 50, 0, 1); // 보정 중에는 대략적인 소리 크기만 표시
      } else if (G.calibrated) {
        const lo = G.floor + 6, hi = Math.max(G.peak - 3, lo + 8);
        rawN = clamp((G.dbS - lo) / (hi - lo), 0, 1);
      }
    }
    G.n += (rawN - G.n) * (1 - Math.exp(-dt * 30));
    el.meter.style.width = `${(G.n * 100).toFixed(1)}%`;

    // 2) 상태
    G.t += dt;
    if (G.state === 'calib-quiet') {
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
    if (G.game === 'split') {
      const lungs = el.area.querySelector('.lungs');
      lungs.style.setProperty('--fill', G.fill.toFixed(3));
      lungs.classList.toggle('full', G.fill > 0.985);
      lungs.querySelector('.lung-pct').textContent = `${Math.round(G.fill * 100)}%`;
      el.area.querySelectorAll('.thirds i').forEach((c, i) => c.classList.toggle('on', G.fill >= (i + 1) / 3 - 0.02));
    } else if (G.game === 'balls') {
      const balls = el.area.querySelectorAll('.ball');
      balls.forEach((b, i) => {
        const target = G.state === 'calib-quiet' || G.state === 'calib-peak' ? 0 : (G.n > g.thresholds[i] ? 1 : 0);
        G.pos[i] += (target - G.pos[i]) * (1 - Math.exp(-dt * 9));
        b.style.setProperty('--y', G.pos[i].toFixed(3));
      });
    } else {
      G.ballPos += (G.n - G.ballPos) * (1 - Math.exp(-dt * (G.game === 'pulse' ? 30 : 16)));
      const ball = el.area.querySelector('.ball'); ball.style.setProperty('--y', G.ballPos.toFixed(3));
      const zn = g.zone || [0, 1], inZ = G.n >= zn[0] && G.n <= zn[1];
      const z = el.area.querySelector('.zone'); if (z) z.classList.toggle('hit', inZ);
      const lungs = el.area.querySelector('.lungs');
      if (lungs) {
        if (G.game === 'hiss') {
          // 폐: 가득 찬 데서 시작해, 소리가 이어진 시간만큼 빠진다. 숨이 끝나면 다시 찬다(다시 마시기).
          const target = G.rep ? clamp(1 - G.rep.on / goalNow(), 0, 1) : 1;
          G.fill += (target - G.fill) * (1 - Math.exp(-dt * (target >= G.fill ? 2.5 : 12)));
          lungs.classList.toggle('filling', !!G.rep && inZ);
          lungs.classList.remove('full');
        } else {
          // 폐: 초록 칸 안에 머문 시간만큼 차오르고, 숨이 끝나면 천천히 빠진다
          const target = G.rep ? clamp(G.rep.zone / g.fillGoal, 0, 1) : 0;
          G.fill += (target - G.fill) * (1 - Math.exp(-dt * (target >= G.fill ? 12 : 1.6)));
          lungs.classList.toggle('filling', !!G.rep && inZ);
          lungs.classList.toggle('full', G.fill > 0.985);
        }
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
    begin(false, practice);
  });
  el.demo.addEventListener('click', () => {
    const seen = guideOpen(), practice = seen && G.game !== 'record';
    if (seen) markSeen();
    begin(true, practice);
  });
  el.recPanel.addEventListener('click', (e) => {
    const c = e.target.closest('.rec-chip');
    if (!c || (G.state !== 'idle' && G.state !== 'result')) return; // 재는 중에는 바꾸지 않는다
    G.kind = c.dataset.kind; renderRecPanel();
  });
  const press = (v) => { G.pressed = v; };
  el.area.addEventListener('pointerdown', (e) => { if (G.demo) { e.preventDefault(); press(true); } });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => el.area.addEventListener(ev, () => press(false)));
  document.addEventListener('keydown', (e) => { if (G.demo && e.code === 'Space' && !el.game.hidden) { e.preventDefault(); press(true); } });
  document.addEventListener('keyup', (e) => { if (e.code === 'Space') press(false); });

  // 다른 탭으로 나가거나 앱이 가려지면 마이크를 즉시 끈다
  document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => { if (t.dataset.view !== 'train' && !el.game.hidden) closeGame(); }));
  document.addEventListener('visibilitychange', () => { if (document.hidden && !el.game.hidden) closeGame(); });
  window.addEventListener('pagehide', () => Mic.stop());

  renderBest();
  window.__train = { G, Mic, openGame };
})();
