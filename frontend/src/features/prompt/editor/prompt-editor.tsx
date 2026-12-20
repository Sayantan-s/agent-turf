import { Slice } from "@tiptap/pm/model";
import Document from "@tiptap/extension-document";
import Paragraph from "@tiptap/extension-paragraph";
import Text from "@tiptap/extension-text";
import { Placeholder, UndoRedo } from "@tiptap/extensions";
import { EditorContent, useEditor } from "@tiptap/react";
import { type Ref, useEffect, useImperativeHandle, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { usePrompt } from "../prompt-context";
import { BLOCK_SEPARATOR, textToDoc } from "./doc";
import { PromptHeadings, VariableNode, VariableSuggestion } from "./extensions";
import { SuggestionMenu } from "./suggestion-menu";
import { createSuggestionStore } from "./suggestion-store";

export interface PromptEditorHandle {
  /** Inserts a variable at the caret (or the end, if the editor never had focus). */
  insertVariable: (path: string) => void;
  /** Types `{{` at the caret, which opens the variable menu. */
  startVariable: () => void;
}

interface PromptEditorProps {
  value: string;
  onChange: (text: string) => void;
  editable: boolean;
  label: string;
  placeholder?: string;
  className?: string;
  /** ProseMirror swallows Escape, so the editor hands it on when the variable menu is closed. */
  onEscape?: () => void;
  ref?: Ref<PromptEditorHandle>;
}

/**
 * A plain-text editor whose `{{variables}}` are atomic pills. No formatting: what you see
 * is the exact text the agent receives. Paste always lands as plain text.
 */
export function PromptEditor({ value, onChange, editable, label, placeholder, className, onEscape, ref }: PromptEditorProps) {
  const { meta } = usePrompt();
  const [store] = useState(createSuggestionStore);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onEscapeRef = useRef(onEscape);
  onEscapeRef.current = onEscape;

  const editor = useEditor({
    extensions: [
      Document,
      Paragraph,
      Text,
      UndoRedo,
      Placeholder.configure({ placeholder: placeholder ?? "" }),
      VariableNode,
      PromptHeadings,
      VariableSuggestion.configure({ store }),
    ],
    content: textToDoc(value),
    editable,
    immediatelyRender: true,
    shouldRerenderOnTransaction: false,
    editorProps: {
      attributes: {
        "aria-label": label,
        "aria-multiline": "true",
        role: "textbox",
        spellcheck: "false",
        class: "prompt-editor outline-none",
      },
      // Props run before plugins: leave Escape to the suggestion plugin while its menu is open.
      handleKeyDown: (_view, event) => {
        if (event.key !== "Escape" || store.get() || !onEscapeRef.current) return false;
        onEscapeRef.current();
        return true;
      },
      handlePaste: (view, event) => {
        const text = event.clipboardData?.getData("text/plain");
        if (!text) return false;
        const doc = view.state.schema.nodeFromJSON(textToDoc(text));
        view.dispatch(view.state.tr.replaceSelection(new Slice(doc.content, 1, 1)).scrollIntoView());
        return true;
      },
    },
    onUpdate: ({ editor: current }) => onChangeRef.current(current.getText({ blockSeparator: BLOCK_SEPARATOR })),
  });

  // Outside changes (Reset to default, a gender switch on the default line) replace the text.
  // StrictMode's remount destroys the first editor before useEditor swaps in a new one.
  useEffect(() => {
    if (editor.isDestroyed) return;
    if (editor.getText({ blockSeparator: BLOCK_SEPARATOR }) !== value) {
      editor.commands.setContent(textToDoc(value), { emitUpdate: false });
    }
  }, [editor, value]);

  useEffect(() => {
    if (!editor.isDestroyed) editor.setEditable(editable);
  }, [editor, editable]);

  useImperativeHandle(
    ref,
    () => ({
      insertVariable: (path) => {
        editor.chain().focus().insertContent([{ type: "variable", attrs: { path } }]).run();
      },
      startVariable: () => {
        editor.chain().focus().insertContent("{{").run();
      },
    }),
    [editor],
  );

  return (
    <>
      <EditorContent editor={editor} className={cn("prompt-editor-root", className)} />
      {editable ? <SuggestionMenu store={store} catalog={meta.catalog} /> : null}
    </>
  );
}
