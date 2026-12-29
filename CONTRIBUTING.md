# Contributing

Thanks for looking at Utility OS. This file is how to report a bug, propose a change, and get a pull request ready.

## Bugs

Open a GitHub issue with the bug report form. Include:

- What you did
- What you expected
- What happened
- Browser or Node version
- The route, if it is a page bug

Do not paste student data, session tokens, API keys, or `.env` files.

## Proposing a change

Open an issue first if the change is more than a small fix. Say what you want to change and why. Wait for a reply before a large rewrite.

## Local setup

You need Node.js 24 and npm 10 or newer.

```bash
git clone https://github.com/aryan-dani/Utility.git
cd Utility
npm install
npm ci --prefix server
cp .env.example .env.local
npm run dev
```

Fill in `.env.local` with your own Firebase project and, if you want AI answers, a Groq key. Leave the home-server URLs empty unless you are running that server. A fresh clone does not call the production API or file hosts.

The companion server lives in `server/`. It needs PostgreSQL. Copy `server/.env.example` to `server/.env`. `npm run migrate` and `npm run dev` in `server/` load that file. See the README.

## Checks

Before you open a pull request, these must exit 0:

```bash
npm run lint
npm run typecheck
npm run test
```

CI also runs dependency audit, the server build, PostgreSQL integration tests, a credential-less Next build (`npm run ci:build`), and Playwright.

## Branches and pull requests

- Branch from `main`.
- Keep the change focused.
- Use the pull request template.
- UI changes need screenshots.
- Do not commit secrets, `.env.local`, or real student records.

## License

By contributing, you agree that your contribution is licensed under AGPL-3.0-only, the same license as this repository.

## Conduct

See [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md). Security reports go through [SECURITY.md](SECURITY.md), not a public issue.
