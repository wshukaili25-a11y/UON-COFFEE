import test from 'node:test';
import assert from 'node:assert/strict';
import {directCalendarAnswer} from '../supabase/functions/uon-ai-chat-v64/conversation.mjs';
const e=(title,event_type,start_date,end_date=start_date)=>({title,event_type,start_date,end_date});
const events=[
 e('الاختبارات النهائية','exam','2026-12-27','2027-01-07'),
 e('فترة التسجيل الثانية لفصل الربيع','registration','2027-01-17','2027-01-21'),
 e('بداية الدراسة لفصل الربيع','study','2027-01-24'),
 e('آخر يوم للحذف والإضافة لفصل الربيع','registration','2027-01-28'),
 e('الاختبار الأول لفصل الربيع – الأسبوع الأول','exam','2027-02-28','2027-03-04'),
 e('إجازة الربيع (عيد الفطر)','other','2027-03-07','2027-03-11'),
 e('الاختبارات النهائية لفصل الربيع','exam','2027-05-16','2027-06-03'),
];
const ask=(q,today='2027-01-02')=>directCalendarAnswer(q,events,'ar',today);
test('date questions are answered from the matching calendar rows',()=>{
 for(const q of ['متى بداية فصل الربيع','متى تبدأ الدراسة؟','متى يبدأ الفصل القادم','When do spring classes start?'])assert.match(ask(q),/24/,q);
 assert.match(ask('متى التسجيل للفصل القادم؟'),/17/);
 assert.match(ask('متى آخر يوم للحذف والإضافة'),/28/);
 assert.match(ask('متى إجازة العيد'),/عيد الفطر/);
 assert.match(ask('متى الاختبارات النهائية؟'),/2026/);
 assert.doesNotMatch(ask('متى اختبارات فصل الربيع النهائية'),/2026/);
 assert.match(ask('متى الاختبار الأول'),/فبراير/);
});
test('other questions are left to the normal route',()=>{
 for(const q of ['كيف أحجز في مركز أنجز؟','متى اختبار ENGL150','متى تفتح المكتبة','متى كان التسجيل الماضي','وين المكتبة'])assert.equal(ask(q),null,q);
 assert.equal(ask('متى بداية فصل الربيع','2027-06-10'),null);
});
