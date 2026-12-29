import test from 'node:test';
import assert from 'node:assert/strict';
import { relevantContext, cardSources } from '../supabase/functions/uon-ai-chat-v64/conversation.mjs';

const row = (title, description, type = 'معلومة رسمية') => ({ type, title, description, url: 'https://example.test/' + encodeURIComponent(title), official: true });
const titles = (question, rows) => cardSources(relevantContext(question, rows)).map(x => x.title);

test('a programme that only shares "أول" is not shown beside the writing center', () => {
  const rows = [
    row('مركز مهارات الكتابة — The Writing Center', 'نساعد الطلبة في الكتابة'),
    row('بكالوريوس في التربية: معلم مجال أول', 'كلية العلوم والآداب', 'برنامج جامعي'),
  ];
  assert.deepEqual(titles('أنا متوتر من أول فصل، وهل في مركز يساعدني في الكتابة؟', rows), ['مركز مهارات الكتابة — The Writing Center']);
});

test('"الرئيسية" does not surface the university president beside the library', () => {
  const rows = [
    row('المكتبة الرئيسية — Main Library', 'خدمات المكتبة'),
    row('رئيس الجامعة', 'زار المكتبة الرئيسية واطلع على الخدمات'),
  ];
  assert.deepEqual(titles('وين المكتبة الرئيسية وأيش الخدمات اللي تقدمها؟', rows), ['المكتبة الرئيسية — Main Library']);
});

test('body-only matches still show when no title matches, and hub cards are kept', () => {
  const rows = [row('دليل الطالب', 'إجراءات الانسحاب من المقرر')];
  assert.deepEqual(titles('إجراءات الانسحاب', rows), ['دليل الطالب']);
  assert.equal(cardSources([{ title: 'UON Hub', url: '/x.html' }]).length, 1);
});
