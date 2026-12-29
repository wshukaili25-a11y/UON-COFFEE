import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PERSONA, learningRow } from '../supabase/functions/uon-ai-chat-v64/learning.mjs';
import { gapKnowledge, officialUrl } from '../supabase/functions/uon-ai-source-admin-v64/gaps.mjs';

test('the persona never claims to be a real graduate or employee', () => {
  assert.match(PERSONA, /not a real graduate or employee/);
  assert.match(PERSONA, /only from VERIFIED CONTEXT/);
});

test('an answer that could not be verified is stored as a gap', () => {
  for (const answer of ['ما قدرت أتأكد من الرسوم.', 'I could not verify that fee.']) {
    const row = learningRow('كم الرسوم؟', 'كم الرسوم', { answer, sources_count: 3, confidence: 0.85 }, false);
    assert.equal(row.success, false, answer);
    assert.equal(row.confidence, 0.3);
  }
});

test('sourced answers are stored as successes; ordinary chat is not stored', () => {
  assert.equal(learningRow('متى التسجيل؟', 'متي التسجيل', { answer: 'يبدأ الأحد.', sources_count: 2, confidence: 0.85 }, false).success, true);
  assert.equal(learningRow('ساعدني أكتب إيميل', 'ساعدني', { answer: 'أكيد، هذي مسودة.', sources_count: 0 }, false), null);
  assert.equal(learningRow('هلا', 'هلا', { answer: 'يا هلا', sources_count: 1 }, true), null);
});

test('a gap answer is only approved with an official university source', () => {
  const answer = 'تقدم طلب التأجيل من خلال عمادة القبول والتسجيل.';
  assert.equal(officialUrl('https://unizwa.edu.om.evil.example/x'), '');
  assert.equal(officialUrl('http://www.unizwa.edu.om/x'), '');
  assert.equal(gapKnowledge('كيف أأجل؟', answer, '', 'now').error, 'official_source_required');
  assert.equal(gapKnowledge('كيف أأجل؟', 'قصير', 'https://www.unizwa.edu.om/', 'now').error, 'answer_too_short');
  const { row } = gapKnowledge('كيف أأجل؟', answer, 'https://www.unizwa.edu.om/reg', 'now');
  assert.equal(row.verification_status, 'approved');
  assert.equal(row.official, true);
});
