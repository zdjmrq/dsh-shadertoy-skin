# DSH compatibility

## DSH 0.2.2-rc.1 — checked 2026-11-05

Package `dsh-shadertoy-skin@0.4.7` needs no runtime change for this upgrade.

Compared the official `dsh-v0.2.1-rc.5` and `dsh-v0.2.2-rc.1` sources:

- The WebServer still accepts `{ kind: 'prefix', path, handler }` with Node HTTP request/response ownership. New Fetch resource routes are additive; this plugin's GET and PUT routes continue to use the handler API.
- The slots service is unchanged. `sidebar.panellist` and `main` still accept the existing registrations. Sidebar changes add translations and clarify expansion behavior.
- Theme changes add optional SVG icon replacements and translations. Existing token overrides and light/dark behavior remain available.
- The package has no version-pinned DSH runtime peers or copied agent presets to migrate.

Verification on Windows / Node 24:

- `npm test`: 419 bundle checks, TypeScript checking, host routes and project format checks passed.
- `npm run test:transparency`: all 18 theme/mode/slider combinations passed.
- A separate smoke test loaded the unchanged plugin with the actual published `@deepseek-ai/dsh-host-webserver@0.2.2-rc.1` and Cordis 4.1.0. Health, panel, player, defaults, preset index and state GET requests returned 200; state PUT returned 200 using a temporary DSH home.

The browser regressions use this repository's harness. These checks do not claim a full end-to-end session in the DSH desktop application or exhaustive shader/audio playback coverage on that host version. No npm release is needed for this documentation-only compatibility record.

Official sources: [WebServer](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.2-rc.1/packages/host/webserver/src/index.ts), [slots](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.2-rc.1/packages/client/ui-slots/src/index.ts), [sidebar contract](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.2-rc.1/packages/client/ui-sidebar/src/client/contract/slots.ts), [theme runtime](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.2-rc.1/packages/client/ui-theme/src/client/index.ts).
