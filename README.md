# svg-sprite-merge

A small command line tool that folds a directory of SVG icon files into a
single symbol sprite. It exists for design systems where icons arrive as
individual exports but the runtime wants one cached asset.

## What it does

- Reads every `.svg` file in the given directory, sorted by file name so output is stable across machines.
- Extracts the root `viewBox` and the inner markup of each file; missing viewBox defaults to `0 0 24 24`.
- Emits one `<symbol>` per icon inside a hidden root `<svg>`, using the file name as the id plus an optional prefix.
- Skips duplicate symbol ids and keeps the first occurrence.
- Prints an index table with symbol id, viewBox, byte size and a short sha256 of the inner markup.

## Usage

```
node --experimental-strip-types src/cli.ts icons/ --out sprite.svg
```

Sample index:

```
symbol                    viewBox         bytes  sha256
-----------------------------------------------------------
icon-arrow-left           0 0 24 24         214  9f2c1a77b0de
icon-check                0 0 16 16         118  41ab0c9d3e52
```

Flags:

- `--out <file>` output path for the sprite, defaults to `sprite.svg`
- `--prefix <text>` prepended to every symbol id, defaults to `icon-`
- `--quiet` suppress the index table

## Known limits

- Files without an `<svg>` root or with an empty body are skipped with a warning on stderr.
- Nested `<svg>` elements are not flattened; flatten them upstream first.
- Ids are derived from file names only, so two directories with the same base name collide.

## Tests

```
npm test
```
