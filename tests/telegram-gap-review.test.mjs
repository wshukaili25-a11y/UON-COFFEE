import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import vm from 'node:vm';
import { gapKnowledge, officialUrl } from '../supabase/functions/telegram-admin-v42/gaps.mjs';

test('officialUrl only accepts an https unizwa.edu.om link', () => {
  assert.equal(officialUrl('https://www.unizwa.edu.om/page?x=1'), 'https://www.unizwa.edu.om/page?x=1');
  assert.equal(officialUrl('https://unizwa.edu.om/'), 'https://unizwa.edu.om/');
  assert.equal(officialUrl('http://unizwa.edu.om/'), '');
  assert.equal(officialUrl('https://evil.example.com/unizwa.edu.om'), '');
  assert.equal(officialUrl('not a url'), '');
});

test('gapKnowledge rejects a short answer or a missing official source', () => {
  assert.equal(gapKnowledge('س', 'too short', 'https://unizwa.edu.om', '2026-01-01').error, 'answer_too_short');
  assert.equal(gapKnowledge('س', 'a perfectly long enough answer here', '', '2026-01-01').error, 'official_source_required');
  const ok = gapKnowledge('وين مبنى 20-A؟', 'يقع مبنى 20-A في الحرم المبدئي ببركة الموز.', 'https://www.unizwa.edu.om/x', '2026-01-01T00:00:00Z');
  assert.equal(ok.error, undefined);
  assert.equal(ok.row.official, true);
  assert.equal(ok.row.verification_status, 'approved');
  assert.equal(ok.row.source_url, 'https://www.unizwa.edu.om/x');
});

// A tiny chainable query stand-in: every step both carries on the chain and
// resolves it, so it works whether the real code stops after one .eq() or
// several, the same way the real Supabase client's query builder does.
function builder(exec) {
  const filters = [];
  let single = false;
  const obj = {
    eq(col, val) { filters.push([col, val]); return obj; },
    order() { return obj; },
    limit() { return obj; },
    maybeSingle() { single = true; return obj; },
    then(resolve, reject) { try { resolve(exec(filters, single)); } catch (error) { reject(error); } },
  };
  return obj;
}
const openStatus = (row, filters) => filters.every(([k, v]) => (k === 'status' ? (row.status || 'open') === v : row[k] === v));

// Drive the bot's gap-answer conversation (two free-text replies: the answer,
// then its official source) through the real handler, with a tiny fake
// Supabase client and a fake Telegram call standing in for the network.
function loadHandlers() {
  const code = readFileSync(new URL('../supabase/functions/telegram-admin-v42/index.ts', import.meta.url), 'utf8');
  const start = code.indexOf('async function clearConvo(');
  const end = code.indexOf('\nasync function forward(');
  const fn = code.slice(start, end);
  const sent = [], edited = [];
  const gaps = [
    { normalized_topic: 'وين مبني 20 a؟', sample_question: 'وين مبنى 20-A؟', times_seen: 2, negative_feedback_count: 0, last_seen_at: '2026-01-01T00:00:00Z' },
  ];
  const knowledgeRows = [];
  const conversations = new Map();
  const db = {
    from(table) {
      if (table === 'uon_ai_knowledge_gaps') return {
        select: () => builder((filters, single) => {
          const rows = gaps.filter(g => openStatus(g, filters));
          return { data: single ? (rows[0] || null) : rows };
        }),
        update: patch => builder(filters => { for (const g of gaps) if (openStatus(g, filters)) Object.assign(g, patch); return { error: null }; }),
      };
      if (table === 'uon_ai_knowledge') return { insert: row => { knowledgeRows.push(row); return Promise.resolve({ error: null }); } };
      if (table === 'telegram_conversations') return {
        delete: () => builder(filters => { for (const [, chatId] of filters) conversations.delete(chatId); return { error: null }; }),
        select: () => builder((filters, single) => {
          const chatId = filters.find(([k]) => k === 'chat_id')?.[1];
          return { data: single ? (conversations.get(chatId) || null) : [...conversations.values()] };
        }),
        upsert: row => { conversations.set(row.chat_id, { state: row.state, data: row.data }); return Promise.resolve({ error: null }); },
      };
      throw new Error(`unexpected table ${table}`);
    },
  };
  const sandbox = {
    db, gapKnowledge, officialUrl,
    tg: async (method, body) => { (method === 'editMessageText' ? edited : sent).push({ method, ...body }); return { ok: true }; },
  };
  vm.createContext(sandbox);
  vm.runInContext(stripTypeScriptTypes(fn), sandbox);
  return { sandbox, sent, edited, gaps, knowledgeRows, conversations };
}

