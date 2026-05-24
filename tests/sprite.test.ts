import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  buildSprite,
  collectIcons,
  parseIcon,
  readInner,
  readViewBox,
  renderIndex,
  slugify,
  stripPrologue,
} from "../src/sprite.ts";
import { parseCli } from "../src/cli.ts";

const HOME_ICON = `<?xml version="1.0" encoding="UTF-8"?>
<!-- exported from the design tool -->
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
  <path d="M3 11l9-8 9 8v9h-6v-6H9v6H3z"/>
</svg>
`;

const BARE_ICON = `<svg xmlns="http://www.w3.org/2000/svg"><circle cx="8" cy="8" r="6"/></svg>`;

test("slugify lowercases and dashes", () => {
  assert.equal(slugify("Arrow_Left.svg"), "arrow-left");
  assert.equal(slugify("Check 24.svg"), "check-24");
  assert.equal(slugify("___.svg"), "icon");
});

test("stripPrologue drops prologue and comments", () => {
  const cleaned = stripPrologue(HOME_ICON);
  assert.ok(!cleaned.includes("<?xml"));
  assert.ok(!cleaned.includes("design tool"));
  assert.ok(cleaned.startsWith("<svg"));
});

test("readViewBox falls back to 24x24", () => {
  assert.equal(readViewBox(stripPrologue(HOME_ICON)), "0 0 24 24");
  assert.equal(readViewBox(BARE_ICON), "0 0 24 24");
});

test("readInner keeps markup only", () => {
  const inner = readInner(stripPrologue(HOME_ICON));
  assert.ok(inner.startsWith("<path"));
  assert.ok(inner.endsWith("/>"));
  assert.equal(readInner("not an svg"), "");
});

test("parseIcon records id and size", () => {
  const icon = parseIcon("Home.svg", HOME_ICON);
  assert.equal(icon.id, "home");
  assert.equal(icon.file, "Home.svg");
  assert.ok(icon.bytes > 0);
});

test("buildSprite emits one symbol per icon", () => {
  const icons = [parseIcon("home.svg", HOME_ICON), parseIcon("dot.svg", BARE_ICON)];
  const sprite = buildSprite(icons, { prefix: "icon-" });
  assert.equal(sprite.icons.length, 2);
  assert.ok(sprite.xml.includes('<symbol id="icon-home" viewBox="0 0 24 24">'));
  assert.ok(sprite.xml.includes('<symbol id="icon-dot"'));
  assert.ok(sprite.xml.endsWith("</svg>\n"));
});

test("buildSprite skips duplicate ids", () => {
  const icons = [parseIcon("home.svg", HOME_ICON), parseIcon("home.svg", BARE_ICON)];
  const sprite = buildSprite(icons, { prefix: "icon-" });
  assert.equal(sprite.icons.length, 1);
  assert.equal(sprite.xml.match(/<symbol /g)?.length, 1);
});

test("renderIndex prints header and digest", () => {
  const icons = [parseIcon("home.svg", HOME_ICON)];
  const table = renderIndex(icons, "icon-");
  const lines = table.split("\n");
  assert.equal(lines.length, 3);
  assert.ok(lines[0].startsWith("symbol"));
  assert.ok(lines[2].startsWith("icon-home"));
  assert.match(lines[2], /[0-9a-f]{12}$/);
});

test("collectIcons reads sorted svg files", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "sprite-"));
  try {
    await writeFile(path.join(dir, "b.svg"), BARE_ICON, "utf8");
    await writeFile(path.join(dir, "a.svg"), HOME_ICON, "utf8");
    await writeFile(path.join(dir, "notes.txt"), "ignore me", "utf8");
    const icons = await collectIcons(dir);
    assert.deepEqual(icons.map((icon) => icon.id), ["a", "b"]);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("parseCli applies defaults and overrides", () => {
  const defaults = parseCli(["icons"]);
  assert.equal(defaults?.out, "sprite.svg");
  assert.equal(defaults?.prefix, "icon-");
  assert.equal(defaults?.quiet, false);
  const custom = parseCli(["icons", "--out", "out.svg", "--prefix", "glyph-", "--quiet"]);
  assert.equal(custom?.out, "out.svg");
  assert.equal(custom?.prefix, "glyph-");
  assert.equal(custom?.quiet, true);
  assert.equal(parseCli(["--help"]), null);
});

test("parseCli rejects a missing directory", () => {
  assert.throws(() => parseCli(["--out", "sprite.svg"]), /missing icons directory/);
});
