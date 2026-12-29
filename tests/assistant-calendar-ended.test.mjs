import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarContext, relevantContext, endedPeriodAnswer } from '../supabase/functions/uon-ai-chat-v64/conversation.mjs';

const events = [
  { title: 'فترة التسجيل الأولى لفصل الربيع', event_type: 'registration', start_date: '2026-12-13', end_date: '2026-12-17' },
  { title: 'فترة التسجيل الثانية', event_type: 'registration', start_date: '2026-08-30', end_date: '2026-09-03' },
  { title: 'الاختبارات النهائية', event_type: 'exam', start_date: '2026-12-27', end_date: '2027-01-07' },
];
const question = 'متى يبدأ التسجيل؟';

test('when every registration period is over, the latest one is given and marked ended', () => {
  const rows = calendarContext(question, events, '2026-12-29');
  assert.equal(rows.length, 1);
  assert.match(rows[0].description, /انتهت هذه الفترة/);
  assert.match(rows[0].description, /2026-12-13/);
  assert.equal(relevantContext(question, rows).length, 1);
});

test('an upcoming period is given without the ended note', () => {
  const rows = calendarContext(question, events, '2026-12-01');
  assert.equal(rows.length, 1);
  assert.doesNotMatch(rows[0].description, /انتهت/);
});

test('the ended period is answered directly, with its dates', () => {
  const ctx = relevantContext(question, calendarContext(question, events, '2026-12-29'));
  const { answer } = endedPeriodAnswer(ctx, 'ar');
  assert.match(answer, /13 ديسمبر 2026/);
  assert.match(answer, /17 ديسمبر 2026/);
  assert.match(answer, /انتهت/);
  assert.equal(endedPeriodAnswer(calendarContext(question, events, '2026-12-01'), 'ar'), null);
});
