import fs from "node:fs";
import path from "node:path";

export class JsonStore {
  constructor(private readonly root = path.resolve(process.cwd(), "artifacts")) {}

  read<T>(name: string): T | undefined {
    const file = this.resolve(name);
    if (!fs.existsSync(file)) return undefined;
    try {
      return JSON.parse(fs.readFileSync(file, "utf8")) as T;
    } catch (error) {
      throw new Error(`Invalid JSON artifact ${file}: ${(error as Error).message}`);
    }
  }

  write<T>(name: string, value: T): string {
    const file = this.resolve(name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(value, null, 2), "utf8");
    return file;
  }

  private resolve(name: string): string {
    const target = path.resolve(this.root, name);
    if (!target.startsWith(`${this.root}${path.sep}`)) throw new Error("Artifact path escapes the artifacts directory");
    return target;
  }
}
