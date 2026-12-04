// Vercel "Ignored Build Step" (see vercel.json). Exit 1 = build, exit 0 = skip.
// The live site only updates from pull-request merges into main: a commit pushed
// straight to main (by accident) is not deployed. Preview builds always run.
// GitHub can't enforce this on a private repo without GitHub Pro, so Vercel does.
const env = process.env.VERCEL_ENV;
const msg = process.env.VERCEL_GIT_COMMIT_MESSAGE || '';

if (env !== 'production') process.exit(1); // previews (and unknown) always build
// Squash merges end the title with "(#12)"; merge commits start "Merge pull request #12".
if (/\(#\d+\)/.test(msg) || /Merge pull request #\d+/.test(msg)) process.exit(1);

console.log('Skipping the production build: this commit on main did not come from a pull request.');
console.log('Merge it through a PR from dev instead (see CONTRIBUTING.md).');
process.exit(0);
