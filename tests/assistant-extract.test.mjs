import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mainContent } from '../supabase/functions/uon-ai-source-sync-v64/extract.mjs';

const page = body => `<nav>About Menu</nav><!-- End of header -->${body}<!-- end of pagewrapper --><footer>Privacy</footer>`;

test('menus and footer are dropped when the page has real content', () => {
  const out = mainContent(page(`<p>${'Library opening hours. '.repeat(12)}</p>`));
  assert.match(out, /Library opening hours/);
  assert.doesNotMatch(out, /About Menu|Privacy/);
});

test('a page with no markers or almost no body is kept whole', () => {
  for (const html of [page('<a>PDF</a>'), '<p>plain page</p>']) assert.equal(mainContent(html), html);
});
