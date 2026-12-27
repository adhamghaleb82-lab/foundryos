import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

/**
 * After a build, list every emitted file inside dist/sw.js so the whole game is
 * cached on first load. The version is a hash of the contents, so a new deploy
 * always replaces the old cache and an identical one never does.
 */
const precacheServiceWorker = (): Plugin => {
  let outDir = 'dist';
  const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      return statSync(path).isDirectory() ? walk(path) : [path];
    });
  return {
    name: 'foundryos-precache',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const swPath = join(outDir, 'sw.js');
      const files = walk(outDir).filter((f) => f !== swPath && !f.endsWith('.map'));
      const hash = createHash('sha256');
      for (const file of files) hash.update(relative(outDir, file)).update(readFileSync(file));
      const template = readFileSync(swPath, 'utf8');
      hash.update(template);
      const urls = files.map((f) => `./${relative(outDir, f).replaceAll('\\', '/')}`).sort();
      const filled = template
        .replace("'__VERSION__'", JSON.stringify(hash.digest('hex').slice(0, 12)))
        .replace("['__PRECACHE__']", JSON.stringify(urls));
      if (filled.includes('__PRECACHE__') || filled.includes('__VERSION__')) throw new Error('Service worker placeholders were not replaced.');
      writeFileSync(swPath, filled);
    },
  };
};

export default defineConfig({
  /**
   * Relative by default, so the same build works at a domain root, at
   * username.github.io/any-repo-name/ and after a repo rename. Set BASE_PATH only
   * if you need absolute URLs.
   */
  base: process.env.BASE_PATH ?? './',
  plugins: [react(), tailwindcss(), precacheServiceWorker()],
  build: { target: ['es2022', 'safari16.4'] },
});
