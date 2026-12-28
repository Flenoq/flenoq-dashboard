import { loader } from "@monaco-editor/react";
import * as monaco from "monaco-editor/editor/editor.api.js";
import "monaco-editor/languages/definitions/html/register.js";
import "monaco-editor/languages/features/html/register.js";
import "monaco-editor/languages/definitions/xml/register.js";
import editorWorker from "monaco-editor/editor/editor.worker.js?worker";
import htmlWorker from "monaco-editor/language/html/html.worker.js?worker";

globalThis.MonacoEnvironment = {
  getWorker(_, label) {
    if (label === "html" || label === "handlebars" || label === "razor") return new htmlWorker();
    return new editorWorker();
  },
};

loader.config({ monaco });
