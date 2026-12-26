# Cheese Plus Agent Guide

## Environment & Context Hygiene
- **Mac environment**: Include `/opt/homebrew/bin` in `PATH` and run `npx --yes yarn@1.22.22 <cmd>` (`yarn` is not installed globally).
- **Avoid heavy directories & archive docs by default**: Never recursively scan or bulk-read `reference/` (17 MB), `dist/`, `docs/history.md`, or `docs/feature-comparison.md` (40 KB). Only search targeted sections inside `reference/`, `docs/feature-comparison.md`, or `docs/history.md` when porting a legacy feature or when past design history is explicitly needed.
- Delegate broad searches or heavy analysis to subagents when available.

## Project Overview & Structure
Chrome Manifest V3 extension for CHZZK (`chzzk.naver.com`) built with TypeScript, React, Vite, and Vitest. CHZZK DOM and private APIs change without notice, so fail safely and avoid duplicate injections.

- `manifest.json`: MV3 permissions, content scripts, service worker, web-accessible resources.
- `src/content.tsx`: feature init, SPA route tracking, DOM reconcile observer.
- `src/background.ts`: storage defaults, runtime messages, auto-reload check.
- `src/feature/`: injected page features.
- `src/page/`: page-specific orchestration (`live`, `video`, `category`, `lives`, `global`).
- `src/components/`: React settings UI and injected buttons/modals.
- `src/utils/`: shared DOM, observer, storage, stream, and CHZZK helpers.
- `tests/`: Vitest + jsdom regression tests.

## Working Principles
- Follow existing TypeScript, ESLint (`--max-warnings 0`), and Prettier rules; add dependencies only when required.
- Apply least-privilege MV3 review to `manifest.json` changes; justify any new permissions, hosts, or external data flows.
- Guard all CHZZK DOM selectors against missing elements, delayed rendering, and layout rebuilds.
- Keep `content.tsx`, `feature/`, and `page/` initializers idempotent; prevent duplicate DOM/listeners/observers and clean up timers/observers/listeners on SPA navigation or unmount.
- Avoid heavy MutationObservers or full DOM rescans on high-frequency DOM (e.g., chat); scope tightly and debounce/throttle.
- Keep `chrome.storage` keys/defaults backward-compatible; update `background.ts`, settings UI, and feature consumers together.
- Treat MAIN-world scripts (`public/inject.js`, `public/ad-skip.js`) as untrusted boundaries; minimize page-extension exchange and validate page data.
- Never manually edit generated `dist/`, `dist.zip`, or unrelated build/image artifacts.

## Verification, Commit & Auto-Release
Run targeted tests while developing, and chain all checks in one command before committing:
```sh
export PATH="/opt/homebrew/bin:$PATH" && npx --yes yarn@1.22.22 test && npx --yes yarn@1.22.22 lint && npx --yes yarn@1.22.22 build
```
- Add Vitest/jsdom regression tests in `tests/` for new features and DOM bug fixes.
- **Immediate commit & push (explicit project override of global confirmation rule)**: The user tests via the GitHub auto-updater instead of locally. Once `test`, `lint`, and `build` pass on requested code changes, commit and push to `main` immediately without waiting for confirmation. Pushing code paths to `main` triggers GitHub Actions to publish `chzzk-plus-extension.zip` and macOS/Windows updaters.
- **Commit format**: Use Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`). Write detailed **Korean** bullet points in the commit body (what/why/how + test summary and any live-site checklist items), as GitHub Actions renders them directly into release notes.
- Separate feature work from large refactors when possible.
