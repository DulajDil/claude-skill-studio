import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const parts = (v: string) => v.replace(/^v/, '').split('.').map(Number);

/**
 * The nvm Node that a repo's `.nvmrc` (or `.node-version`) asks for, as a bin directory to put first on PATH.
 * The console itself may run another Node, and agents would otherwise inherit it for tests and builds.
 */
export async function repoNode(dir: string): Promise<{ version: string; bin: string } | undefined> {
  let wanted = '';
  for (const file of ['.nvmrc', '.node-version']) {
    wanted = (await fs.readFile(path.join(dir, file), 'utf8').catch(() => '')).trim();
    if (wanted) break;
  }
  if (!/^v?\d+(\.\d+){0,2}$/.test(wanted)) return undefined;
  const root = path.join(process.env.NVM_DIR ?? path.join(os.homedir(), '.nvm'), 'versions/node');
  const want = parts(wanted);
  const match = (await fs.readdir(root).catch(() => [] as string[]))
    .filter((v) => /^v\d+\.\d+\.\d+$/.test(v) && want.every((n, i) => parts(v)[i] === n))
    .sort((a, b) => {
      const [x, y] = [parts(a), parts(b)];
      return y[0] - x[0] || y[1] - x[1] || y[2] - x[2];
    })[0];
  return match ? { version: match, bin: path.join(root, match, 'bin') } : undefined;
}
