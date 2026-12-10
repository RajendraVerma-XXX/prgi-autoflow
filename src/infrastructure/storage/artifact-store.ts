import fs from "node:fs";
import path from "node:path";

export class ArtifactStore {
  private readonly root: string;

  constructor(root = path.resolve(process.cwd(), "artifacts")) {
    this.root = path.resolve(root);
    fs.mkdirSync(this.root, { recursive: true });
  }

  resolve(relativePath: string): string {
    const target = path.resolve(this.root, relativePath);
    if (target !== this.root && !target.startsWith(`${this.root}${path.sep}`)) {
      throw new Error("Artifact path escapes the artifacts directory");
    }
    return target;
  }

  exists(relativePath: string): boolean {
    return fs.existsSync(this.resolve(relativePath));
  }

  writeText(relativePath: string, content: string): string {
    const target = this.resolve(relativePath);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content, "utf8");
    return target;
  }

  writeJson<T>(relativePath: string, value: T): string {
    return this.writeText(relativePath, `${JSON.stringify(value, null, 2)}\n`);
  }

  readJson<T>(relativePath: string): T | undefined {
    const target = this.resolve(relativePath);
    if (!fs.existsSync(target)) return undefined;
    return JSON.parse(fs.readFileSync(target, "utf8")) as T;
  }

  copy(sourcePath: string, relativePath: string): string {
    const source = path.resolve(sourcePath);
    if (!fs.existsSync(source)) throw new Error(`Artifact source does not exist: ${source}`);
    const target = this.resolve(relativePath);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(source, target);
    return target;
  }
}
