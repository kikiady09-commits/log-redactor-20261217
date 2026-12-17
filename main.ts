// Log secret redactor: mask API keys, emails and card numbers in a log,
// in that exact order, leaving every other byte untouched.
//
// The three patterns are JavaScript regexes applied to the whole text with
// replace and the g flag, keys first, then emails on the key-redacted text,
// then cards on the result. Using the literal patterns is what makes the
// edge cases come out right for free: a key can start inside a word
// (disk_usage_bytes_total -> di[KEY]), an email's domain backtracks until a
// dot and two letters end it (a@b.co1 -> [EMAIL]1), a key inside an email
// breaks the email, and a card right after an email becomes matchable once
// the email is [EMAIL] because "]" before a digit is a word boundary.
//
// One run handles one test: read the only .in file in the input directory,
// write the sanitized text to the same-named .out file in the output
// directory. The directories come from MAKEFUN_INPUT_DIR /
// MAKEFUN_OUTPUT_DIR (grade-local's process driver) and fall back to
// /input and /output (the grader's mounts).
//
// The file is read and written as latin1, not UTF-8. Every character the
// patterns name is ASCII and no match can contain a non-ASCII character,
// so working byte-per-character gives exactly the same matches as working
// on the decoded text: a byte >= 0x80 becomes a character U+0080..U+00FF,
// which is not a word character just like the multi-byte character it came
// from, so \b behaves identically, and writing latin1 restores every
// untouched byte exactly (CR LF, a missing final line end, emoji split
// across any offset). It skips UTF-8 decode/encode of the whole log, which
// measured ~16% faster than the UTF-8 version on the 1.8 MB practice log
// (75 ms vs 89 ms median) with byte-identical output.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

const inDir = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

for (const file of readdirSync(inDir)) {
  if (!file.endsWith('.in')) continue;
  const clean = readFileSync(inDir + '/' + file, 'latin1')
    .replace(/(sk|pk|mfk)_[A-Za-z0-9_-]{12,}/g, '[KEY]')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[EMAIL]')
    .replace(/\b(?:\d{4}[- ]?){3}\d{4}\b/g, '[CARD]');
  const out = outDir + '/' + file.slice(0, -3) + '.out';
  try {
    writeFileSync(out, clean, 'latin1');
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
    mkdirSync(outDir, { recursive: true }); // output dir not mounted yet
    writeFileSync(out, clean, 'latin1');
  }
}
