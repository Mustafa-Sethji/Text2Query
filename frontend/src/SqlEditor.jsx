import Editor, { loader } from "@monaco-editor/react";
import * as monaco from "monaco-editor/esm/vs/editor/editor.api";
import "monaco-editor/esm/vs/basic-languages/sql/sql.contribution";
import Worker from "monaco-editor/esm/vs/editor/editor.worker?worker";
self.MonacoEnvironment = { getWorker: () => new Worker() };
loader.config({ monaco });
for (const dark of [false, true]) {
  monaco.editor.defineTheme(dark ? "query-dark" : "query-light", {
    base: dark ? "vs-dark" : "vs",
    inherit: true,
    rules: [
      {
        token: "keyword",
        foreground: dark ? "FF9868" : "B63605",
        fontStyle: "bold",
      },
      { token: "predefined", foreground: dark ? "65DEC5" : "006859" },
    ],
    colors: {
      "editor.background": dark ? "#232320" : "#ffffff",
      "editor.foreground": dark ? "#f8f7f2" : "#22221f",
      "editorLineNumber.foreground": dark ? "#bcbab2" : "#62615c",
      "editor.placeholder.foreground": dark ? "#bcbab2" : "#62615c",
    },
  });
}
export default function SqlEditor({ sql, set, dark, busy }) {
  return (
    <Editor
      language="sql"
      height="100%"
      theme={dark ? "query-dark" : "query-light"}
      value={sql}
      onChange={(val) => set(val || "")}
      options={{
        ariaLabel: "SQL editor",
        readOnly: busy,
        tabFocusMode: true,
        fontSize: 14,
        lineNumbersMinChars: 3,
        fontFamily: "Menlo, monospace",
        lineHeight: 23,
        padding: { top: 18 },
        automaticLayout: true,
        minimap: { enabled: false },
        wordWrap: "on",
        scrollBeyondLastLine: false,
        tabSize: 2,
        renderLineHighlight: "none",
      }}
    />
  );
}
