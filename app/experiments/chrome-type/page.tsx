import { ArrowLeft } from "lucide-react";

export const metadata = { title: "Chrome Type · Playground" };

export default function ChromeTypePage() {
  return (
    <main className="import-page" style={{ width: "100%", minHeight: "100svh" }}>
      <header className="import-header import-header-native" style={{ background: "#242621", color: "#f4f1eb", gap: 14 }}>
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/" target="_top" className="back-link" style={{ whiteSpace: "nowrap", fontWeight: 500 }}>
          <ArrowLeft aria-hidden="true" /> Back to Playground
        </a>
        <h1>Chrome Type</h1>
        <span>REC-15 / Tool / Test</span>
      </header>
      <iframe
        title="Chrome Type editor"
        src="/experiments/chrome-type-editor/index.html"
        style={{ width: "100%", height: "calc(100svh - 52px)", border: 0, background: "#171916" }}
      />
    </main>
  );
}
