import { execFileSync } from 'node:child_process';
import { lstatSync } from 'node:fs';

// npm ci replaces node_modules, so leave existing installs and workspace links untouched.
if (!lstatSync('node_modules', { throwIfNoEntry: false })) {
  execFileSync(process.execPath, [
    process.env.npm_execpath, 'ci', '--ignore-scripts', '--no-audit', '--no-fund',
  ], { stdio: 'inherit' });
}
