// University pages wrap their content between two template comments; everything outside
// is menu and footer, which would otherwise fill most of each knowledge chunk.

export function mainContent(html) {
  const start = html.indexOf('<!-- End of header -->');
  const end = html.indexOf('<!-- end of pagewrapper -->');
  if (start < 0 || end <= start) return html;
  const body = html.slice(start, end);
  // Some pages hold only links or a PDF; keep the whole page for those.
  const words = body.replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>|&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
  return words.length >= 200 ? body : html;
}

// Many university pages are windows-1256; reading them as UTF-8 destroys the Arabic.
export function decodePage(bytes, contentType = '') {
  const head = new TextDecoder('latin1').decode(bytes.slice(0, 2048));
  const charset = /charset=["']?([\w-]+)/i.exec(contentType)?.[1] || /charset=["']?([\w-]+)/i.exec(head)?.[1] || 'utf-8';
  try { return new TextDecoder(charset).decode(bytes); }
  catch { return new TextDecoder().decode(bytes); }
}
