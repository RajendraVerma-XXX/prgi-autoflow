import {
  executeAIAgent,
  type AIAgentInput,
  type AIAgentRole
} from "./ai-agent-service";

function parseArguments(
  args: string[]
): { role: AIAgentRole; input: AIAgentInput } {
  const [roleValue, ...rest] = args;

  if (!roleValue || !["planner", "healer"].includes(roleValue)) {
    throw new Error(
      "Usage: npm run agent:planner -- --module registration/part-a|registration/part-b [--url <url>] [--objective <task>] [--wait-for-login] | npm run agent:healer -- --module registration/part-a|registration/part-b --test <existing-spec.ts> [--failure <failure.log>] [--screenshot <failure.png>] [--apply-repair]"
    );
  }

  const input: AIAgentInput = { headed: true };

  for (let index = 0; index < rest.length; index += 1) {
    const argument = rest[index];

    if (argument === "--wait-for-login") {
      input.waitForLogin = true;
    } else if (argument === "--apply-repair") {
      input.applyRepair = true;
    } else if (argument === "--headed") {
      input.headed = true;
    } else if (argument === "--headless") {
      input.headed = false;
    } else if (argument.startsWith("--")) {
      const value = rest[index + 1];

      if (!value || value.startsWith("--")) {
        throw new Error(`Missing value for ${argument}`);
      }

      const key = argument.slice(2);

      if (key === "url") input.url = value;
      else if (key === "objective") input.objective = value;
      else if (key === "test") input.testPath = value;
      else if (key === "failure") input.failurePath = value;
      else if (key === "project") input.project = value;
      else if (key === "screenshot") input.screenshotPath = value;
      else if (key === "module") input.module = value;
      else throw new Error(`Unknown argument: ${argument}`);

      index += 1;
    }
  }

  if (roleValue === "healer" && !input.testPath) {
    throw new Error(
      "Healer requires --test <existing-spec.ts>."
    );
  }

  return {
    role: roleValue as AIAgentRole,
    input
  };
}

async function main(): Promise<void> {
  const { role, input } = parseArguments(process.argv.slice(2));
  const result = await executeAIAgent(role, input);

  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
}

main().catch((error) => {
  process.stderr.write(
    `${error instanceof Error ? error.stack || error.message : String(error)}\n`
  );

  process.exitCode = 1;
});