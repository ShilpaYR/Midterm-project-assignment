# Relay midterm presentation script

Shilpa Yelkur Ramakrishnaiah  
Target length about 4 minutes with the browser demo. The separate submission video runs 2 minutes 45 seconds.

[Open the published Relay workspace](https://relay-agent-harness-shilpa.wavysouffle4.chatgpt.site)

## Slide 1 · Relay

Hi, I’m Shilpa. My midterm project is Relay, an always-on personal agent harness. The idea is simple. I can give the server a task now, close the browser, and come back later to see what happened. I’ll show how Relay remembers information, runs reminders, and waits for permission before carrying out a gated action.

## Slide 2 · Five parts of the harness

Every request starts in the inbox, which gives it a job record. A memory request stores a value that a later request can look up. A reminder stores a due time for the server to check. A draft delivery or code review pauses at the approval gate. When an action produces a result, the outbox records it with the source job ID and timestamp.

**Show** the Workspace section. Choose **Save a memory** and add `project = Relay midterm demo`. Switch to **Recall a memory**, enter `project`, and point to the returned value in Outbox.

## Slide 3 · A timer fires without an open tab

Next, I’ll schedule an eight-second reminder. The Timers tab shows its due time. While the tab is closed, the server can still run the reminder. In this verified hosted run, the server recorded delivery about two seconds before the first state read. The state read only reads records, so it couldn’t have triggered the delivery.

**Show** **Schedule a reminder**, enter a distinctive sample message, and set the delay to eight seconds. Close the tab and reopen the site in the same browser profile after the delay. Show the **Fired** status, the timestamps, and the matching Outbox entry. Use the slide’s timestamps or the recorded walkthrough if presenting offline.

## Slide 4 · Drafts wait for approval

I’ll submit two drafts to the internal demo delivery channel. The first starts in Pending. When I deny it, Relay keeps a record of the decision, and there’s no delivery entry for that draft. I approve the second draft, and one delivery appears. The decision and delivery commit together, so repeating the approval does not create a second copy.

**Show** **Request draft delivery** twice with distinct text. Deny the first request, approve the second, and check **Outbox**.

## Slide 5 · Memory and timers survive a restart

The standalone version stores its state in SQLite. In the recording, I schedule a timer and stop the server before it’s due. I restart it after the due time with the same database. The scheduler finds the overdue timer, records one delivery, and the memory I saved earlier is still there. This is also covered by an automated integration test.

**Show** the video at **2:10** for the observed restart result, or run the restart sequence in the README.

## Slide 6 · Coding review uses the same gate

The code review exercise asks what happens when a sample average function receives an empty array. The fixture should return null, but it divides by zero and returns NaN. The public site shows a sample review once I approve the job. The standalone server includes the Codex SDK adapter. With an API key configured, approval queues the fixed review prompt in a read-only workspace, and the result goes to Outbox. The submitted recording shows sample mode.

**Show** **Request code review**, add it to the inbox, approve it, and read the result. Claim a live Codex result only if you actually run and verify the keyed mode.

## Slide 7 · Run the demo

The source ZIP includes the server, tests, migration, coding fixture, and a Dockerfile. To reproduce it locally, unzip the project, run `npm ci` and `npm test`, then start it with `npm start`. The tests check restart recovery, workspace isolation, and duplicate prevention.

## Slide 8 · Submission website

The Canvas submission is the published website URL. It opens the interactive workspace and provides the narrated walkthrough, source ZIP, and architecture notes. Thank you.

## Video chapters

| Start | Chapter |
|---|---|
| 0:00 | Project and architecture |
| 0:20 | Write to memory |
| 0:34 | Recall the saved value |
| 0:51 | Schedule a timer |
| 1:08 | Verify delivery without polling |
| 1:24 | Deny a draft |
| 1:36 | Approve a draft and verify one delivery |
| 1:50 | Coding-review exercise |
| 2:10 | Restart recovery |
| 2:24 | How to reproduce the demo |
