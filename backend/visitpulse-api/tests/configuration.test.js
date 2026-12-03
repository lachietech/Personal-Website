import test from "node:test";
import assert from "node:assert/strict";
import { parseAnalyticsSetting } from "../utils/configuration.js";

test("analytics configuration accepts trailing commas without changing string values", () => {
  assert.deepEqual(
    parseAnalyticsSetting('{"site": ["https://example.com", ], }'),
    { site: ["https://example.com"] },
  );
  const value = {
    site: ['literal ,} and ,] and \\"quoted"', "https://example.com,}"],
    nested: { name: "last" },
  };
  assert.deepEqual(parseAnalyticsSetting(JSON.stringify(value)), value);
  assert.deepEqual(
    parseAnalyticsSetting(JSON.stringify(value).replace(/}$/, ",\n}")),
    value,
  );
});

test("analytics configuration still rejects malformed settings instead of evaluating them", () => {
  for (const value of [
    '{,}',
    '[,]',
    '{"site":,}',
    '{"site": "unterminated}',
    "{site:[]}",
    '{"site": []} trailing',
    '{"site": /*comment*/ []}',
    '{"site": ["https://example.com" "https://other.example"]}',
  ])
    assert.throws(() => parseAnalyticsSetting(value), SyntaxError);
});
