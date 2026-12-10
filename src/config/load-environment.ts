
import dotenv from "dotenv";
import fs from "node:fs";
import path from "node:path";

export type TestEnvironment = "uat" | "mou";

function resolveEnvironment(): TestEnvironment {
  const args = process.argv.slice(2);

  const inline = args.find((arg) => arg.startsWith("--env="));
  const index = args.indexOf("--env");

  let selected: string;

  if (inline !== undefined) {
    selected = inline.slice("--env=".length);
  } else if (index >= 0) {
    const next = args[index + 1];

    if (!next || next.startsWith("--")) {
      throw new Error("Missing environment value. Use --env=mou or --env=uat.");
    }

    selected = next;
  } else {
    selected = process.env.TEST_ENV || "mou";
  }

  const normalized = selected.trim().toLowerCase();

  if (normalized !== "mou" && normalized !== "uat") {
    throw new Error(
      `Unsupported TEST_ENV '${selected}'. Use mou or uat.`,
    );
  }

  return normalized;
}

export const selectedEnvironment = resolveEnvironment();

const envFile = path.resolve(
  process.cwd(),
  `.env.${selectedEnvironment}`,
);

if (!fs.existsSync(envFile)) {
  throw new Error(`Environment file not found: ${envFile}`);
}

const result = dotenv.config({
  path: envFile,
  override: true,
});

if (result.error) {
  throw new Error(`Unable to load ${envFile}`, {
    cause: result.error,
  });
}

process.env.TEST_ENV = selectedEnvironment;

for (let index = process.argv.length - 1; index >= 0; index--) {
  const argument = process.argv[index];

  if (argument === "--env") {
    process.argv.splice(index, 2);
  } else if (argument.startsWith("--env=")) {
    process.argv.splice(index, 1);
  }
}

process.stdout.write(
  `\nPrgi Automation Engine Started\nEnvironment: ${selectedEnvironment.toUpperCase()}\nConfiguration: .env.${selectedEnvironment}\n\n`,
);
