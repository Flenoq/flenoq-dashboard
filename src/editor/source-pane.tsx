import { lazy, Suspense } from "react";
import { useTranslation } from "react-i18next";

const CodeEditor = lazy(() => import("./code-editor"));

export function SourcePane({ value, language, onChange }: {
  value: string;
  language: "xml" | "html";
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation();
  return <Suspense fallback={<div className="email-editor-source email-editor-muted">{t("loading")}</div>}>
    <CodeEditor value={value} language={language} ariaLabel={t("editorSource")} onChange={onChange} />
  </Suspense>;
}
