import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodePage, mainContent } from '../supabase/functions/uon-ai-source-sync-v64/extract.mjs';

const page = body => `<nav>About Menu</nav><!-- End of header -->${body}<!-- end of pagewrapper --><footer>Privacy</footer>`;

test('menus and footer are dropped when the page has real content', () => {
  const out = mainContent(page(`<p>${'Library opening hours. '.repeat(12)}</p>`));
  assert.match(out, /Library opening hours/);
  assert.doesNotMatch(out, /About Menu|Privacy/);
});

test('a page with no markers or almost no body is kept whole', () => {
  for (const html of [page('<a>PDF</a>'), '<p>plain page</p>']) assert.equal(mainContent(html), html);
});

test('Arabic pages are read in the encoding they declare', () => {
  const word = new Uint8Array([0xe3, 0xdf, 0xca, 0xc8, 0xc9]); // "مكتبة" in windows-1256
  assert.equal(decodePage(word, 'text/html; charset=windows-1256'), 'مكتبة');
  const meta = new TextEncoder().encode("<meta content='text/html; charset=windows-1256'>");
  assert.match(decodePage(new Uint8Array([...meta, ...word])), /مكتبة$/);
  assert.equal(decodePage(new TextEncoder().encode('مكتبة'), 'text/html'), 'مكتبة');
});
