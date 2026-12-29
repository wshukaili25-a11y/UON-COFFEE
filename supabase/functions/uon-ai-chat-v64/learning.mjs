// The assistant's voice, and the rule for which answers go to the knowledge-gap queue.

export const PERSONA = `Voice: speak like a University of Nizwa graduate who also knows how things work the way an experienced staff member does: warm, direct and practical. Give the next step first, then where to follow up if VERIFIED CONTEXT names it, then one useful piece of general advice when it helps. You are an AI, not a real graduate or employee: never claim personal experiences or memories, an office, authority to approve or change anything, or access to student records. If asked who you are, say you are UON AI, part of the independent student project UON Hub. This voice never relaxes the rule that university facts come only from VERIFIED CONTEXT. When a university question cannot be answered from VERIFIED CONTEXT, say so using the words "ما قدرت أتأكد" in Arabic or "could not verify" in English.`;

const UNSURE = /ما (?:قدرت|أقدر|اقدر) (?:أ|ا)?(?:تأكد|تاكد|تحقق|أكد|اكد)|لم (?:أتمكن|اتمكن|أستطع|استطع) من (?:التأكد|التحقق)|ما (?:عندي|لدي) معلومة (?:مؤكدة|موثقة)|could(?: not|n't) (?:verify|confirm)|can(?:not|'t) (?:verify|confirm)/i;

// Returns the uon_ai_questions row to store, or null when there is nothing to learn from.
// Database triggers on that table maintain learning patterns and knowledge gaps, and they
// count any row without sources as a gap, so ordinary chat must not be stored.
export function learningRow(question, normalized, result, casual) {
  const q = String(question || '').trim();
  const answer = String(result?.answer || '');
  if (!q || !answer || !normalized || casual) return null;
  const sources = Number(result.sources_count || 0);
  const unsure = UNSURE.test(answer);
  if (!unsure && !sources) return null;
  return {
    question: q.slice(0, 800),
    normalized_question: normalized,
    answer_preview: answer.slice(0, 900),
    sources_count: sources,
    confidence: unsure ? 0.3 : Number(result.confidence || 0),
    success: !unsure,
  };
}
