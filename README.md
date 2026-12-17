# Assignment & Exam Prep Hub

A fast, zero-build static web app for organizing subjects, assignment Q&As, important exam questions (IMPs), MCQs, fill-in-the-blanks, code blocks, math expressions, and diagrams.

Works with **zero frameworks, zero `npm install`, and zero backend**—host it directly on GitHub Pages, Netlify, or any static web server.

## Features

- **Light & Dark Themes** with instant hydration (zero white flash) and adjustable reading scale (`A--` to `A++`) + card density (`Normal` / `Compact` / `Mini`).
- **Three Full-Page Readers:** Assignments (`←`/`→` keyboard navigation), IMP Questions (with Self-Test hide/reveal mode), and 1 Mark Practice (interactive MCQ quiz with live score + answer key toggle).
- **Rich Formatting:** Markdown tables, nested bullet lists, inline/fenced code blocks with syntax highlighting + one-click copy, LaTeX-lite math & matrices, and lazy-loaded Mermaid.js diagrams (`securityLevel: 'strict'`).
- **Figure Support:** Paste screenshots (`Ctrl+V`) or attach images with zoom lightbox, optional local repo folder sync (Chrome/Edge on `localhost`), and automatic WebP compression.
- **Clean Public Read-Only Mode:** Edit locally in your browser; when hosted on a public domain (GitHub Pages, Netlify, etc.), all creator edit controls are hidden automatically.
- **Direct Shareable Links:** Deep links for `?asgn=`, `?imp=`, and `?mcq=` views.

## Project Structure

```text
study-hub/
├── index.html          # Semantic markup and layout
├── styles.css          # Design tokens, light/dark themes, responsive readers
├── js/                 # Native ES modules (state, storage, parsers, readers, exporter)
├── tests/              # Zero-dependency Node parser unit tests
├── .github/workflows/  # CI workflow (JSON validation + parser tests)
├── package.json        # Minimal manifest for `npm test` (zero dependencies)
├── data.json           # Your study content (empty by default)
├── sample-data.json    # Generic 1-subject demo dataset
└── images/             # Attached diagrams/figures
```

## Quick Start

### 1. Run Locally (to Add or Edit Content)

```bash
python3 -m http.server 8000
```

Open `http://localhost:8000` in your browser. Click **+ Upload Content** to paste AI-formatted Q&As, IMPs, or MCQs (or click **Load Sample Data** to preview the layout first).

> Tip: Use **Copy AI Prompt Format** inside the Upload modal to get ready-to-paste output from any AI chat.

### 2. Publish Your Content

- **Without images:** Click **Save data.json** in the top creator ribbon and replace `data.json` in your repo.
- **With pasted images:** Click **Export .zip**, extract `data.json` and `images/` into your repo root, and push.

### 3. Deploy to GitHub Pages

1. Push this folder to a GitHub repository.
2. Go to **Settings → Pages**.
3. Under **Build and deployment**, select **Deploy from a branch** → `main` / `/ (root)`.

Your site will automatically launch in locked, read-only public mode for visitors.

## Public vs. Creator Mode (Security Note)

Hostname-based mode detection in `js/env-detect.js` (hiding edit controls outside `localhost` / `127.0.0.1`) is a **UX convenience only, not an access-control boundary**. Because this is a static client-side app with no backend, anyone can inspect or modify the JavaScript in their browser, and **nothing in `data.json` (or `images/`) should be treated as private**—it ships in the public repository and is served directly to every visitor.

## Running Tests

```bash
npm test   # runs: node --test (requires Node 18+, no npm install needed)
```

## License

MIT — see [LICENSE](LICENSE).
