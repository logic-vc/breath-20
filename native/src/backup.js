/* 기록 사본: 웹 저장소에 쓸 때마다 앱 전용 저장소(Preferences)에도 쓰고, 켤 때 더 새로운 쪽으로 맞춘다.
   웹 저장소는 디스크에 늦게 적혀서, 저장 직후 앱이 꺼지면 낡은 값으로 돌아가 있을 수 있다.
   그래서 값마다 저장 순번(키 + '.at')을 양쪽에 함께 남긴다. */
const AT = '.at';

// 어느 쪽이 맞는가. 순번이 같거나 없으면(순번이 없던 앱 1.1.0의 기록 포함) 먼저 디스크에 적히는 사본을 믿는다
export function pick(web, copy) {
  if (web.at !== copy.at) return web.at > copy.at ? 'web' : 'copy';
  return copy.value != null ? 'copy' : 'web';
}

export function createBackup(web, prefs, keys) {
  const proto = Object.getPrototypeOf(web), set = proto.setItem, del = proto.removeItem;
  const put = (key, value) => (value == null ? del.call(web, key) : set.call(web, key, value));
  const putCopy = (key, value) => (value == null ? prefs.remove({ key }) : prefs.set({ key, value }));
  const last = {};
  let queue = Promise.resolve();
  const later = (job) => { queue = queue.then(job).catch((e) => console.warn('기록 사본 저장 실패', e)); };

  // expired(): 너무 늦어 화면이 먼저 켜졌으면 true. 쓰고 있는 기록을 건드리지 않는다
  async function restore(expired = () => false) {
    const read = async (key) => (await prefs.get({ key })).value;
    for (const key of keys) {
      const copy = { value: await read(key), at: Number(await read(key + AT)) || 0 };
      if (expired()) return;
      const here = { value: web.getItem(key), at: Number(web.getItem(key + AT)) || 0 };
      const at = Math.max(here.at, copy.at);
      last[key] = at;
      if (here.value === copy.value && here.at === copy.at) continue;
      if (pick(here, copy) === 'copy') put(key, copy.value);
      else await putCopy(key, here.value);
      if (at) { put(key + AT, String(at)); await putCopy(key + AT, String(at)); }
    }
  }

  function mirror() {
    const record = (key, value) => {
      // 폰 시계를 뒤로 돌려도 순번은 늘 커진다
      const at = String(last[key] = Math.max(Date.now(), (last[key] || Number(web.getItem(key + AT)) || 0) + 1));
      later(async () => { await putCopy(key, value); await putCopy(key + AT, at); });
      try { put(key + AT, at); } catch (e) { /* 웹 저장소가 꽉 차도 사본에는 남는다 */ }
    };
    proto.setItem = function (key, value) {
      set.call(this, key, value);
      if (this === web && keys.includes(key)) record(key, String(value));
    };
    proto.removeItem = function (key) {
      del.call(this, key);
      if (this === web && keys.includes(key)) record(key, null);
    };
  }
  return { restore, mirror, flush: () => queue };
}
