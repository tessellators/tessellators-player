# Contributing

Thanks for wanting to help. Issues, ideas, design feedback and pull requests are all welcome.

## Before you start

- Read the [design principles](docs/DESIGN.md). The short version: every element has a job, security comes first, and nothing about anyone's personal setup belongs in the code.
- For anything larger than a small fix, open an issue first so we can agree on the approach.
- Be kind. This project follows the [Code of Conduct](CODE_OF_CONDUCT.md).

## Development setup

See [docs/BUILDING.md](docs/BUILDING.md). Use the bundled demo server (`desktop/mock`) for development, tests and screenshots: it has invented names and generated covers.

## Rules for pull requests

1. **No personal data.** No real server addresses, player names, tokens, library contents or screenshots of a real library. Screenshots come from the demo server only.
2. **No secrets.** Never commit tokens, keystores, `keystore.properties`, `local.properties` or `.env` files.
3. **Tests and checks pass.**
   - Desktop: `npm run typecheck`, `npm run build`, and with `npm run mock` running, `npm run test:ui`.
   - Android: `.\gradlew.bat :app:assembleDebug :app:assembleRelease`.
4. **Explain the why.** Describe what changed, why, and how you tested it. For UI changes, add before/after screenshots from the demo server.
5. **Keep it intentional.** New controls need a reason to exist on the screen they are on.
6. **Agentic coding is welcome, with disclosure.** If an AI assistant wrote part of your change, say so in the pull request. You are responsible for understanding, testing and standing behind every line you submit.

## Commit messages

A short summary line (imperative, under 72 characters), a blank line, then what and why. Reference issues with `#number`.

## Licence of contributions

By contributing you agree that your contribution is licensed under the Apache License 2.0 (see [LICENSE](LICENSE)), as described in its section 5.
