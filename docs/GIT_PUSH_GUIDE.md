# Pushing StayDirect to Git (from VS Code)

This repository is a normal local git repository. The current branch is **`feature/staydirect-v9`**, created from the v8 baseline commit `799dcd5` (tagged **`v8.0.0-baseline`**); the earlier release is still tagged **`v1.0.0-assessment`**. **No remote is configured yet** (`git remote -v` is empty), so nothing has been pushed and no final assessment tag has been created — these steps use **Gitee**, with GitHub noted where it differs.

> Everything that belongs in the project is committed in the v9 commit `StayDirect v9 - Technical completion and academic readiness`:
> source, docs, `client/public/stays/` (28 photos), `docs/screenshots/`, `docs/screenshots-v9/` (26 PNG + 1 PDF + `manifest.json`), `docs/test-results/e2e-results.json`, `e2e/`, `README.md`, `PROGRESS.md`, `docs/*.md`.
> `node_modules/`, `client/dist/`, `server/data/*.db*`, `SD/`, `exports/` and `docs/final-screenshots/` are git-ignored (the first two are recreated by `npm run setup` / `npm run build`; the database by `npm run reset`).

---

## 0. Check what will be pushed

Open the VS Code terminal in the project folder (`staydirect/`):

```bash
git status
git log --oneline -5
git branch --show-current      # feature/staydirect-v9
```

You should see `StayDirect v9 - Technical completion and academic readiness` at the top and a clean working tree. If `git status` shows modified files (for example because you edited something in VS Code), commit them first (step 1).

---

## 1. Commit in VS Code (only if there are uncommitted changes)

### Option A — Source Control panel (no commands)

1. Click the **Source Control** icon in the left activity bar (`Ctrl+Shift+G` / `Cmd+Shift+G`).
2. Review the listed files.
3. Click **+** next to **Changes** to stage all of them.
4. Type a message and click **✓ Commit**.

### Option B — terminal

```bash
git add -A
git commit -m "Short description of the change"
```

---

## 2. Create an empty repository on your Git host

### Gitee

1. Sign in at <https://gitee.com> → **+** (top right) → **New repository**.
2. Owner: your account; Repository name: `staydirect` (or your preferred name).
3. Visibility: **Public** (or Private if your assessor has access).
4. **Do not** initialise it with a README / .gitignore / licence (keep it empty so the first push is clean).
5. Click **Create**.

Copy the HTTPS URL shown, e.g. `https://gitee.com/<your-name>/staydirect.git` (the placeholder is yours to replace — no URL is invented in this repository).

### GitHub (if you prefer)

Same flow at <https://github.com/new>; the URL looks like `https://github.com/<your-name>/staydirect.git`.

---

## 3. Add the remote and push

```bash
# inside staydirect/
git remote add origin https://gitee.com/<your-name>/staydirect.git

# if a remote named origin already exists, point it at the new repo instead:
# git remote set-url origin https://gitee.com/<your-name>/staydirect.git

# push the working branch and the main branch (main is still at the v8 baseline)
git push -u origin feature/staydirect-v9
git push origin main

# tags: the v8 baseline and the old v1 tag (optional)
git push origin v8.0.0-baseline v1.0.0-assessment
```

- When Git asks for credentials: Gitee uses your account **username** and a **personal access token** as the password (Gitee → Settings → Personal access tokens, or the prompt in VS Code / Git Credential Manager). GitHub uses a personal access token (or the browser sign-in VS Code offers).
- **If you want `main` to carry v9** (so the repository home page shows the latest code), merge the branch first and then push `main`:
  ```bash
  git checkout main
  git merge --ff-only feature/staydirect-v9
  git push -u origin main
  ```
  (`--ff-only` keeps a straight history; it succeeds because `feature/staydirect-v9` is a direct descendant of `main`.)
- **SSH instead of HTTPS:** `git remote add origin git@gitee.com:<your-name>/staydirect.git` after adding your SSH public key to Gitee.

