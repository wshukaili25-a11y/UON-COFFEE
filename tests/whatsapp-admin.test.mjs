import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isAdmin, parseAdminCommand, runAdminCommand, gapCode } from '../supabase/functions/uon-ai-social-webhook/admin.mjs';

test('only listed numbers are admins, and an empty list means nobody', () => {
  assert.equal(isAdmin('96890000001', '+968 9000 0001, 96890000002'), true);
  assert.equal(isAdmin('96890000003', '+968 9000 0001'), false);
  assert.equal(isAdmin('96890000001', ''), false);
  assert.equal(isAdmin('', ','), false);
});

test('commands are exact, ordinary questions fall through to the assistant', () => {
  assert.equal(parseAdminCommand('إحصائيات').name, 'stats');
  assert.equal(parseAdminCommand('الأسئلة').name, 'gaps');
  assert.deepEqual(parseAdminCommand('تجاهل a1b2c3'), { name: 'ignore', code: 'a1b2c3' });
  const a = parseAdminCommand('جواب A1B2C3 https://www.unizwa.edu.om/x\nالجواب الكامل هنا');
  assert.equal(a.code, 'a1b2c3');
  assert.equal(a.answer, 'الجواب الكامل هنا');
  assert.equal(parseAdminCommand('جواب بدون رمز').name, 'answer_help');
  assert.equal(parseAdminCommand('متى التسجيل؟'), null);
  assert.equal(parseAdminCommand('احصائيات الجامعة'), null);
});

function fakeDb(gaps) {
  const writes = [];
  const chain = (result, filters = []) => ({
    eq(k, v) { filters.push([k, v]); return chain(result, filters); },
    order() { return this; },
    limit() { return this; },
    then(resolve) { resolve(result(filters)); },
  });
  return {
    writes,
    from: (table) => ({
      select: () => chain(() => ({ data: gaps, count: gaps.length, error: null })),
      insert: async (row) => { writes.push({ table, row }); return { error: null }; },
      update: (values) => chain((filters) => { writes.push({ table, values, filters }); return { error: null }; }),
    }),
  };
}

test('an answer lands on the question named by its code, and needs an official source', async () => {
  const gaps = [{ normalized_topic: 'a', sample_question: 'س١', times_seen: 3 }, { normalized_topic: 'b', sample_question: 'س٢', times_seen: 1 }];
  const code = await gapCode('b');
  const answer = 'هذا جواب طويل بما يكفي للقبول';
  const bad = fakeDb(gaps);
  assert.match(await runAdminCommand(bad, { name: 'answer', code, url: 'https://example.com', answer }), /unizwa/);
  assert.equal(bad.writes.length, 0);
  const good = fakeDb(gaps);
  await runAdminCommand(good, { name: 'answer', code, url: 'https://unizwa.edu.om/x', answer });
  assert.equal(good.writes[0].row.title, 'س٢');
  assert.equal(good.writes[1].values.status, 'resolved');
  assert.deepEqual(good.writes[1].filters[0], ['normalized_topic', 'b']);
});

test('the webhook checks the admin list before running a command', () => {
  const src = readFileSync(new URL('../supabase/functions/uon-ai-social-webhook/index.ts', import.meta.url), 'utf8');
  assert.match(src, /channel==='whatsapp'&&isAdmin\(sender,ADMIN_NUMBERS\)\?parseAdminCommand/);
});