test('answering a gap from the chat inserts an approved row and resolves it', async () => {
  const { sandbox, sent, gaps, knowledgeRows, conversations } = loadHandlers();
  await sandbox.startGapAnswer('555', 10, 0);
  assert.equal(conversations.get('555').state, 'gap_answer');
  assert.equal(conversations.get('555').data.topic, 'وين مبني 20 a؟');

  await sandbox.gapAnswerStep('555', conversations.get('555').data, 'قصير');
  assert.match(sent.at(-1).text, /قصير/);
  assert.equal(conversations.get('555').data.step, 'answer');

  await sandbox.gapAnswerStep('555', conversations.get('555').data, 'مبنى 20-A يقع في الحرم المبدئي ببركة الموز.');
  assert.equal(conversations.get('555').data.step, 'source');

  await sandbox.gapAnswerStep('555', conversations.get('555').data, 'ليس رابطًا رسميًا');
  assert.match(sent.at(-1).text, /رابط رسمي/);
  assert.equal(conversations.get('555').data.step, 'source');

  await sandbox.gapAnswerStep('555', conversations.get('555').data, 'https://www.unizwa.edu.om/mobile.php?contentid=1');
  assert.equal(knowledgeRows.length, 1);
  assert.equal(knowledgeRows[0].official, true);
  assert.equal(knowledgeRows[0].source_url, 'https://www.unizwa.edu.om/mobile.php?contentid=1');
  assert.equal(gaps[0].status, 'resolved');
  assert.equal(conversations.has('555'), false);
  assert.match(sent.at(-1).text, /تمت الإضافة/);
});

test('ignoring a gap marks it ignored without touching the knowledge table', async () => {
  const { sandbox, edited, gaps, knowledgeRows } = loadHandlers();
  await sandbox.ignoreGap('555', 10, 0);
  assert.equal(gaps[0].status, 'ignored');
  assert.equal(knowledgeRows.length, 0);
  assert.match(edited.at(-1).text, /تم تجاهل/);
});

test('a gap resolved by someone else mid-flow is reported, not answered twice', async () => {
  const { sandbox, sent, conversations, gaps, knowledgeRows } = loadHandlers();
  await sandbox.startGapAnswer('555', 10, 0);
  gaps[0].status = 'resolved';
  await sandbox.gapAnswerStep('555', conversations.get('555').data, 'مبنى 20-A يقع في الحرم المبدئي ببركة الموز.');
  await sandbox.gapAnswerStep('555', conversations.get('555').data, 'https://www.unizwa.edu.om/mobile.php?contentid=1');
  assert.match(sent.at(-1).text, /انحل أو انتجاهل/);
  assert.equal(conversations.has('555'), false);
  assert.equal(knowledgeRows.length, 0);
});

test('gapsList shows nothing-pending text once the only gap is gone', async () => {
  const { sandbox, edited, gaps } = loadHandlers();
  gaps[0].status = 'resolved';
  await sandbox.gapsList('555', 10);
  assert.match(edited.at(-1).text, /ما فيه أسئلة بدون جواب/);
});

test('the stats summary shows counts, and says unavailable when a count fails', async () => {
  const code = readFileSync(new URL('../supabase/functions/telegram-admin-v42/index.ts', import.meta.url), 'utf8');
  const fn = code.slice(code.indexOf('async function countRows('), code.indexOf('\nasync function forward('));
  const sandbox = { db: { from: table => ({ select: () => ({ eq: async () => table === 'uon_ai_knowledge' ? { count: null, error: {} } : { count: 4, error: null } }) }) } };
  vm.createContext(sandbox);
  vm.runInContext(stripTypeScriptTypes(fn), sandbox);
  const text = await sandbox.statsText();
  assert.match(text, /أسئلة بدون جواب: 4/);
  assert.match(text, /تنتظر الاعتماد: غير متاح/);
});
