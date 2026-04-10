import { execFile as execFileCallback } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const execFile = promisify(execFileCallback);
const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function resolveSqlitePath(databaseUrl: string): string | null {
  if (!databaseUrl.startsWith("file:")) {
    return null;
  }

  return databaseUrl.slice("file:".length);
}

export async function applyPrismaSchema(
  databaseUrl: string,
  options: { reset?: boolean } = {}
) {
  const sqlitePath = resolveSqlitePath(databaseUrl);

  if (sqlitePath) {
    await mkdir(path.dirname(sqlitePath), { recursive: true });

    if (options.reset ?? true) {
      await rm(sqlitePath, { force: true });
    }
  }

  const command = [
    `DATABASE_URL='${databaseUrl}' pnpm exec prisma migrate diff --from-empty --to-schema prisma/schema.prisma --script`,
    `DATABASE_URL='${databaseUrl}' pnpm exec prisma db execute --stdin`
  ].join(" | ");

  await execFile("zsh", ["-lc", command], {
    cwd: packageRoot,
    env: process.env
  });
}
