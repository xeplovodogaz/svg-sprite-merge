import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

/** A single icon that has been read off disk and normalised. */
export interface IconSource {
  id: string;
  file: string;
  viewBox: string;
  inner: string;
  bytes: number;
}

export interface SpriteOptions {
  prefix: string;
}

export interface SpriteResult {
  xml: string;
  icons: IconSource[];
}

const DEFAULT_VIEW_BOX = "0 0 24 24";
const OPEN_TAG = /<svg\b([^>]*)>/i;
const VIEW_BOX_ATTR = /viewBox\s*=\s*["']([^"']+)["']/i;

/** Lowercase, dash separated identifier derived from a file name. */
export function slugify(name: string): string {
  const base = name.replace(/\.svg$/i, "");
  const slug = base
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug.length > 0 ? slug : "icon";
}

/** Strip the XML prologue, doctype and comments some editors emit. */
export function stripPrologue(source: string): string {
  return source
    .replace(/<\?xml[^>]*\?>/gi, "")
    .replace(/<!DOCTYPE[^>]*>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .trim();
}

/** Read the viewBox from the root svg element, falling back to 24x24. */
export function readViewBox(source: string): string {
  const match = OPEN_TAG.exec(source);
  if (!match) return DEFAULT_VIEW_BOX;
  const attr = VIEW_BOX_ATTR.exec(match[1] ?? "");
  return attr ? attr[1].trim() : DEFAULT_VIEW_BOX;
}

/** Everything between the root svg tags, trimmed. */
export function readInner(source: string): string {
  const open = OPEN_TAG.exec(source);
  if (!open) return "";
  const start = (open.index ?? 0) + open[0].length;
  const end = source.toLowerCase().lastIndexOf("</svg>");
  if (end <= start) return "";
  return source.slice(start, end).trim();
}

/** Short stable digest used in the printed index. */
export function checksum(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex").slice(0, 12);
}

export function parseIcon(file: string, source: string): IconSource {
  const cleaned = stripPrologue(source);
  return {
    id: slugify(path.basename(file)),
    file: path.basename(file),
    viewBox: readViewBox(cleaned),
    inner: readInner(cleaned),
    bytes: Buffer.byteLength(cleaned, "utf8"),
  };
}

/** Read every .svg file in a directory, sorted by file name. */
export async function collectIcons(dir: string): Promise<IconSource[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = entries
    .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith(".svg"))
    .map((entry) => entry.name)
    .sort();
  const icons: IconSource[] = [];
  for (const name of files) {
    const raw = await readFile(path.join(dir, name), "utf8");
    const icon = parseIcon(name, raw);
    if (icon.inner.length === 0) {
      process.stderr.write(`skipping ${name}: no svg body found\n`);
      continue;
    }
    icons.push(icon);
  }
  return icons;
}

/**
 * Fold the parsed icons into one sprite document. Duplicate symbol ids are
 * dropped and the first occurrence wins, so file ordering determines output.
 */
export function buildSprite(icons: IconSource[], options: SpriteOptions): SpriteResult {
  const seen = new Set<string>();
  const emitted: IconSource[] = [];
  const lines: string[] = [
    '<svg xmlns="http://www.w3.org/2000/svg" style="display:none">',
  ];
  for (const icon of icons) {
    const symbolId = `${options.prefix}${icon.id}`;
    if (seen.has(symbolId)) continue;
    seen.add(symbolId);
    emitted.push(icon);
    lines.push(`  <symbol id="${symbolId}" viewBox="${icon.viewBox}">`);
    lines.push(`    ${icon.inner}`);
    lines.push("  </symbol>");
  }
  lines.push("</svg>");
  return { xml: `${lines.join("\n")}\n`, icons: emitted };
}

/** Fixed width table printed after a successful merge. */
export function renderIndex(icons: IconSource[], prefix: string): string {
  const header = [
    "symbol".padEnd(24),
    "viewBox".padEnd(12),
    "bytes".padStart(6),
    "sha256",
  ].join("  ");
  const rows = icons.map((icon) => {
    return [
      `${prefix}${icon.id}`.padEnd(24),
      icon.viewBox.padEnd(12),
      String(icon.bytes).padStart(6),
      checksum(icon.inner),
    ].join("  ");
  });
  return [header, "-".repeat(header.length), ...rows].join("\n");
}
