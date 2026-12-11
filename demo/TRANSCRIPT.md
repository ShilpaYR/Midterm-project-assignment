# Relay video transcript

Narration generated from this script. Screen evidence comes from an actual standalone server run.

## 00:00:00 · Meet Relay

Relay is an always-on personal agent harness. Think of the harness as the server that takes care of everything around the agent. It accepts inbox requests, remembers facts, schedules work, pauses for approval, and stores results in the outbox. This walkthrough uses real responses from the standalone Relay server.

## 00:00:20 · Write to memory

I send a remember request with the key project and the value Relay midterm demo. The server validates the key, saves the value in SQLite, and writes a confirmation to the outbox. Every inbox request has a status and a timestamp.

## 00:00:34 · Recall in a new request

A separate recall request uses the same workspace credential. The server reads the persisted memory and delivers the value. A fresh request can recover the fact without chat history. Later in the walkthrough, we will verify that the same memory also survives a server restart.

## 00:00:51 · Schedule a reminder

I schedule a three second reminder. Immediately after the request, the timer is scheduled and the outbox contains zero entries for that job. The HTTP client disconnects. During the wait there is no browser open, no polling, and no follow-up request to trigger the scheduler.

## 00:01:08 · The server fires it

Now I read server state. The fired timestamp is earlier than this read, showing that the background scheduler completed the reminder by itself. The timer status and the outbox entry were committed together. There is exactly one matching result.

## 00:01:24 · Deny an action

Draft delivery is a gated action. The job moves to pending approval and no draft is delivered. I deny the first request. The inbox now records the denial and the outbox remains empty for that job.

## 00:01:36 · Approve a delivery

I submit a second draft and approve it. It appears in the app’s demo delivery channel. Replaying the approval still leaves exactly one matching result. This route records an internal delivery. The project does not connect a messaging account.

## 00:01:50 · Run a coding review

The code review uses the same approval gate. This run uses sample mode, which reports the fixture bug without a key. In Codex mode, the standalone worker invokes the Open AI Codex software development kit after approval. It uses a fixed prompt, a read-only sandbox, and a time limit. The returned review goes to the same outbox.

## 00:02:10 · Recover after a restart

Finally, I schedule another timer, stop the server before it is due, wait, and restart with the same database. The worker picks up the overdue job on startup. The memory is still present and the recovered reminder appears once in the outbox.

## 00:02:24 · Try it yourself

The submission website includes the interactive workspace, source code, architecture notes, and this video. Its short background demo timers use Cloudflare Workers and persistent D one storage. The standalone Node server handles longer schedules and restart recovery. Start by saving a memory or scheduling a reminder in the dashboard.
