import fs from 'fs';
import path from 'path';
import { Readable } from 'stream';

import type { StorageProvider } from './index';

const KEY_PATTERN = /^[a-f\d]{24}\/[a-f\d]{24}\/[a-f\d-]{36}\.[a-z\d]{1,5}$/;

/**
 * Stores files on the local disk. Suitable for development and single-server
 * deployments with a persistent disk; ephemeral hosts (e.g. many PaaS
 * containers) lose these files on redeploy, so use an object store there.
 */
export class LocalStorageProvider implements StorageProvider {
  private root: string;

  constructor(root?: string) {
    this.root = path.resolve(root || path.join(process.cwd(), 'uploads'));
  }

  /** Resolves a key to a path, refusing anything outside the root folder. */
  private resolve(key: string) {
    if (!KEY_PATTERN.test(key)) {
      throw new Error('Invalid storage key');
    }
    const resolved = path.resolve(this.root, key);
    if (!resolved.startsWith(this.root + path.sep)) {
      throw new Error('Invalid storage key');
    }
    return resolved;
  }

  async save(key: string, data: Buffer) {
    const filePath = this.resolve(key);
    await fs.promises.mkdir(path.dirname(filePath), { recursive: true });
    // "wx" never overwrites an existing file
    await fs.promises.writeFile(filePath, data, { flag: 'wx', mode: 0o600 });
  }

  async read(key: string): Promise<Readable> {
    const filePath = this.resolve(key);
    await fs.promises.access(filePath, fs.constants.R_OK);
    return fs.createReadStream(filePath);
  }

  async remove(key: string) {
    const filePath = this.resolve(key);
    await fs.promises.rm(filePath, { force: true });
  }

  async list() {
    const results: { key: string; modifiedAt: Date }[] = [];
    const walk = async (dir: string, prefix: string[]) => {
      let entries: fs.Dirent[] = [];
      try {
        entries = await fs.promises.readdir(dir, { withFileTypes: true });
      } catch {
        return;
      }
      await Promise.all(
        entries.map(async (entry) => {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory() && prefix.length < 2) {
            await walk(full, [...prefix, entry.name]);
          } else if (entry.isFile() && prefix.length === 2) {
            const key = [...prefix, entry.name].join('/');
            if (KEY_PATTERN.test(key)) {
              const stat = await fs.promises.stat(full);
              results.push({ key, modifiedAt: stat.mtime });
            }
          }
        })
      );
    };
    await walk(this.root, []);
    return results;
  }
}
