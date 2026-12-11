# Demo checklist

The user records/uploads the video. This checklist supports reproducible demonstrations.

1. Configure your key and run `npm.cmd run verify:gemini`. Start live mode; verify **Gemini live** badge. Hide `.env` and credentials.
2. Explain the About architecture and assignment coverage table.
3. Submit `Read examples/sales.csv. Compute monthly profit and total revenue. Create summarize.py containing a Python CSV summarizer.` Show inbox states and task trace.
4. Before approving, show that the new file does not exist. Review its exact content in Approvals, approve and inspect/download the result from Workspace. Explain that the app generates code but does not execute it.
5. Show the final outbox response and receipt state.
6. Ask `Remember summary_style = concise`. Restart Relay. Ask `What summary style do I prefer?` Show persisted memory.
7. Create a 15-second reminder, close the browser entirely, keep the server running, return and show the scheduled result.
8. Request a public note and deny it. Show no publication. Request again, approve, and open the public note URL.
9. Create another pending file approval, restart Relay, and show that it remains pending. Resolve it.
10. Show the real public URL. For the free tunnel setup, state that the computer is the server and must remain running.

Sample CSV check: revenues 12,000 / 15,000 / 18,000; expenses 8,000 / 9,000 / 10,000; profits 4,000 / 6,000 / 8,000. Total revenue 45,000; total profit 18,000.

Add the uploaded YouTube URL to `VIDEO_URL` and restart. It appears on About. Add it to the separate showcase configuration too if used.
