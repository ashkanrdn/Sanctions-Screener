import { execFile as execFileCallback } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const execFile = promisify(execFileCallback);
const packageRoot = new URL("..", import.meta.url);

export async function applyPrismaSchema(
  databaseUrl: string,
  options: { reset?: boolean } = {}
) {
  await ensurePostgresDatabase(databaseUrl, options.reset ?? false);

  const command = [
    `DATABASE_URL='${databaseUrl}' pnpm exec prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script | DATABASE_URL='${databaseUrl}' pnpm exec prisma db execute --stdin`,
    `DATABASE_URL='${databaseUrl}' pnpm exec prisma db execute --stdin <<< "CREATE EXTENSION IF NOT EXISTS pg_trgm;"`
  ].join(" && ");

  await execFile("zsh", ["-lc", command], {
    cwd: fileURLToPath(packageRoot),
    env: process.env
  });
}

async function ensurePostgresDatabase(databaseUrl: string, reset: boolean) {
  const parsed = new URL(databaseUrl);
  const databaseName = parsed.pathname.replace(/^\//, "");

  if (!databaseName) {
    throw new Error("DATABASE_URL must include a database name.");
  }

  const args = [
    "--host",
    parsed.hostname,
    "--port",
    parsed.port || "5432",
    "--username",
    decodeURIComponent(parsed.username || process.env.USER || "postgres")
  ];

  const env = {
    ...process.env,
    ...(parsed.password
      ? { PGPASSWORD: decodeURIComponent(parsed.password) }
      : {})
  };

  if (reset) {
    await execFile("dropdb", ["--if-exists", ...args, databaseName], {
      env
    });
  }

  const exists = await execFile(
    "psql",
    [
      ...args,
      "postgres",
      "-tAc",
      `SELECT 1 FROM pg_database WHERE datname='${databaseName.replace(/'/g, "''")}'`
    ],
    { env }
  );

  if (exists.stdout.trim() === "1") {
    return;
  }

  await execFile("createdb", [...args, databaseName], { env });
}
