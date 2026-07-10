import { Injectable } from '@nestjs/common';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { ObjectStorage } from '../documents.ports';

/**
 * Local-filesystem stand-in for the GCS adapter (spec 1.1 / 6.1). Keeps the exact
 * quarantine -> promote lifecycle so the swap to a real GCS bucket is a drop-in later.
 * Files live under DOCFLOW_STORAGE_DIR (default ./.storage): quarantine/ then documents/.
 */
@Injectable()
export class LocalObjectStorage implements ObjectStorage {
  private readonly root = process.env.DOCFLOW_STORAGE_DIR ?? join(process.cwd(), '.storage');

  async putQuarantine(input: { key: string; body: Buffer; contentType: string }): Promise<{ url: string }> {
    const path = join(this.root, input.key);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, input.body);
    return { url: input.key };
  }

  async promoteFromQuarantine(key: string): Promise<{ url: string }> {
    // Move quarantine/<clientId>/<uuid> -> documents/<clientId>/<uuid>
    const publicKey = key.replace(/^quarantine\//, 'documents/');
    const from = join(this.root, key);
    const to = join(this.root, publicKey);
    await mkdir(dirname(to), { recursive: true });
    await rename(from, to);
    return { url: `local://${publicKey}` };
  }

  async deleteQuarantine(key: string): Promise<void> {
    await rm(join(this.root, key), { force: true });
  }
}
