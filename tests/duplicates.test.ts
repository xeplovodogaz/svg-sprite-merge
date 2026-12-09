import assert from "node:assert/strict";
import test from "node:test";

import { buildSprite, renderIndex } from "../src/sprite.ts";
import type { IconSource } from "../src/sprite.ts";

function icon(id: string): IconSource {
  return {
    id,
    file: `${id}.svg`,
    viewBox: "0 0 24 24",
    inner: `<path d="M0 0h${id.length}v1z"/>`,
    bytes: 24,
  };
}

test("colliding ids emit once", () => {
  const sprite = buildSprite([icon("home"), icon("home"), icon("dot")], {
    prefix: "icon-",
  });
  assert.equal(sprite.icons.length, 2);
  assert.equal(sprite.xml.match(/<symbol /g)?.length, 2);
});

test("index rows follow emitted icons", () => {
  const sprite = buildSprite([icon("home"), icon("home")], { prefix: "glyph-" });
  const rows = renderIndex(sprite.icons, "glyph-").split("\n").slice(2);
  assert.equal(rows.length, 1);
  assert.ok(rows[0].startsWith("glyph-home"));
});
