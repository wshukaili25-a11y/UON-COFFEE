// Turns an admin's reviewed answer to a knowledge gap into an approved knowledge row.
// Kept in sync with supabase/functions/uon-ai-source-admin-v64/gaps.mjs so the
// Telegram bot and the admin web page apply the same rule: an answer only
// counts once it names its official unizwa.edu.om source.

export function officialUrl(value) {
  try {
    const url = new URL(String(value || '').trim());
    const host = url.hostname.toLowerCase();
    return url.protocol === 'https:' && (host === 'unizwa.edu.om' || host.endsWith('.unizwa.edu.om')) ? url.href : '';
  } catch {
    return '';
  }
}

// The chat only reads official, approved rows, so an answer needs an official source.
export function gapKnowledge(question, answer, sourceUrl, now) {
  const content = String(answer || '').trim();
  const url = officialUrl(sourceUrl);
  if (content.length < 20) return { error: 'answer_too_short' };
  if (!url) return { error: 'official_source_required' };
  return {
    row: {
      title: String(question || '').trim().slice(0, 220),
      content: content.slice(0, 1500),
      category: 'admin_answer',
      source_url: url,
      source_title: 'مراجعة إدارة UON Hub',
      source_provider: 'admin_gap',
      official: true,
      active: true,
      verification_status: 'approved',
      confidence: 0.9,
      last_verified_at: now,
      updated_at: now,
    },
  };
}
