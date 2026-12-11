# Relay midterm submission checklist

## Canvas details

| Field | Assignment details |
|---|---|
| Submission method | Website URL |
| Due | Thursday, Dec 10, 2026 at 11:59 p.m. Pacific |
| Assignment value | 500 points |
| URL to paste | https://relay-agent-harness-shilpa.wavysouffle4.chatgpt.site |

This checklist maps to the assignment text provided. Individual criteria do not have published point weights in that text.

## Requirements and evidence

| Assignment requirement | Where to verify | Status |
|---|---|---|
| Build a minimal always-on personal agent harness | Public workspace and downloadable Node/SQLite server. The standalone scheduler runs while the server process is up and catches outstanding reminders on restart. | Implemented. Hosted timer and standalone restart verified. |
| Inbox | Add an action and inspect its status in Inbox. | Verified |
| Timers | Schedule a reminder and compare the due and fired timestamps. Video 0:51–1:23. | Verified without browser polling |
| Memory | Save and recall `project`. Video 0:20–0:50 and restart proof at 2:10. | Verified across a server restart |
| Permissions | Deny one draft and approve another. Video 1:24–1:49. | Verified |
| Outbox | Check the timer and authorized draft results. Repeated approval yields one delivery. | Verified |
| Integrate with a coding SDK | Standalone source includes the OpenAI Codex SDK adapter. Video 1:50 explains the review exercise. | Adapter implemented. The public site and recording use sample mode. A live API-key run remains unverified. |
| Upload the project artifacts | Website links the source ZIP, architecture notes, and recorded demo. The submission kit adds the deck link, speaking script, README, and captions. | Project artifacts available |
| Detailed YouTube video and demo | Full 5-minute narrated demo on YouTube: https://youtu.be/ixChn3xskmA (also in this repo as `Relay_Demo_Explainer.mp4` with captions). The 2:45 server-run walkthrough `demo.mp4` shows real standalone server responses. | Published on YouTube |
| Submit the website URL | Paste the public URL above into the Canvas submission field. | URL ready. Canvas submission pending. |

## YouTube metadata

**Title**  
Relay | Always-on Personal Agent Harness | Midterm Demo

**Visibility**  
Unlisted

**Description**  
Relay is a personal agent harness with a durable inbox, server-side timers, persistent memory, human approvals, and an outbox. The walkthrough shows an unattended reminder, approve and deny paths, and restart recovery. The recording uses sample coding-review output. The standalone source includes an optional OpenAI Codex SDK adapter.

Project, source code, and demo  
https://relay-agent-harness-shilpa.wavysouffle4.chatgpt.site

## Review against the 500-point assignment

These are estimated weights. The assignment publishes only the total. Original scores consider the original GitHub checkout together with the linked website and video.

| Requirement | Maximum | Original | Revised | Evidence |
|---|---:|---:|---:|---|
| Always-on server and restart recovery | 75 | 75 | 75 | SQLite standalone server and unattended scheduler. An integration test stops the process, lets a reminder become overdue, and checks one delivery after restart. |
| Inbox, timers, memory, permissions, outbox | 225 | 225 | 225 | 45 points each. A fresh hosted workspace recalled a saved value, denied one draft, delivered an approved draft once, and fired a two-second timer during four seconds without polling. |
| Coding SDK | 80 | 55 | 55 | The standalone server calls the OpenAI Codex SDK after approval. SDK job leases and stale-result rejection passed. A live run here failed during Codex initialization on a read-only filesystem. |
| Uploaded, reproducible artifacts | 60 | 40 | 60 | The original site offered a source ZIP, but the GitHub checkout lacked package.json and source. The revised checkout includes runtime, UI, migration, fixture, tests, build files, and an executable demo. |
| Website and detailed YouTube demonstration | 60 | 50 | 55 | Published site links to the roughly five-minute YouTube explainer and contains an embedded walkthrough. The video demonstrates sample review output. |
| **Total** | **500** | **445** | **470** | **89% originally, 94% revised.** |

Run `npm ci`, `npm test`, and `npm run build:site` to reproduce the checks. With Node 24+ installed, `node demo/run.mjs https://relay-agent-harness-shilpa.wavysouffle4.chatgpt.site` exercises the live demo in a fresh workspace. Run the same script against a standalone server in Codex mode to check a real review from approval to outbox.
