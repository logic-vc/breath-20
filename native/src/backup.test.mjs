import test from 'node:test';
import assert from 'node:assert/strict';
import { createBackup } from './backup.js';

const K = 'rec';
class Web { constructor(o = {}) { this.m = new Map(Object.entries(o)); } getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } }
const { setItem, removeItem } = { setItem(k, v) { this.m.set(k, String(v)); }, removeItem(k) { this.m.delete(k); } };
const make = (web = {}, copy = {}) => {
  class W extends Web {} // 시험마다 새 원형(mirror 가 원형을 바꾸므로)
  Object.assign(W.prototype, { setItem, removeItem });
  const w = new W(web), c = new Map(Object.entries(copy));
  const prefs = { get: async ({ key }) => ({ value: c.has(key) ? c.get(key) : null }), set: async ({ key, value }) => { c.set(key, value); }, remove: async ({ key }) => { c.delete(key); } };
  return { w, c, b: createBackup(w, prefs, [K]) };
};
const after = async (web, copy) => { const x = make(web, copy); await x.b.restore(); return [x.w.getItem(K), x.c.get(K) ?? null]; };

test('저장 직후 꺼져 웹이 낡음: 사본이 이긴다', async () => assert.deepEqual(await after({ [K]: 'old', 'rec.at': '1' }, { [K]: 'new', 'rec.at': '2' }), ['new', 'new']));
test('사본 저장이 실패해 사본이 낡음: 웹이 이긴다', async () => assert.deepEqual(await after({ [K]: 'new', 'rec.at': '2' }, { [K]: 'old', 'rec.at': '1' }), ['new', 'new']));
test('사본 값만 적히고 순번이 못 적힘: 사본이 이긴다', async () => assert.deepEqual(await after({ [K]: 'old', 'rec.at': '1' }, { [K]: 'new', 'rec.at': '1' }), ['new', 'new']));
test('1.1.0 에서 업데이트(순번 없음, 값 다름): 사본이 이긴다', async () => assert.deepEqual(await after({ [K]: 'old' }, { [K]: 'new' }), ['new', 'new']));
test('웹 저장소가 비었음: 사본으로 되살린다', async () => assert.deepEqual(await after({}, { [K]: 'x', 'rec.at': '5' }), ['x', 'x']));
test('사본이 비었음: 웹 값을 사본에 적는다', async () => assert.deepEqual(await after({ [K]: 'x' }, {}), ['x', 'x']));
test('둘 다 비었음', async () => assert.deepEqual(await after({}, {}), [null, null]));
test('지운 기록은 낡은 웹 값으로 되살아나지 않는다', async () => assert.deepEqual(await after({ [K]: 'old', 'rec.at': '1' }, { 'rec.at': '2' }), [null, null]));
test('쓰기·지우기가 양쪽에 같은 순번으로 남고, 시계가 뒤로 가도 순번은 커진다', async () => {
  const future = Date.now() + 1e9;
  const { w, c, b } = make({ [K]: 'a', 'rec.at': String(future) }, { [K]: 'a', 'rec.at': String(future) });
  await b.restore(); b.mirror();
  w.setItem(K, 'b'); w.setItem('other', '1'); await b.flush();
  assert.equal(c.get(K), 'b'); assert.equal(c.get('rec.at'), String(future + 1)); assert.equal(w.getItem('rec.at'), String(future + 1));
  assert.equal(c.has('other'), false);
  w.removeItem(K); await b.flush();
  assert.equal(c.has(K), false); assert.equal(c.get('rec.at'), String(future + 2));
});
test('늦게 끝난 되살리기는 쓰고 있는 기록을 건드리지 않는다', async () => {
  const { w, b } = make({ [K]: 'now', 'rec.at': '1' }, { [K]: 'late', 'rec.at': '2' });
  await b.restore(() => true); assert.equal(w.getItem(K), 'now');
});
