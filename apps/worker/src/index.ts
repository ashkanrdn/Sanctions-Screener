import { runCaseWorkflowTick } from "./jobs/case-runner";
import { startApiServer } from "./api-server";

const runOnce = process.argv.includes("--once");

async function boot() {
  const timestamp = new Date().toISOString();
  console.log(`[worker] booted at ${timestamp}`);
  await runCaseWorkflowTick();
}

void boot();

if (!runOnce) {
  startApiServer();
  setInterval(() => {
    void runCaseWorkflowTick();
  }, 2_000);
}
