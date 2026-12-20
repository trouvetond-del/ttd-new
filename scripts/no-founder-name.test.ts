import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

// Règle du propriétaire : le nom du fondateur n'apparaît nulle part sur le site ni dans les emails.
const forbidden = new RegExp(['na' + 'chi', 'hei' + 'kel'].join('|'), 'i');
const roots = ['src', 'public', 'supabase', 'scripts', 'index.html'];
const skip = /\.(png|jpe?g|webp|gif|ico|mp4|mp3|woff2?|pdf|zip)$|\.test\.[cm]?[jt]sx?$/i;

function walk(path: string, out: string[]) {
  const s = statSync(path, { throwIfNoEntry: false });
  if (!s) return;
  if (s.isDirectory()) {
    if (/node_modules|\.git$|dist$/.test(path)) return;
    for (const f of readdirSync(path)) walk(join(path, f), out);
  } else if (!skip.test(path)) out.push(path);
}

describe('nom du fondateur', () => {
  test('absent de toutes les pages, emails et scripts du site', () => {
    const files: string[] = [];
    for (const r of roots) walk(r, files);
    expect(files.length).toBeGreaterThan(50);
    const hits = files.filter((f) => forbidden.test(readFileSync(f, 'utf8')));
    expect(hits).toEqual([]);
  });
});
