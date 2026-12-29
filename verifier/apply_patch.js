'use strict';

/**
 * Minimal, zero-dependency unified diff patch applier (compatible with `git apply` a/ b/ prefixes).
 * Used so offline containers (node:20-alpine without git) can apply reference.patch / alternative.patch.
 * Note: scripts also test `git apply` explicitly when git is present.
 */

const fs = require('fs');
const path = require('path');

function stripPrefix(filePath) {
  if (filePath.startsWith('a/') || filePath.startsWith('b/')) return filePath.slice(2);
  return filePath;
}

function parsePatch(text) {
  const rawLines = text.split(/\r?\n/);
  const files = [];
  let current = null;
  let hunk = null;
  for (let i = 0; i < rawLines.length; i += 1) {
    const line = rawLines[i];
    if (line.startsWith('--- ')) {
      const oldFile = line.slice(4).trim().split(/\s+/)[0];
      const next = rawLines[i + 1] || '';
      const newFile = next.startsWith('+++ ') ? next.slice(4).trim().split(/\s+/)[0] : oldFile;
      current = { oldPath: stripPrefix(oldFile), newPath: stripPrefix(newFile), hunks: [] };
      files.push(current);
      if (next.startsWith('+++ ')) i += 1;
      hunk = null;
    } else if (line.startsWith('@@ ') && current) {
      const m = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(line);
      if (!m) throw new Error(`Malformed hunk header: ${line}`);
      hunk = {
        oldStart: Number(m[1]),
        oldCount: m[2] === undefined ? 1 : Number(m[2]),
        newStart: Number(m[3]),
        newCount: m[4] === undefined ? 1 : Number(m[4]),
        lines: [],
      };
      current.hunks.push(hunk);
    } else if (hunk) {
      if (line.startsWith('\\')) continue;
      if (line.length === 0) continue;
      const tag = line[0];
      if (tag === ' ' || tag === '-' || tag === '+') {
        hunk.lines.push({ tag, text: line.slice(1) });
      }
    }
  }
  return files;
}

function applyPatchToDir(targetDir, patchText) {
  const files = parsePatch(patchText);
  for (const file of files) {
    const targetPath = path.resolve(targetDir, file.newPath);
    if (!targetPath.startsWith(path.resolve(targetDir))) {
      throw new Error(`Unsafe patch path outside targetDir: ${file.newPath}`);
    }
    const origText = fs.existsSync(targetPath) ? fs.readFileSync(targetPath, 'utf8') : '';
    const origLines = origText.replace(/\r\n/g, '\n').split('\n');
    if (origLines[origLines.length - 1] === '') origLines.pop();

    const outLines = [];
    let cursor = 0;
    for (const h of file.hunks) {
      const hStart = Math.max(0, h.oldStart - 1);
      while (cursor < hStart) {
        outLines.push(origLines[cursor]);
        cursor += 1;
      }
      for (const entry of h.lines) {
        if (entry.tag === ' ') {
          if (origLines[cursor] !== entry.text) {
            throw new Error(`Context mismatch in ${file.newPath} near line ${cursor + 1}:\nexpected: ${entry.text}\nactual:   ${origLines[cursor]}`);
          }
          outLines.push(entry.text);
          cursor += 1;
        } else if (entry.tag === '-') {
          if (origLines[cursor] !== entry.text) {
            throw new Error(`Deletion mismatch in ${file.newPath} near line ${cursor + 1}`);
          }
          cursor += 1;
        } else if (entry.tag === '+') {
          outLines.push(entry.text);
        }
      }
    }
    while (cursor < origLines.length) {
      outLines.push(origLines[cursor]);
      cursor += 1;
    }
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    fs.writeFileSync(targetPath, outLines.join('\n') + '\n', 'utf8');
  }
  return files.length;
}

module.exports = { parsePatch, applyPatchToDir };

if (require.main === module) {
  const [, , targetDir, patchFile] = process.argv;
  if (!targetDir || !patchFile) {
    console.error('Usage: node apply_patch.js <targetDir> <patchFile>');
    process.exit(2);
  }
  const n = applyPatchToDir(targetDir, fs.readFileSync(patchFile, 'utf8'));
  console.log(`Applied ${n} file patch(es) to ${targetDir}`);
}
