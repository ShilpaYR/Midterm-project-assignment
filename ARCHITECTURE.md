# Relay architecture

## Event flow

1. The browser sends a validated action to the inbox API using its random workspace bearer credential.
2. Save and recall use the workspace’s persistent key/value memory. Reminders write a due time. Draft delivery and coding review create pending approval records.
3. The scheduler finds due timers by server time. An approval is resolved by an explicit owner action. A denied job is terminal.
4. A successful action writes an outbox entry with a source job ID and a server timestamp. Drafts go to an internal demo delivery channel. The outbox remains readable after browser reload or server restart.

## Processes and persistence

| Runtime | Persistence | Timer execution | Coding review |
| --- | --- | --- | --- |
| Standalone Node server | SQLite in WAL mode | A 250 ms scheduler scans active workspaces without any open browser. Due jobs are recovered on startup. Delay is 1 second to 24 hours. | Optional real Codex SDK adapter. Demo mode produces deterministic sample output. |
| Public classroom website | Cloudflare D1 | A Worker keeps a short-lived background task with waitUntil. Timers can run after the tab closes. Delay is capped at 15 seconds. If an invocation is interrupted, Recover timers processes overdue work. | Deterministic sample output for the bundled fixture. |

Every transition compares an expected SQLite row revision and writes the whole workspace state in one atomic statement. A racing writer retries using the latest revision. A timer’s fired flag and the associated outbox entry commit together. Approval decisions share the corresponding status update and demo delivery in the same transaction. Repeated ticks and decisions therefore produce one outbox entry per job.

The standalone SDK runner claims approved jobs with a two-minute lease. An expired lease can be reclaimed after interruption. Each run has a 90-second deadline, and the attempt ID prevents a late response from overwriting the current attempt. The SDK call may repeat after a crash. It runs a fixed read-only review and writes at most one committed result. This design targets a single standalone process and a small demonstration workload.

## Permission and isolation

The browser generates a 192-bit workspace bearer credential. Each API lookup and update is scoped to that credential. The public demo is for sample data. User-supplied text is rendered as text and never becomes an SDK instruction. The real review uses a fixed prompt and fixture, a read-only sandbox, no network access for tools, and disabled web search. Users can approve or deny each draft delivery and code review. No third-party messaging account is connected.

## Evidence and references

Run npm test for persistence, restart, permission, concurrency, and workspace isolation checks. The narrated walkthrough shows observed HTTP responses from the standalone runtime. The timer proof uses a read-only state request after a period without any client requests.

The implementation is original. The supplied neural-agent repository and video are assignment references. The Codex SDK adapter follows the TypeScript SDK’s startThread and run interface.

- https://github.com/avbiswas/neural-agent
- https://youtu.be/qk2WqjDtAEM
- https://learn.chatgpt.com/docs/codex-sdk
