# Contributing

This document describes the branching model, the pull request process and the checks
used in this repository. It applies to every contributor.

## Branching model

| Branch | Purpose | How it changes |
| --- | --- | --- |
| `main` | Production. Vercel deploys it to https://joo-chiat-stories-app.vercel.app. | Pull request from `dev` only. |
| `dev` | Integration. Finished work is combined and tested here. Vercel builds a preview deployment for it. | Pull requests from task branches only. |
| `feat/*`, `fix/*`, `chore/*` | One branch per task, for example `feat/onboarding` or `fix/lens-door-tap`. Short-lived: merged within a few days, then deleted. | Commits by the branch author. |

Branch names use a type prefix and a short kebab-case description:

- `feat/` new functionality
- `fix/` bug fixes
- `chore/` tooling, configuration, documentation

## Protection of `main` and `dev`

Direct pushes to `main` and `dev` are not allowed. This is enforced in three places:

1. **Local hook.** `.githooks/pre-push` rejects pushes to `main` and `dev`.
   `npm install` enables it through `scripts/setup-hooks.mjs`
   (`git config core.hooksPath .githooks`).
2. **Deployment.** `vercel.json` runs `scripts/vercel-ignore.mjs` as the Ignored Build Step.
   Production builds run only for commits created by a pull request merge, so a commit
   pushed directly to `main` is never deployed. Preview builds always run.
3. **CI.** On pushes to `main` and `dev`, the "Came from a pull request" job fails if the
   commit does not belong to a merged pull request.

Server-side branch rules (pull request required, CI passing and up to date, no force-push,
no deletion) are defined in `.github/rulesets/protect-main-dev.json`. GitHub enforces
rulesets on private repositories only with GitHub Pro or higher. Once that is available,
apply them with:

```sh
gh api -X POST repos/kohaku-1/joo-chiat-stories/rulesets --input .github/rulesets/protect-main-dev.json
```

The local hook can be bypassed in an emergency with `ALLOW_PROTECTED_PUSH=1 git push`.
The deployment and CI checks still apply.

## Workflow

```sh
# 1. Update dev
git switch dev
git pull

# 2. Create a task branch
git switch -c feat/short-name

# 3. Commit in small steps
git add -A
git commit -m "Add the language menu"

# 4. Rebase on the latest dev before pushing
git fetch origin
git rebase origin/dev        # resolve conflicts, then: git rebase --continue

# 5. Push and open a pull request into dev
git push -u origin feat/short-name
gh pr create --base dev --fill
```

## Pull requests

- Every change reaches `dev` through a pull request, including small fixes.
- One pull request per task. Smaller pull requests are reviewed faster and conflict less.
- CI (lint, self-checks, build) must pass before merging. Pull requests are tested as
  merged into their target branch.
- Each pull request gets a Vercel preview deployment. Check it on a phone before merging.
- No approval is required to merge. Request a review for larger or riskier changes.
- Merge into `dev` with **Squash and merge**. The branch is deleted automatically.
- If `dev` has moved on, use **Update branch** on the pull request or rebase locally.

### Releases

A release is a pull request from `dev` into `main`, merged with **Create a merge commit**
(not squash), so that `dev` and `main` share the same history.

## Avoiding merge conflicts

- Keep branches short-lived. Rebase on `origin/dev` at least once a day while a branch is open.
- Announce the area you are working on so overlapping work is noticed early. Areas:
  - `src/world/`, `src/lens/`, `src/ar/`: 3D street, interior, AR tracking
  - `src/screens/`, `src/components/`: screens and shared UI
  - `src/i18n/`: translations (every string in all four languages)
  - `src/content.js`: stories, spots, events
- Line endings are normalised to LF by `.gitattributes`, and `.editorconfig` sets
  indentation and encoding, so editors on Windows and macOS produce the same files.
- `git rebase --abort` returns a branch to its state before a failed rebase.

## Checks

```sh
npm run lint     # oxlint
npm run check    # all src/**/*.check.mjs self-tests
npm run build    # production build
```

CI runs the same three commands (`.github/workflows/ci.yml`).

## Claude Code and gstack

[gstack](https://github.com/garrytan/gstack) adds review, QA and shipping skills to Claude Code.
Install it once per machine (on Windows, in Git Bash):

```sh
git clone --single-branch --depth 1 https://github.com/garrytan/gstack.git ~/.claude/skills/gstack
cd ~/.claude/skills/gstack && ./setup --prefix
```

Setup installs Bun if it is missing. If it reports that `~/.local/bin` is not on `PATH`,
add it and run `./setup --prefix` again.

The `--prefix` flag names the skills `gstack-*` so they do not clash with built-in commands:

- `/gstack-review`: reviews the branch diff before a pull request is opened
- `/gstack-qa`: tests the running site in a browser
- `/gstack-ship`: runs the checks and opens the pull request. It targets the repository's
  default branch (`main`) unless a pull request already exists, so open a draft into `dev`
  first: `gh pr create --base dev --draft --fill`.

## Secrets

Never commit passwords, secret keys, or `.env.local`.
`.env.example` only contains variable names. Firebase web config is public, but service-account keys must always stay private.
