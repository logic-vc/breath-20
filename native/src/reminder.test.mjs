import test from 'node:test';
import assert from 'node:assert/strict';
import { clock, nextText } from './reminder.js';

const at = (...a) => new Date(...a).getTime();
test('시각 표시', () => assert.deepEqual([clock(0, 5), clock(9, 0), clock(12, 0), clock(20, 30)], ['오전 12:05', '오전 9:00', '오후 12:00', '오후 8:30']));
test('다음 알림: 오늘', () => assert.equal(nextText(at(2027, 0, 5, 20, 0), at(2027, 0, 5, 9, 0)), '다음 알림: 오늘 오후 8:00'));
test('다음 알림: 내일(해 넘김)', () => assert.equal(nextText(at(2027, 0, 1, 7, 30), at(2026, 11, 31, 23, 59)), '다음 알림: 내일 오전 7:30'));
