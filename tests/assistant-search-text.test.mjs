import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { searchText } from '../supabase/functions/uon-ai-chat-v64/conversation.mjs';

test('Arabic punctuation does not stick to the searched words', () => {
  assert.equal(searchText('وين المكتبة؟'), 'وين المكتبة');
  assert.equal(searchText('المكتبة، القبول؛ 20-A؟').split(/\s+/).join(' '), 'المكتبة القبول 20-A');
  assert.equal(searchText('مُقرَّر ١٢٣'), 'مُقرَّر ١٢٣');
});

test('the database search receives the cleaned question', () => {
  const code = readFileSync(new URL('../supabase/functions/uon-ai-chat-v64/index.ts', import.meta.url), 'utf8');
  assert.match(code, /uon_ai_search_fast',\{p_question:searchText\(q\),/);
});
