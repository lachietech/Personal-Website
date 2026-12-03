// Operator settings accept a trailing comma after the last object/array item.
// Walk strings explicitly so commas inside origin strings are never rewritten.
export function parseAnalyticsSetting(value) {
  let result = "";
  let quoted = false;
  let escaped = false;
  for (let index = 0; index < value.length; index++) {
    const char = value[index];
    if (quoted) {
      result += char;
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') quoted = false;
      continue;
    }
    if (char === '"') quoted = true;
    if (char === ",") {
      let next = index + 1;
      while (/\s/.test(value[next] || "") && next < value.length) next++;
      const previous = result.trimEnd().at(-1);
      if (
        previous &&
        !["[", "{", ":", ","].includes(previous) &&
        (value[next] === "}" || value[next] === "]")
      )
        continue;
    }
    result += char;
  }
  return JSON.parse(result);
}
