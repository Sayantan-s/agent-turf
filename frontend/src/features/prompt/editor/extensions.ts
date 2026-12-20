import { Extension, InputRule, Node } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { ReactNodeViewRenderer } from "@tiptap/react";
import { Suggestion } from "@tiptap/suggestion";
import { HEADING_LINE } from "../template";
import type { SuggestionStore } from "./suggestion-store";
import { VariablePill } from "./variable-pill";

/** An atomic `{{path}}`: the caret steps over it and Backspace removes it whole. */
export const VariableNode = Node.create({
  name: "variable",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return { path: { default: "" } };
  },

  parseHTML() {
    return [{ tag: "span[data-variable]", getAttrs: (element) => ({ path: element.getAttribute("data-variable") }) }];
  },

  renderHTML({ node }) {
    return ["span", { "data-variable": node.attrs.path }, `{{${node.attrs.path}}}`];
  },

  renderText({ node }) {
    return `{{${node.attrs.path}}}`;
  },

  addNodeView() {
    return ReactNodeViewRenderer(VariablePill, { as: "span" });
  },

  addInputRules() {
    // Typing a whole `{{path}}` by hand turns it into a variable too.
    return [
      new InputRule({
        find: /\{\{\s*([\w.-]+)\s*\}\}$/,
        handler: ({ state, range, match }) => {
          state.tr.replaceWith(range.from, range.to, this.type.create({ path: match[1] }));
        },
      }),
    ];
  },
});

/** Sets `# Heading` lines in a heavier weight so a long prompt can be scanned. The text itself is untouched. */
export const PromptHeadings = Extension.create({
  name: "promptHeadings",

  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          decorations: ({ doc }) => {
            const headings: Decoration[] = [];
            doc.forEach((line, pos) => {
              if (HEADING_LINE.test(line.textContent)) headings.push(Decoration.node(pos, pos + line.nodeSize, { class: "prompt-heading" }));
            });
            return DecorationSet.create(doc, headings);
          },
        },
      }),
    ];
  },
});

export interface VariableSuggestionOptions {
  store: SuggestionStore | null;
}

/** `{{` opens the variable menu wherever the caret is, mid-word included. */
export const VariableSuggestion = Extension.create<VariableSuggestionOptions>({
  name: "variableSuggestion",

  addOptions() {
    return { store: null };
  },

  addProseMirrorPlugins() {
    const store = this.options.store;
    if (!store) return [];
    return [
      Suggestion<never, { path: string }>({
        editor: this.editor,
        pluginKey: new PluginKey("variableSuggestion"),
        char: "{{",
        allowedPrefixes: null,
        items: () => [],
        command: ({ editor, range, props }) => {
          editor.chain().focus().insertContentAt(range, [{ type: "variable", attrs: { path: props.path } }]).run();
        },
        render: () => {
          const publish = (props: { query: string; clientRect?: (() => DOMRect | null) | null; command: (p: { path: string }) => void }) =>
            store.set({ query: props.query, clientRect: props.clientRect ?? null, insert: (path) => props.command({ path }) });
          return {
            onStart: publish,
            onUpdate: publish,
            onExit: () => store.set(null),
            onKeyDown: ({ event }) => (event.key === "Escape" ? false : store.keyDown(event)),
          };
        },
      }),
    ];
  },
});
