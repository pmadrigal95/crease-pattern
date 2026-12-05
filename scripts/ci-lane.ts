// Which CI lane a pull request takes (ci.yml). A pull request that only changes Precrease posts
// takes the content lane: everything that can catch a broken post (format, types, content checks,
// build, budgets, the Precrease end-to-end tests and axe on every post), without the full
// Chromium + WebKit suite, Lighthouse and the interactive essays, which take about 14 of the
// run's 16 minutes and can't break when only words change. The full suite still runs on the push
// to development and main. Prints `lane=content` or `lane=full` for $GITHUB_OUTPUT.
//
// A post counts as words only when it imports nothing: an MDX file that imports components is an
// interactive essay, and goes through the full lane.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const POST = /^src\/content\/precrease\/.+\.mdx?$/;
const IMPORTS = /^import\s/m;

/** True when every changed file is a post with no imports. `read` gives a file's text, or null if deleted. */
export const isContentOnly = (files: readonly string[], read: (file: string) => string | null): boolean =>
  files.length > 0 && files.every((file) => POST.test(file) && !IMPORTS.test(read(file) ?? ''));

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  // Set by ci.yml on pull requests only; a push always takes the full lane.
  const base = process.env.BASE_SHA;
  const files = base
    ? execFileSync('git', ['diff', '--name-only', `${base}...HEAD`], { encoding: 'utf8' })
        .split('\n')
        .filter(Boolean)
    : [];
  const lane = isContentOnly(files, (f) => (existsSync(f) ? readFileSync(f, 'utf8') : null))
    ? 'content'
    : 'full';
  console.error(`CI lane: ${lane} (${files.length} changed files)`);
  console.log(`lane=${lane}`);
}
