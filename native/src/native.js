/* ==========================================================================
   숨결 앱(Capacitor) 전용 시작 코드. 웹에는 들어가지 않는다.
   1) 앱 전용 저장소(Preferences)에 기록 사본을 두고, 웹 저장소가 비면 되살린다
   2) 화면 꺼짐 방지·뒤로 가기·파일 공유·이전 앱 기록 받기를 잇는다
   3) 준비가 끝나면 웹 화면 코드(app.js 등)를 차례로 불러온다
   ========================================================================== */
import { registerPlugin } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Preferences } from '@capacitor/preferences';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

const Device = registerPlugin('SumgyeolDevice');
const KEYS = ['sumgyeol.v1', 'sumgyeol.train.v1', 'sumgyeol.tip.n'];
const TOKEN_KEY = 'sumgyeol.move'; // 이전 앱 기록을 받을 때 쓰는 일회용 번호
const TOKEN_MS = 30 * 60 * 1000;
const MOVE_URL = __MOVE_URL__;

/* ---------- 기록 사본 ---------- */
let queue = Promise.resolve();
const later = (job) => { queue = queue.then(job).catch((e) => console.warn('기록 사본 저장 실패', e)); return queue; };
async function restore() {
  for (const key of KEYS) {
    const { value } = await Preferences.get({ key });
    const here = localStorage.getItem(key);
    if (here == null && value != null) localStorage.setItem(key, value);
    else if (here != null && here !== value) await Preferences.set({ key, value: here });
  }
}
function mirror() {
  const set = Storage.prototype.setItem, del = Storage.prototype.removeItem;
  Storage.prototype.setItem = function (key, value) {
    set.call(this, key, value);
    if (this === localStorage && KEYS.includes(key)) later(() => Preferences.set({ key, value: String(value) }));
  };
  Storage.prototype.removeItem = function (key) {
    del.call(this, key);
    if (this === localStorage && KEYS.includes(key)) later(() => Preferences.remove({ key }));
  };
}

/* ---------- 화면 꺼짐 방지: 웹 코드가 쓰는 navigator.wakeLock 모양 그대로 ---------- */
let locks = 0;
const keepAwake = () => Device.keepAwake({ on: locks > 0 });
Object.defineProperty(navigator, 'wakeLock', {
  configurable: true,
  value: {
    async request() {
      locks += 1; await keepAwake();
      let on = true;
      return { async release() { if (!on) return; on = false; locks -= 1; await keepAwake(); } };
    },
  },
});

/* ---------- 이전 앱 기록 받기 ---------- */
let onImport = null, waiting = null;
async function openMove() {
  const n = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
  await Preferences.set({ key: TOKEN_KEY, value: JSON.stringify({ n, at: Date.now() }) });
  const { id } = await App.getInfo();
  await Device.openBrowser({ url: `${MOVE_URL}?n=${n}${id.endsWith('.test') ? '&a=test' : ''}` });
}
// 앱이 직접 '옮기기'를 누른 뒤 30분 안에, 같은 번호로 돌아온 것만 한 번 받는다
async function receive(url) {
  let u; try { u = new URL(url); } catch (e) { return; }
  const { id } = await App.getInfo();
  if (u.protocol !== `${id}:`) return;
  const q = new URLSearchParams(u.search);
  const { value } = await Preferences.get({ key: TOKEN_KEY });
  const want = value ? JSON.parse(value) : null;
  if (!want || q.get('n') !== want.n || Date.now() - want.at > TOKEN_MS) { if (want) window.__sumgyeol?.toast('옮기기 버튼을 다시 눌러 주세요'); return; }
  await Preferences.remove({ key: TOKEN_KEY });
  let text;
  try { text = window.SumgyeolTransfer.decode(q.get('d') || ''); } catch (e) { text = ''; }
  if (onImport) onImport(text); else waiting = text;
}

/* ---------- 파일 내보내기: 공유 창에서 '내 파일'·드라이브 등을 고른다 ---------- */
async function saveFile(name, text) {
  const { uri } = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
  try { await Share.share({ title: '숨결 기록', files: [uri], dialogTitle: '기록 파일 저장' }); }
  catch (e) { if (!/cancel/i.test(String(e && e.message))) throw e; } // 공유 창을 그냥 닫은 것은 오류가 아니다
}

/* ---------- 뒤로 가기 ---------- */
function goBack() {
  const s = window.__sumgyeol, $ = (q) => document.querySelector(q);
  const sheet = s.Sheets.current();
  if (sheet) {
    if (sheet.id === 'checkinSheet') $('#checkinSkip').click();
    else if (sheet.id === 'summarySheet') $('#summaryDone').click();
    else App.minimizeApp();
    return;
  }
  if (s.S.mode !== 'idle') { s.stop(); return; }          // 호흡 중: 멈춤
  if (!$('#trainGame').hidden) { $('#gameBack').click(); return; } // 훈련 화면: 목록으로
  if ($('#view-breathe').hidden) { s.showView('breathe'); return; }
  App.minimizeApp();
}

const load = (src) => new Promise((ok, no) => { const el = document.createElement('script'); el.src = src; el.onload = ok; el.onerror = () => no(new Error(src)); document.body.appendChild(el); });

(async () => {
  try { await Promise.race([restore(), new Promise((_, no) => setTimeout(() => no(new Error('시간 초과')), 3000))]); }
  catch (e) { console.warn('기록 사본을 읽지 못함', e); }
  mirror();
  window.SUMGYEOL_APP = {
    saveFile, openMove,
    flush: () => queue,
    onImport(fn) { onImport = fn; if (waiting != null) { const t = waiting; waiting = null; fn(t); } },
  };
  for (const src of ['tide.js', 'app.js', 'training.js', 'transfer.js', 'transfer-ui.js']) await load(src);

  const info = await App.getInfo();
  const ver = document.querySelector('.version');
  if (ver) ver.append(` · 앱 ${info.version} (${info.build})`);
  document.addEventListener('click', (e) => { // 새 창 링크는 앱 안이 아니라 브라우저로
    const a = e.target.closest('a[target="_blank"]'); if (!a) return;
    e.preventDefault(); Device.openBrowser({ url: new URL(a.getAttribute('href'), 'https://logic-vc.github.io/breath-20/').href });
  });
  App.addListener('backButton', goBack);
  App.addListener('appUrlOpen', ({ url }) => receive(url));
  const first = await App.getLaunchUrl();
  if (first && first.url) receive(first.url);
})();
