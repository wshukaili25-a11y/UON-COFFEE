import { readdir, rm } from 'node:fs/promises';

// Runs last in the Vercel build: these folders are needed by the checks above but must not be served.
if (process.env.VERCEL) {
  const notes = (await readdir('.')).filter(name => name.endsWith('.md'));
  for (const path of ['supabase', 'tests', 'docs', 'scripts', ...notes]) await rm(path, { recursive: true, force: true });
}
