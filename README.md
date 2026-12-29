# Utility OS

Utility OS is a study workspace for MIT-WPU students. It keeps syllabus units, course files, cited AI answers, a planner, GPA, a focus timer, and flashcards in one place.

I maintain it. The first commits in this repository are from May 2026.

**Live:** [utilityos.tech](https://utilityos.tech)
**Microsoft Store:** [Utility OS](https://apps.microsoft.com/detail/9PPFG0G5R0MG)
**Campus fallback:** [planner-flax-six.vercel.app](https://planner-flax-six.vercel.app)

[![CI](https://github.com/aryan-dani/Utility/actions/workflows/ci.yml/badge.svg)](https://github.com/aryan-dani/Utility/actions/workflows/ci.yml)
[![License: AGPL-3.0-only](https://img.shields.io/badge/license-AGPL--3.0--only-blue.svg)](LICENSE)

![Utility OS home](docs/linkedin-media/01-home-desk.png)

## Who it is for

It is built for MIT-WPU engineering students in AIDS, CSE, and ECE. Another university could reuse the app shell, planner, GPA calculator, timer, flashcards, and the Drive sync and indexing tools. They would replace the MIT-WPU syllabus data, branch and semester lists, Drive folder layout, campus lookup, and branding. Course files are not part of this repository.

## Usage and maintenance

I use this repository for the live site. On 29 December 2026 the home page showed 88 subjects and 1009 resources. Those are catalog counts, not user counts.

## Features

- Syllabus and resource vault (`/syllabus`, `/resources`): notes, slides, question banks, PYQs, writeups, and lab code, scoped by year, branch, and semester.
- Videos (`/videos`): semester YouTube links with search and unit filters.
- Ask AI (`/ask`): answers grounded in indexed notes, with `[S1]` citations.
- Study generation: flashcards, quizzes, and PYQ-style questions from indexed notes.
- Planner (`/planner`), GPA (`/gpa`), focus timer (`/timer`), and flashcards (`/srs`).
- Doubt board (`/qa`), algorithm visualizer (`/visualize`), clipboard, notes, and campus lookup.
- Installable PWA. The Microsoft Store app is a shell around the live site.

## Architecture

The browser loads the Next.js app. PDFs and other files are fetched by the browser from Google Drive or the files host, not proxied through a Vercel function. The companion server in `server/` holds user state, search, and background jobs. `runtime/` syncs the Drive folder and indexes document text.

```mermaid
flowchart LR
  U[Browser] --> V[Next.js on Vercel]
  U --> F[Drive or files host]
  U --> H[Companion API]
  H --> PG[(PostgreSQL)]
  V --> FS[(Firebase)]
  W[Worker] --> PG
  R[runtime sync] --> FS
```

## Project layout

- `src/`: Next.js app, UI, and API routes
- `server/`: Hono API, worker, scheduler, PostgreSQL
- `runtime/`: Drive sync and indexing scripts
- `deploy/`: home-server hosting
- `store/`: Microsoft Store packaging notes
- `docs/`: extra setup notes, including optional Amazon Bedrock in `docs/aws.md`

## Local setup

Prerequisites: Node.js 24 and npm 10 or newer.

```bash
git clone https://github.com/aryan-dani/Utility.git
cd Utility
npm install
npm ci --prefix server
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000.

A local clone does not call the production API or file hosts unless you set those URLs. The live site still uses them.

Minimum values for sign-in and server routes are the Firebase client and Admin fields in `.env.example`. AI answers need `GROQ_API_KEY`, or Bedrock credentials if `AI_PROVIDER=bedrock`. Embeddings are optional. Without `GEMINI_API_KEY`, search can still use lexical matching where that path exists.

Checks:

```bash
npm run lint
npm run typecheck
npm run test
```

### Companion server

```bash
cd server
npm ci
cp .env.example .env
npm run migrate
npm run dev
```

`npm run migrate` and `npm run dev` load `server/.env`.

PostgreSQL is required. See `server/.env.example`.

### Drive sync and indexing

These need Drive credentials and a folder id:

```bash
npm run sync-drive
npm run index-content
```

## Optional Amazon Bedrock

Bedrock is off by default. Production uses Groq unless `AI_PROVIDER=bedrock` and AWS credentials are set. Details are in `docs/aws.md`.

## Hosting notes

The live Next.js app runs on Vercel. API routes return JSON or text. File bytes are not proxied through those routes. The Store app points at https://utilityos.tech.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Security

See [SECURITY.md](SECURITY.md).

## License

The source code is licensed under [AGPL-3.0-only](LICENSE). That license covers the source code only. It does not license course materials, university content, or third-party assets.

Made by [Aryan Dani](https://www.aryandani.com).
