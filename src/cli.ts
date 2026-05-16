import { writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";

import { buildSprite, collectIcons, renderIndex } from "./sprite.ts";

const HELP = `usage: sprite <icons-dir> [options]

  --out <file>      sprite output path (default: sprite.svg)
  --prefix <text>   symbol id prefix (default: icon-)
  --quiet           do not print the index table
  --help            show this message
`;

export interface CliOptions {
  dir: string;
  out: string;
  prefix: string;
  quiet: boolean;
}

/** Parse argv; returns null when the help text should be printed. */
export function parseCli(argv: string[]): CliOptions | null {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      out: { type: "string", default: "sprite.svg" },
      prefix: { type: "string", default: "icon-" },
      quiet: { type: "boolean", default: false },
      help: { type: "boolean", default: false },
    },
  });
  if (values.help) return null;
  const dir = positionals[0];
  if (!dir) {
    throw new Error("missing icons directory");
  }
  return {
    dir,
    out: String(values.out),
    prefix: String(values.prefix),
    quiet: Boolean(values.quiet),
  };
}

export async function run(argv: string[]): Promise<number> {
  let options: CliOptions | null;
  try {
    options = parseCli(argv);
  } catch (error) {
    process.stderr.write(`${(error as Error).message}\n`);
    return 2;
  }
  if (!options) {
    process.stdout.write(HELP);
    return 0;
  }
  const icons = await collectIcons(options.dir);
  if (icons.length === 0) {
    process.stderr.write(`no svg files found in ${options.dir}\n`);
    return 1;
  }
  const sprite = buildSprite(icons, { prefix: options.prefix });
  await writeFile(options.out, sprite.xml, "utf8");
  if (!options.quiet) {
    process.stdout.write(`${renderIndex(sprite.icons, options.prefix)}\n`);
  }
  process.stdout.write(
    `${sprite.icons.length} symbols written to ${path.basename(options.out)}\n`,
  );
  return 0;
}

const entry = process.argv[1] ? pathToFileURL(process.argv[1]).href : "";
if (import.meta.url === entry) {
  run(process.argv.slice(2)).then((code) => process.exit(code));
}
