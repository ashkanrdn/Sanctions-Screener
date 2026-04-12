import "./load-env";
import { createSerializedWorkflowTickRunner, runCaseWorkflowTick } from "./jobs/case-runner";
import { startApiServer } from "./api-server";

const runOnce = process.argv.includes("--once");
const runScheduledTick = createSerializedWorkflowTickRunner(async () => {
  // Prevent overlapping ticks from re-processing the same case concurrently.
  await runCaseWorkflowTick();
});

async function boot() {
  const timestamp = new Date().toISOString();
  console.log(`[worker] booted at ${timestamp}`);
  await runScheduledTick();
}

void boot();

if (!runOnce) {
  startApiServer();
  setInterval(() => {
    void runScheduledTick();
  }, 2_000);
}
