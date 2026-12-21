/**
 * `{{ path }}` templates, mirroring `app/prompts/template.py`; keep the two in step.
 *
 * A path is a built-in value (`caller_name`, `agent_name`, ...) or a dot path into the context
 * JSON, with list indexes as segments (`data.accounts.0.lender`).
 */

export const VARIABLE_SOURCE = String.raw`\{\{\s*([\w.\-]+)\s*\}\}`;
const variablePattern = () => new RegExp(VARIABLE_SOURCE, "g");

export type TemplateValues = Readonly<Record<string, unknown>>;
export type JsonKind = "object" | "array" | "string" | "number" | "boolean" | "null";

type Lookup = { found: true; value: unknown } | { found: false };

function walk(context: unknown, path: string): Lookup {
  let current: unknown = context;
  for (const segment of path.split(".")) {
    if (Array.isArray(current)) {
      if (!/^\d+$/.test(segment) || Number(segment) >= current.length) return { found: false };
      current = current[Number(segment)];
    } else if (current !== null && typeof current === "object") {
      if (!Object.hasOwn(current, segment)) return { found: false };
      current = (current as Record<string, unknown>)[segment];
    } else {
      return { found: false };
    }
  }
  return { found: true, value: current };
}

/** Built-in values win over context paths, as on the backend. */
export function lookupVariable(path: string, values: TemplateValues, context: unknown): Lookup {
  if (Object.hasOwn(values, path)) return { found: true, value: values[path] };
  return walk(context ?? {}, path);
}

export function formatValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return JSON.stringify(value, null, 2);
}

export function extractVariables(template: string): string[] {
  const seen = new Set<string>();
  for (const match of template.matchAll(variablePattern())) seen.add(match[1]);
  return [...seen];
}

export function unresolvedVariables(template: string, values: TemplateValues, context: unknown): string[] {
  return extractVariables(template).filter((path) => !lookupVariable(path, values, context).found);
}

export type TemplateSegment =
  | { type: "text"; text: string }
  | { type: "variable"; path: string; found: boolean; value: unknown };

/** Splits a template into literal text and variables, resolving each variable. */
export function segmentTemplate(template: string, values: TemplateValues, context: unknown): TemplateSegment[] {
  const segments: TemplateSegment[] = [];
  let last = 0;
  for (const match of template.matchAll(variablePattern())) {
    const index = match.index ?? 0;
    if (index > last) segments.push({ type: "text", text: template.slice(last, index) });
    const path = match[1];
    const lookup = lookupVariable(path, values, context);
    segments.push({ type: "variable", path, found: lookup.found, value: lookup.found ? lookup.value : undefined });
    last = index + match[0].length;
  }
  if (last < template.length) segments.push({ type: "text", text: template.slice(last) });
  return segments;
}

/** Plain-text render, as the agent will receive it. Unresolved variables stay as `{{path}}`. */
export function renderTemplate(template: string, values: TemplateValues, context: unknown): string {
  return segmentTemplate(template, values, context)
    .map((segment) =>
      segment.type === "text" ? segment.text : segment.found ? formatValue(segment.value) : `{{${segment.path}}}`,
    )
    .join("");
}

// ---------------------------------------------------------------------------
// Browsing the context JSON

export function kindOf(value: unknown): JsonKind {
  if (value === null || value === undefined) return "null";
  if (Array.isArray(value)) return "array";
  const type = typeof value;
  if (type === "string" || type === "number" || type === "boolean") return type;
  return "object";
}

const PREVIEW_CHARS = 48;

/** A one-line glimpse of a value, for lists and pills. */
export function previewValue(value: unknown): string {
  const kind = kindOf(value);
  if (kind === "array") return `${(value as unknown[]).length} items`;
  if (kind === "object") return `${Object.keys(value as object).length} fields`;
  if (kind === "null") return "null";
  const text = kind === "string" ? `"${value as string}"` : String(value);
  return text.length > PREVIEW_CHARS ? `${text.slice(0, PREVIEW_CHARS - 1)}…` : text;
}

export interface DataNode {
  key: string;
  path: string;
  kind: JsonKind;
  preview: string;
  children?: DataNode[];
  /** Items left out of a long array. */
  hidden?: number;
}

/** Long arrays show their first items only; the rest stay addressable by index. */
const ARRAY_LIMIT = 20;

export function buildDataTree(value: unknown): DataNode[] {
  const build = (key: string, path: string, node: unknown): DataNode => {
    const kind = kindOf(node);
    const base: DataNode = { key, path, kind, preview: previewValue(node) };
    if (kind === "object") {
      base.children = Object.entries(node as Record<string, unknown>).map(([childKey, child]) =>
        build(childKey, path ? `${path}.${childKey}` : childKey, child),
      );
    } else if (kind === "array") {
      const items = node as unknown[];
      base.children = items.slice(0, ARRAY_LIMIT).map((child, index) => build(String(index), `${path}.${index}`, child));
      if (items.length > ARRAY_LIMIT) base.hidden = items.length - ARRAY_LIMIT;
    }
    return base;
  };
  if (kindOf(value) !== "object") return [];
  return build("", "", value).children ?? [];
}

/** Every node, depth first: the list the `{{` autocomplete searches. */
export function flattenTree(nodes: readonly DataNode[]): DataNode[] {
  const out: DataNode[] = [];
  const visit = (node: DataNode) => {
    out.push(node);
    node.children?.forEach(visit);
  };
  nodes.forEach(visit);
  return out;
}

export function countLeaves(value: unknown): number {
  const kind = kindOf(value);
  if (kind === "object") return Object.values(value as object).reduce<number>((sum, child) => sum + countLeaves(child), 0);
  if (kind === "array") return (value as unknown[]).reduce<number>((sum, child) => sum + countLeaves(child), 0);
  return 1;
}

/** Ranks a path against a query: exact segment > prefix > substring > in-order letters. 0 = no match. */
export function matchScore(path: string, query: string): number {
  const needle = query.trim().toLowerCase();
  if (!needle) return 1;
  const haystack = path.toLowerCase();
  const last = haystack.slice(haystack.lastIndexOf(".") + 1);
  if (last === needle) return 5;
  if (last.startsWith(needle)) return 4;
  if (haystack.startsWith(needle)) return 3;
  if (haystack.includes(needle)) return 2;
  let index = 0;
  for (const character of haystack) {
    if (character === needle[index]) index += 1;
    if (index === needle.length) return 1;
  }
  return 0;
}

export const formatBytes = (bytes: number) =>
  bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

/** Hindi first-person verbs agree with the speaker; flags text written for the other gender. */
export function genderMismatch(text: string, gender: "female" | "male"): boolean {
  return gender === "male" ? /रही\s+(हूँ|हूं|थी)/.test(text) : /रहा\s+(हूँ|हूं|था)/.test(text);
}

/** A markdown-style heading line. Display only: the agent receives the text as written. */
export const HEADING_LINE = /^#{1,6}\s/;
