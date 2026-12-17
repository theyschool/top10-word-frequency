# Top-10 Word Frequency Sprint

[![make.fun](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![rank](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/theyschool/top10-word-frequency/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![reward](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/theyschool/top10-word-frequency/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)

Entry for the make.fun bounty
[Fastest Top-10 Word Frequency Sprint in Node](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636).

`main.ts` (plain JavaScript, Node 22 standard library only) reads the single
`/input/<id>.in` file — or `$MAKEFUN_INPUT_DIR` when set — counts lowercase
`a-z` words separated by whitespace, and writes the ten most frequent to
`/output/<id>.out` as `<word> <count>`, count descending, ties in ascending
lexicographic order. With fewer than ten distinct words, all are written.

## How it is fast

One pass over the raw `Buffer` with a custom open-addressing hash table keyed
by spans into the buffer, so no string is allocated per word occurrence.
Words of up to 11 letters pack exactly into a base-27 `Number`
(27^11 < 2^53; digits 1..26, so the value also encodes the length), which
serves as both the hash input and an exact identity check. Longer words use
an FNV-1a hash plus a full byte-by-byte comparison, so hash collisions never
merge distinct words, and words of any length (the tests use 3,000 letters)
count correctly. The best ten are kept by insertion, comparing
lexicographically only on count ties.

Against a `Map`-based reference (split/match + count + sort) this runs
roughly 4–6× faster on the 1.37 MB practice text (~15–20 ms in-process on a
shared vCPU, Node startup excluded).

## Tests

`node test.mjs` checks the program against a naive reference on randomized
corpora (ties, `constructor`, 3,000-letter words, mixed whitespace, fewer
than ten distinct words, empty input) and times a ~4 MB input. The kit's
public examples, including the practice case, also pass byte-for-byte.
