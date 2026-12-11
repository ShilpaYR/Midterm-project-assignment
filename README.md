# Relay · Always-on Agent Harness

Relay is a minimal personal agent with a durable inbox, timers, key/value memory, explicit approvals, and an outbox. The public website runs a server-backed demo. The standalone server is the long-running runtime and includes the optional OpenAI Codex SDK integration.

## Demo

- **[Watch the full demo on YouTube (5 min)](https://youtu.be/ixChn3xskmA)**: covers the inbox, timers, memory, permissions, outbox, the Codex SDK integration, and restart recovery. The same video is in this repo as `Relay_Demo_Explainer.mp4`, with captions in `Relay_Demo_Captions.vtt`.
- [Watch the 2:45 narrated walkthrough](https://relay-agent-harness-shilpa.wavysouffle4.chatgpt.site/#walkthrough)
- [Download the demo video (MP4)](https://relay-agent-harness-shilpa.wavysouffle4.chatgpt.site/demo.mp4)
- [Try the live workspace](https://relay-agent-harness-shilpa.wavysouffle4.chatgpt.site/#workspace)

The recording shows memory recall, a reminder firing without browser polling, approval and denial, and recovery after a server restart.

## Start the standalone server

Requires Node.js 24+. From this directory run:

```bash
npm ci
npm test
npm start
```

Open http://127.0.0.1:3000. The default mode requires no API key. Stop and restart the process with the same database file to test recovery. The dashboard uses the browser’s local storage for the workspace credential. Job records live in SQLite.

The repository includes the application source, walkthrough, and captions. Run `npm run build:site` to bundle the Worker. Bind a D1 database as `DB` and apply `drizzle/0000_relay.sql`.

## Turn on the coding SDK

With an authenticated Codex CLI session or an OpenAI API key exported as `OPENAI_API_KEY`, run:

```bash
RELAY_REVIEW_MODE=codex npm start
```

Select **Request code review**, add it to the inbox, and approve it. The server then runs a fixed task against the bundled fixture using `@openai/codex-sdk`. The task is scoped to a read-only working directory and the SDK has no app-specific delivery credentials. The review result lands in the outbox, or the job reports a failure. Draft delivery always writes to the app’s demo delivery channel.

## Keep it running

A Dockerfile is included. Run a single replica with a persistent volume:

```bash
docker build -t relay-harness .
docker run -d --name relay --restart unless-stopped -p 127.0.0.1:3000:3000 \
  -v relay-data:/app/data relay-harness
```

For a remote standalone deployment, use a trusted TLS reverse proxy. Keep the SDK key in the hosting service’s secret configuration. The public classroom demo uses only synthetic data.

## Reproduce the demo

For a repeatable terminal demo, start the server, then run `node demo/run.mjs` in a second terminal. It creates a fresh workspace, checks memory recall, denies one draft, approves another, and waits without polling for a reminder. In Codex mode it also submits a review and requires an actual SDK result. Pass the published website URL as an argument to exercise the hosted classroom demo.

1. Save `project = Relay midterm demo`, reload, and recall `project`.
2. Schedule an eight-second reminder. Close the tab, wait, and reopen the same URL in the same browser profile. Compare the due and fired timestamps in Timers and verify the result in Outbox.
3. Request draft delivery. Verify it is absent from Outbox while approval is pending. Deny the first draft. Approve the second and verify a single demo delivery.
4. Request code review and approve it. Demo mode shows a sample result. Codex mode invokes the real SDK.
5. For restart recovery, schedule a local timer, stop the server before it fires, wait beyond the due time, and relaunch with the same `RELAY_DB`. Inspect the outbox.

Read the [architecture notes](https://relay-agent-harness-shilpa.wavysouffle4.chatgpt.site/architecture) for the event model and constraints. The submission ZIP also includes an offline copy named `ARCHITECTURE.md`.
