import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isCasual, relevantContext } from '../supabase/functions/uon-ai-chat-v64/conversation.mjs';

test('advice that also asks about a university service is looked up', () => {
  assert.equal(isCasual('أنا متوتر، أيش تنصحني؟ وهل في مركز يساعدني في الكتابة؟'), false);
  assert.equal(isCasual('أنا متوتر من أول فصل، أيش تنصحني؟'), true);
});

test('an Arabic question finds a page through its Arabic title', () => {
  const rows = [{ type: 'معلومة رسمية', title: 'مركز مهارات الكتابة — The Writing Center', description: 'تأسس سنة 2009 لمساعدة الطلبة' }];
  assert.equal(relevantContext('هل في مركز يساعدني في الكتابة؟', rows).length, 1);
});
