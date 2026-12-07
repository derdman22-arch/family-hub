# Daily Digest agent

The scheduled task's instructions live in [`server/digest-agent.md`](../server/digest-agent.md).
The API serves that file to the task at `GET /api/digest/agent/instructions`
(it has to sit inside `server/`, the folder Render deploys), so editing it and
deploying changes the next morning's run.
