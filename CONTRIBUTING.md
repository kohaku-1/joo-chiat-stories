# Working on Joo Chiat Stories together

Two people push to this repo. These rules keep us from overwriting each other's work
and from breaking the live site.

## Branches

| Branch | What it is | Who changes it |
| --- | --- | --- |
| `main` | The live site (https://joo-chiat-stories-app.vercel.app). Vercel deploys every change here. | Only through a pull request from `dev`. |
| `dev` | Where finished work comes together and gets tested. Vercel gives it its own preview link. | Only through pull requests from feature branches. |
| `feat/…`, `fix/…`, `chore/…` | One branch per task, e.g. `feat/onboarding`, `fix/lens-door-tap`. Short-lived: merge it within a few days, then delete it. | Only the person working on it. |

Nobody pushes straight to `main` or `dev`. Three things back this up:

- A git hook (installed by `npm install`) stops the push on your computer.
- If a commit reaches `main` without a pull request anyway, Vercel does not deploy it
  (`vercel.json` runs `scripts/vercel-ignore.mjs`), so the live site only changes from
  merged PRs.
- CI marks such a commit with a red "Came from a pull request" check, and GitHub emails
  about the failure, so it gets noticed and moved into a PR.

GitHub can enforce the same rules on the server (PR required, CI must pass and be
up to date with the target branch, no force-push or deletion), but for a private repo
that needs GitHub Pro (free for students through GitHub Education) or a public repo.
Once either is true, turn them on with:

```sh
gh api -X POST repos/kohaku-1/joo-chiat-stories/rulesets --input .github/rulesets/protect-main-dev.json
```

## Day to day

```sh
# 1. Start from the latest dev
git switch dev
git pull

# 2. Make a branch for your task
git switch -c feat/short-name

# 3. Work, commit small steps
git add -A
git commit -m "Add the language menu"

# 4. Before you push, bring in what the other person merged meanwhile
git fetch origin
git rebase origin/dev        # fix any conflicts, then: git rebase --continue

# 5. Push your branch and open a pull request into dev
git push -u origin feat/short-name
gh pr create --base dev --fill
```

- CI (lint, self-checks, build) runs on every pull request. It must pass before merging.
- Every pull request also gets a Vercel preview link. Open it on a phone before merging.
- Merge feature PRs into `dev` with **Squash and merge**, then delete the branch.
- To release, open a PR from `dev` into `main` and merge it with **Create a merge commit**
  (not squash), so `dev` and `main` keep the same history.

## Avoiding conflicts

- Keep branches small and short. A branch that lives for a week will conflict.
- Run `git fetch` and `git rebase origin/dev` at least once a day while a branch is open.
- Say in the group chat which area you're working in. Rough ownership:
  - `src/world/`, `src/lens/`, `src/ar/`: the 3D street, interior and AR tracking
  - `src/screens/`, `src/components/`: screens and shared UI
  - `src/i18n/`: translations (add new text in all four languages)
  - `src/content.js`: stories, spots, events
- `.gitattributes` fixes line endings, so Windows and Mac don't fight over them.
- If a rebase gets messy: `git rebase --abort` puts you back where you were.

## Checks

```sh
npm run lint     # oxlint
npm run check    # every src/**/*.check.mjs self-test
npm run build    # production build
```

## Claude Code and gstack

gstack (https://github.com/garrytan/gstack) adds review and shipping skills to Claude Code.
Install it once per computer:

```sh
git clone --single-branch --depth 1 https://github.com/garrytan/gstack.git ~/.claude/skills/gstack
cd ~/.claude/skills/gstack && ./setup --prefix
```

On Windows, run that in Git Bash. Setup installs Bun if it's missing; if it says
`~/.local/bin` is not on your PATH, add it and run `./setup --prefix` again.

Useful skills (with the `gstack-` prefix, so they don't clash with Claude Code's own):

- `/gstack-review`: reviews your branch's diff before you open a PR
- `/gstack-qa`: tests the running site in a browser
- `/gstack-ship`: runs checks and opens the PR. Open a draft PR into `dev` first
  (`gh pr create --base dev --draft --fill`), so it targets `dev` and not `main`.

## Secrets

Never commit keys, passwords or `.env` files. Firebase config for the web app is public
by design, but service-account keys are not: keep those out of the repo.
