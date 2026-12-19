import type { JSONContent } from "@tiptap/core";
import { VARIABLE_SOURCE } from "../template";

/**
 * Templates are plain text; the editor holds one paragraph per line, with each `{{path}}`
 * as an atomic variable node. The mapping is lossless, so blank lines survive a round trip.
 */
function lineToInline(line: string): JSONContent[] | undefined {
  const parts: JSONContent[] = [];
  let last = 0;
  for (const match of line.matchAll(new RegExp(VARIABLE_SOURCE, "g"))) {
    const index = match.index ?? 0;
    if (index > last) parts.push({ type: "text", text: line.slice(last, index) });
    parts.push({ type: "variable", attrs: { path: match[1] } });
    last = index + match[0].length;
  }
  if (last < line.length) parts.push({ type: "text", text: line.slice(last) });
  return parts.length ? parts : undefined;
}

export function textToDoc(text: string): JSONContent {
  return {
    type: "doc",
    content: text.replace(/\r\n?/g, "\n").split("\n").map((line) => ({ type: "paragraph", content: lineToInline(line) })),
  };
}

export const BLOCK_SEPARATOR = "\n";
