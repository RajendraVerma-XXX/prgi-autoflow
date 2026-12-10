import fs from "node:fs";
import path from "node:path";
import { MODULE_DATA_BINDINGS } from "./module-test-data-registry";

const DATA_ROOT = path.resolve(process.cwd(), "test-data", "modules");

function moduleFile(moduleId: string): string {
  if (!Object.prototype.hasOwnProperty.call(MODULE_DATA_BINDINGS, moduleId)) {
    throw new Error(`[PRGI DATA] Unknown module data key '${moduleId}'.`);
  }
  const fileName = `${moduleId.replace(/[^a-z0-9]+/gi, "__").replace(/^_+|_+$/g, "").toLowerCase()}.json`;
  const target = path.resolve(DATA_ROOT, fileName);
  if (!target.startsWith(`${DATA_ROOT}${path.sep}`)) throw new Error("Invalid module data path.");
  return target;
}

export function readModuleRuntimeData(moduleId: string): Record<string, unknown> {
  const file = moduleFile(moduleId);
  if (!fs.existsSync(file)) return {};
  const parsed: unknown = JSON.parse(fs.readFileSync(file, "utf8"));
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(`[PRGI DATA] Module data must be a JSON object: ${file}`);
  }
  return parsed as Record<string, unknown>;
}

export function saveModuleRuntimeData(moduleId: string, value: unknown): string {
  const file = moduleFile(moduleId);
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Module test data must be a JSON object.");
  }
  const serialized = `${JSON.stringify(value, null, 2)}\n`;
  JSON.parse(serialized);
  fs.mkdirSync(DATA_ROOT, { recursive: true });
  const temporary = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temporary, serialized, { encoding: "utf8", mode: 0o600 });
  fs.renameSync(temporary, file);
  return file;
}

export function listModuleRuntimeDataFiles(): string[] {
  return Object.keys(MODULE_DATA_BINDINGS).map((id) => path.relative(process.cwd(), moduleFile(id)));
}