### Push from VS Code instead

After `git remote add origin ...`, open **Source Control → … → Push** (or **Publish Branch**). VS Code will prompt for credentials on the first push.

### Tagging the assessed version (do this yourself, after the push)

No final tag has been created. When you are ready:

```bash
git tag -a v9.0.0-assessment -m "StayDirect v9 - assessed version"
git push origin v9.0.0-assessment
```

---

## 4. Verify

```bash
git remote -v                              # origin → your Gitee URL
git status                                 # "Your branch is up to date with 'origin/feature/staydirect-v9'"
git ls-remote --heads --tags origin        # lists the pushed branches and tags
```

Refresh the Gitee page: you should see the full project — `client/`, `server/`, `e2e/`, `docs/`, `README.md`, `PROGRESS.md` — with the README rendered on the repository home page and the screenshots visible.

---

## 5. If the push is rejected

| Message | Fix |
| --- | --- |
| `remote contains work that you do not have locally` | The remote was created with a README. Either create an empty repo, or run `git pull --rebase origin feature/staydirect-v9` then push again. |
| `Authentication failed` | Use a personal access token as the password, or re-run `git config --global credential.helper` / sign in through VS Code. |
| `Permission denied (publickey)` | You used an SSH URL without a registered key — add the key to Gitee or switch the remote to HTTPS. |
| `src refspec ... does not match any` | Check `git branch --show-current`; the branch is `feature/staydirect-v9` and `main`. |
| Large-file warning (> 50 MB) | Not applicable: the largest files are screenshots (~1.7 MB) and photos (~0.5 MB). |
| Gitee reports files that look like secrets | Nothing sensitive is committed: `.env` files, `server/data/*.db*` and `node_modules` are ignored; the demo passwords in docs are seeded test accounts only. |

---

## 6. After pushing — running the project from a fresh clone

```bash
git clone -b feature/staydirect-v9 https://gitee.com/<your-name>/staydirect.git
cd staydirect
npm run setup     # installs server + client, creates & seeds server/data/staydirect.db
npm run build     # builds client/dist
npm start         # http://localhost:4000
npm test --prefix server   # 42 tests
```

Demo accounts are listed on the sign-in page (Admin `admin@staydirect.local / Admin123!`, Abode host `maria@homes.test / Partner123!`, Inn partner `hotel@staydirect.test / Partner123!`, guests `alex@guest.test` and `priya@guest.test / Guest123!`). Browser journeys: `cd e2e && npm install && npm test` (after `npm run build`). Reset data: `npm run reset`. More detail: `README.md`, `docs/DEMO_GUIDE.md`, `docs/TEST_REPORT.md`.

---

## 7. What is in the repository

```
staydirect/
├── README.md                     # overview, features, API reference, schema, setup, testing
├── PROGRESS.md                   # v9 progress board
├── docs/
│   ├── FINAL_REPORT.md           # project report (20 sections)
│   ├── ARCHITECTURE.md · DATABASE.md · INTERNATIONAL.md
│   ├── TEST_REPORT.md            # test evidence (42 + 12)
│   ├── ASSESSMENT_MATRIX.md      # traceability matrix
│   ├── V9_CHECKLIST.md · CHANGELOG.md · DEMO_GUIDE.md
│   ├── QA_PREP.md                # Q&A preparation (71 questions, 26 exercises)
│   ├── REQUIREMENTS_PROMPT.md    # requirements contract v1–v9
│   ├── GEO_DATA.md · PHOTO_CREDITS.md · GIT_PUSH_GUIDE.md
│   ├── screenshots/              # earlier app screenshots
│   ├── screenshots-v9/           # 26 PNG + 1 PDF + manifest.json
│   └── test-results/             # e2e-results.json
├── e2e/                          # Playwright journeys (run.mjs, screenshots.mjs)
├── server/                       # Express API, SQLite schema, migrations 001–004, seed, tests
└── client/                       # Vue 3 + Pinia SPA, public/stays photos, styles
```
