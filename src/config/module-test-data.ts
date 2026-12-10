import { TEST_DATA } from "../../test-data";
import { mergeRuntimeOverrides } from "./runtime-data";
import { readModuleRuntimeData } from "./module-runtime-data";
import { MODULE_DATA_BINDINGS } from "./module-test-data-registry";

export type PrgiTestData = typeof TEST_DATA;
export type PrgiTestDataKey = keyof PrgiTestData;

export function getModuleTestData(moduleId: string): Readonly<Record<string, unknown>> {
  const sections = MODULE_DATA_BINDINGS[moduleId];
  if (!sections) {
    throw new Error(`[PRGI DATA] No shared test-data binding is registered for module '${moduleId}'.`);
  }
  const result: Record<string, unknown> = {};
  for (const section of sections) result[section] = TEST_DATA[section as PrgiTestDataKey];
  return mergeRuntimeOverrides(result, readModuleRuntimeData(moduleId));
}

export function getSharedPrgiTestData(): PrgiTestData {
  return TEST_DATA;
}

export function getModuleDataValue(data: Readonly<Record<string, unknown>>, path: string): unknown {
  const segments = path.split(".").filter(Boolean);
  let current: unknown = data;
  for (const segment of segments) {
    if (!current || typeof current !== "object" || !(segment in current)) return undefined;
    current = (current as Record<string, unknown>)[segment];
  }
  return current;
}

export function listModulesWithDataBindings(): string[] {
  return Object.keys(MODULE_DATA_BINDINGS);
}
