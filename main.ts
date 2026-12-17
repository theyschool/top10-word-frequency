// Fastest Top-10 Word Frequency Sprint (make.fun) — Node 22, stdlib only.
//
// Reads the single /input/<id>.in (or $MAKEFUN_INPUT_DIR), counts lowercase
// a-z words separated by whitespace, writes the ten most frequent to
// /output/<id>.out as "<word> <count>", count descending, ties in ascending
// lexicographic (byte) order. Fewer than ten distinct words: all are written.
//
// Speed: one pass over the raw Buffer with a custom open-addressing hash
// table keyed by spans into the buffer — no string is allocated per word
// occurrence. Words of <= 11 letters pack exactly into a base-27 Number
// (27^11 < 2^53, digits 1..26 so the value also encodes the length), which
// serves as both hash input and exact identity check. Longer words fall
// back to an FNV-1a hash plus a full byte-by-byte comparison, so hash
// collisions never merge distinct words.
const fs = require('fs');

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const name = fs.readdirSync(inDir).find((f) => f.endsWith('.in'));
const buf = fs.readFileSync(inDir + '/' + name);
const L = buf.length;

// Hash table sized from the input; distinct words are at most L/2, and the
// table grows (rehashing from stored hashes) if the load would pass 1/2.
// Sizing to roughly one slot per four input bytes (average word plus its
// separator is longer than that in practice) keeps the load low enough
// that linear probes stay short, and usually avoids a mid-scan rehash
// entirely; the 2^20 cap bounds the table at 4 MiB for huge inputs,
// where the distinct-word count saturates long before the input does.
let cap = 1 << 14;
while (cap < L / 4 && cap < 1 << 20) cap *= 2;
let mask = cap - 1;
let table = new Int32Array(cap); // entry index + 1, 0 = empty

// Entry arrays start proportional to the table (load <= 1/2 means at most
// cap/2 entries before the first rehash), so growEntries rarely runs.
let ecap = Math.max(1 << 16, cap >> 1);
let starts = new Int32Array(ecap); // span start in buf
let lens = new Int32Array(ecap);
let counts = new Int32Array(ecap);
let hashes = new Uint32Array(ecap);
let keys = new Float64Array(ecap); // packed key for len <= 11, else -1
let n = 0; // distinct words

function growTable() {
  cap *= 2;
  mask = cap - 1;
  table = new Int32Array(cap);
  for (let e = 0; e < n; e++) {
    let p = hashes[e] & mask;
    while (table[p]) p = (p + 1) & mask;
    table[p] = e + 1;
  }
}
function growEntries() {
  ecap *= 2;
  const a = new Int32Array(ecap), b = new Int32Array(ecap),
    c = new Int32Array(ecap), d = new Uint32Array(ecap),
    f = new Float64Array(ecap);
  a.set(starts); b.set(lens); c.set(counts); d.set(hashes); f.set(keys);
  starts = a; lens = b; counts = c; hashes = d; keys = f;
}

let st = -1; // start of current word, -1 between words
let k = 0; // base-27 packing of the current word's first 11 letters
for (let i = 0; i <= L; i++) {
  const c = i < L ? buf[i] : 32; // sentinel whitespace flushes the last word
  if (c >= 97 && c <= 122) {
    if (st < 0) { st = i; k = 0; }
    if (i - st < 11) k = k * 27 + (c - 96);
  } else if (st >= 0) {
    const len = i - st;
    let hh;
    if (len <= 11) {
      // Mix both 32-bit halves of the packed key (k < 27^11 < 2^51):
      // folding only a shifted copy left words sharing a suffix probing
      // from nearby slots. The xor-shift avalanche spreads the result
      // over the whole table mask.
      hh = Math.imul((k % 4294967296) ^
        Math.imul(Math.floor(k / 4294967296), 0x9e3779b1), 2654435761);
      hh ^= hh >>> 15;
    } else {
      hh = 2166136261;
      for (let j = st; j < i; j++) hh = Math.imul(hh ^ buf[j], 16777619);
      hh ^= hh >>> 13; // FNV low bits are weak; avalanche before masking
      hh = Math.imul(hh, 0x5bd1e995);
      hh ^= hh >>> 15;
    }
    let p = hh & mask;
    for (;;) {
      const e = table[p] - 1;
      if (e < 0) {
        if (n * 2 > cap) { growTable(); p = hh & mask; continue; }
        if (n === ecap) growEntries();
        starts[n] = st; lens[n] = len; counts[n] = 1;
        hashes[n] = hh; keys[n] = len <= 11 ? k : -1;
        table[p] = ++n;
        break;
      }
      if (hashes[e] === (hh >>> 0) && lens[e] === len) {
        if (len <= 11) {
          if (keys[e] === k) { counts[e]++; break; }
        } else {
          let eq = true;
          const s0 = starts[e];
          for (let j = 0; j < len; j++) {
            if (buf[s0 + j] !== buf[st + j]) { eq = false; break; }
          }
          if (eq) { counts[e]++; break; }
        }
      }
      p = (p + 1) & mask;
    }
    st = -1;
  }
}

// Keep the best ten, sorted by count desc then lexicographic asc. A
// candidate only needs a lexicographic comparison when its count ties the
// current 10th place (or while inserting), and comparisons read spans
// straight from the buffer.
function lexLess(a, b) {
  const la = lens[a], lb = lens[b], m = la < lb ? la : lb;
  const sa = starts[a], sb = starts[b];
  for (let j = 0; j < m; j++) {
    const d = buf[sa + j] - buf[sb + j];
    if (d) return d < 0;
  }
  return la < lb;
}
const best = [];
for (let e = 0; e < n; e++) {
  const c = counts[e];
  if (best.length === 10) {
    const w = best[9];
    if (c < counts[w] || (c === counts[w] && !lexLess(e, w))) continue;
  }
  let at = best.length < 9 ? best.length : 9;
  while (at > 0) {
    const o = best[at - 1];
    if (counts[o] > c || (counts[o] === c && lexLess(o, e))) break;
    at--;
  }
  best.splice(at, 0, e);
  if (best.length > 10) best.pop();
}

let out = '';
for (const e of best) {
  out += buf.toString('ascii', starts[e], starts[e] + lens[e]) +
    ' ' + counts[e] + '\n';
}
fs.writeFileSync(outDir + '/' + name.slice(0, -3) + '.out', out);
