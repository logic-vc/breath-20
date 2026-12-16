/* ==========================================================================
   숨결 — transfer-ui.js
   설정 화면의 내보내기·가져오기. 앱(Capacitor)에서는 window.SUMGYEOL_APP 이 있어
   파일 저장은 공유 창으로, '이전 앱 기록'은 옛 주소(move.html)를 거쳐 받는다.
   ========================================================================== */
(() => {
  'use strict';
  const T = window.SumgyeolTransfer, APP = window.SUMGYEOL_APP || null;
  const $ = (s) => document.querySelector(s);
  const toast = (m) => window.__sumgyeol.toast(m);
  const fileName = () => { const d = new Date(); return `sumgyeol-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`; };

  async function exportAll() {
    const text = JSON.stringify(T.collect(), null, 2);
    if (APP) {
      try { await APP.saveFile(fileName(), text); } catch (e) { toast('내보내지 못했어요. 다시 시도해 주세요'); }
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = fileName();
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast('기록을 내보냈어요');
  }

  // 글자 → 확인 → 합치기 → 새로 열기. 확인 없이 합치지 않는다
  async function importText(text) {
    let p;
    try { p = T.parse(text); } catch (e) { toast(e.message); return false; }
    const s = T.summary(p);
    if (s.empty) { toast('가져올 기록이 없어요'); return false; }
    const what = [s.days ? `호흡 기록 ${s.days}일` : '', s.games ? `훈련 기록 ${s.games}가지` : ''].filter(Boolean).join(', ');
    const note = p.old ? '\n(예전 방식 파일이라 훈련 최고 기록은 들어 있지 않아요)' : '';
    if (!window.confirm(`이 기록을 가져올까요?\n${what}\n\n지금 있는 기록은 지워지지 않고 합쳐져요.${note}`)) return false;
    try { T.apply(p); } catch (e) { toast(e.message); return false; }
    if (APP) await APP.flush();
    try { sessionStorage.setItem('sumgyeol.imported', what); } catch (e) { /* noop */ }
    location.reload();
    return true;
  }

  $('#exportBtn').addEventListener('click', exportAll);
  const file = $('#importFile');
  $('#importBtn').addEventListener('click', () => { file.value = ''; file.click(); });
  file.addEventListener('change', async () => {
    const f = file.files && file.files[0]; if (!f) return;
    if (f.size > 5e6) { toast('숨결 기록 파일이 아니에요'); return; }
    importText(await f.text());
  });

  if (APP) {
    $('#moveRow').hidden = false;
    $('#moveBtn').addEventListener('click', () => APP.openMove());
    const first = $('#onboardMove'); // 새 앱을 처음 열었을 때의 안내
    first.hidden = false;
    first.addEventListener('click', () => APP.openMove());
    APP.onImport(importText);
  }

  try {
    const done = sessionStorage.getItem('sumgyeol.imported');
    if (done) { sessionStorage.removeItem('sumgyeol.imported'); setTimeout(() => toast(`기록을 가져왔어요 (${done})`), 600); }
  } catch (e) { /* noop */ }
})();
