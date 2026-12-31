/* 설정의 '연습 알림' 줄. 실제 알림은 안드로이드 쪽(Reminder.java)이 맡고, 여기는 켜기·끄기·시각만 다룬다. */
import { registerPlugin } from '@capacitor/core';

const R = registerPlugin('SumgyeolReminder');
const pad = (n) => String(n).padStart(2, '0');

export const clock = (h, m) => `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${pad(m)}`;

// 다음 알림이 언제인지 한 줄로
export function nextText(next, now = Date.now()) {
  const n = new Date(next), t = new Date(now);
  const days = Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate()) - new Date(t.getFullYear(), t.getMonth(), t.getDate())) / 864e5);
  return `다음 알림: ${days === 0 ? '오늘' : days === 1 ? '내일' : `${n.getMonth() + 1}월 ${n.getDate()}일`} ${clock(n.getHours(), n.getMinutes())}`;
}

export const practiced = () => R.practiced().then((s) => paint(s)).catch((e) => console.warn('알림 상태를 바꾸지 못함', e));

let paint = () => {};

export async function initReminder(toast) {
  const $ = (q) => document.querySelector(q);
  const row = $('#remindRow'), sw = $('#optRemind'), note = $('#remindNote'), timeRow = $('#remindTimeRow'), time = $('#remindTime'), blocked = $('#remindBlockedRow');
  let state = null, asked = false;

  paint = (s) => {
    state = s;
    const stopped = s.on && !s.allowed; // 켜 둔 뒤 폰 설정에서 알림을 끈 경우
    sw.checked = s.on;
    time.value = `${pad(s.hour)}:${pad(s.minute)}`;
    timeRow.hidden = !s.on;
    blocked.hidden = !(stopped || (asked && !s.allowed));
    note.textContent = s.on && s.allowed ? nextText(s.next) : '하루 한 번, 연습한 날은 쉬어요';
  };
  const send = async (want) => {
    try { paint(await R.set({ on: state.on, hour: state.hour, minute: state.minute, ...want })); }
    catch (e) { paint(state); toast('알림을 바꾸지 못했어요. 다시 시도해 주세요'); }
  };

  sw.addEventListener('change', async () => {
    const want = sw.checked;
    asked = want;
    await send({ on: want });
    if (want && !state.on) toast('알림을 켜지 못했어요');
  });
  time.addEventListener('change', () => {
    const m = /^(\d{1,2}):(\d{2})/.exec(time.value);
    if (!m) { paint(state); return; } // 시각을 지우고 닫은 경우
    send({ hour: Number(m[1]), minute: Number(m[2]) });
  });
  $('#remindOpen').addEventListener('click', () => R.openSettings());
  // 폰 설정에서 돌아오거나 날이 바뀌었을 때 실제 상태를 다시 읽는다
  document.addEventListener('visibilitychange', () => { if (!document.hidden) R.get().then(paint).catch(() => {}); });

  paint(await R.get());
  row.hidden = false;
}
