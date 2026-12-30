// Admin commands sent over WhatsApp. Stateless: every command is one message.
// Only numbers listed in WHATSAPP_ADMIN_NUMBERS get here; an empty list means
// nobody is an admin. The sender number can be trusted because the webhook
// verifies Meta's signature before reading the payload.

import { gapKnowledge } from '../telegram-admin-v42/gaps.mjs';

export function isAdmin(sender, list) {
  const digits = (v) => String(v || '').replace(/\D/g, '');
  const from = digits(sender);
  return from.length >= 8 && String(list || '').split(/[,;\n]/).map(digits).includes(from);
}

// A question keeps its code while the list reorders, so a reply can never land
// on a different question than the one the admin read.
export async function gapCode(topic) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(topic))));
  return [...bytes.slice(0, 3)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

// Returns null for anything that is not a command, so admins can still chat with
// the assistant normally.
export function parseAdminCommand(text) {
  const raw = String(text || '').trim();
  const word = raw.replace(/^\//, '').replace(/[أإآ]/g, 'ا').toLowerCase();
  if (/^(?:اوامر|admin|ادارة)$/.test(word)) return { name: 'help' };
  if (/^(?:stats|احصائيات|ملخص)$/.test(word)) return { name: 'stats' };
  if (/^(?:gaps|الاسئلة|اسئلة)$/.test(word)) return { name: 'gaps' };
  const ignore = word.match(/^(?:تجاهل|ignore)\s+([0-9a-f]{6})$/);
  if (ignore) return { name: 'ignore', code: ignore[1] };
  const answer = raw.match(/^\/?(?:جواب|answer)\s+([0-9a-f]{6})\s+(https:\/\/\S+)\s+([\s\S]+)$/i);
  if (answer) return { name: 'answer', code: answer[1].toLowerCase(), url: answer[2], answer: answer[3].trim() };
  if (/^(?:جواب|answer)(?:\s|$)/.test(word)) return { name: 'answer_help' };
  return null;
}

const HELP = 'أوامر الإدارة 🛠️\n\n• احصائيات\n• اسئلة — الأسئلة اللي بدون جواب\n• جواب الرمز الرابط_الرسمي نص_الجواب\n• تجاهل الرمز';
const ANSWER_HELP = 'اكتب الجواب كذا:\nجواب a1b2c3 https://www.unizwa.edu.om/... نص الجواب (20 حرف فأكثر)';

async function openGaps(db) {
  const { data, error } = await db.from('uon_ai_knowledge_gaps').select('normalized_topic,sample_question,times_seen').eq('status', 'open').order('priority_score', { ascending: false }).limit(100);
  if (error) throw error;
  return data || [];
}

async function count(db, table, column, value) {
  const { count: n, error } = await db.from(table).select('*', { count: 'exact', head: true }).eq(column, value);
  return error ? '؟' : n || 0;
}

export async function runAdminCommand(db, command, now = new Date().toISOString()) {
  if (command.name === 'help') return HELP;
  if (command.name === 'answer_help') return ANSWER_HELP;
  if (command.name === 'stats') {
    const [gaps, pending, human] = await Promise.all([
      count(db, 'uon_ai_knowledge_gaps', 'status', 'open'),
      count(db, 'uon_ai_knowledge', 'verification_status', 'pending'),
      count(db, 'uon_ai_conversations', 'status', 'human'),
    ]);
    return `📈 ملخص سريع\n\n🧠 أسئلة بدون جواب: ${gaps}\n🕓 معلومات تنتظر الاعتماد: ${pending}\n🙋 طلاب ينتظرون رد بشري: ${human}`;
  }
  const gaps = await openGaps(db);
  if (command.name === 'gaps') {
    if (!gaps.length) return 'ما فيه أسئلة بدون جواب حاليًا ✅';
    const lines = await Promise.all(gaps.slice(0, 8).map(async (g) => `${await gapCode(g.normalized_topic)} — ${String(g.sample_question).slice(0, 120)} (×${g.times_seen})`));
    return `أسئلة بدون جواب:\n\n${lines.join('\n\n')}\n\n${ANSWER_HELP}`;
  }
  let gap = null;
  for (const g of gaps) if (await gapCode(g.normalized_topic) === command.code) { gap = g; break; }
  if (!gap) return 'ما لقيت سؤال مفتوح بهذا الرمز. أرسل: اسئلة';
  const close = async (values) => {
    const { error } = await db.from('uon_ai_knowledge_gaps').update({ ...values, updated_at: now }).eq('normalized_topic', gap.normalized_topic).eq('status', 'open');
    if (error) throw error;
  };
  if (command.name === 'ignore') {
    await close({ status: 'ignored' });
    return `تم تجاهل: ${String(gap.sample_question).slice(0, 120)}`;
  }
  const k = gapKnowledge(gap.sample_question, command.answer, command.url, now);
  if (k.error === 'answer_too_short') return 'الجواب قصير، لازم 20 حرف فأكثر.';
  if (k.error) return 'الرابط لازم يكون رسمي من unizwa.edu.om ويبدأ بـ https.';
  const { error } = await db.from('uon_ai_knowledge').insert(k.row);
  if (error) throw error;
  await close({ status: 'resolved', resolved_at: now, resolution_reason: 'answered via whatsapp' });
  return `تمت الإضافة ✅ وصار الجواب متاح للمساعد.\n\n❓ ${gap.sample_question}`;
}
