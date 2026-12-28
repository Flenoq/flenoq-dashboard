import Editor from "@monaco-editor/react";
import { useTranslation } from "react-i18next";
import "./monaco-setup";

export default function CodeEditor({ value, language, ariaLabel, onChange }: {
  value: string;
  language: "xml" | "html";
  ariaLabel: string;
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation();
  return <div className="email-editor-source">
    <Editor
      value={value}
      language={language}
      theme="flenoq"
      path={language === "html" ? "template.html" : "source.mjml"}
      loading={t("loading")}
      onChange={next => onChange(next ?? "")}
      onMount={editor => editor.layout()}
      beforeMount={monaco => {
        monaco.editor.defineTheme("flenoq", {
          base: "vs",
          inherit: true,
          rules: [],
          colors: {
            "editor.background": "#ffffff",
            "editor.lineHighlightBackground": "#f2f6f5",
            "editorLineNumber.foreground": "#7a8d9b",
            "editorGutter.background": "#f7faf9",
          },
        });
      }}
      options={{
        automaticLayout: true,
        minimap: { enabled: false },
        glyphMargin: false,
        fontSize: 13,
        fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
        lineNumbers: "on",
        scrollBeyondLastLine: false,
        wordWrap: "on",
        tabSize: 2,
        renderLineHighlight: "line",
        padding: { top: 12, bottom: 12 },
        ariaLabel,
      }}
    />
  </div>;
}
