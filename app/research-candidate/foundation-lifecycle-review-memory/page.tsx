import { FoundationLifecycleReviewMemoryDbReadonlyPanel } from "@/components/foundation-lifecycle-review-memory-db-readonly-panel";

export const metadata = {
  title: "Foundation Lifecycle Review Memory DB Readonly UI",
};

export default function FoundationLifecycleReviewMemoryPage() {
  return (
    <main style={pageShellStyle}>
      <header style={pageHeaderStyle}>
        <p style={eyebrowStyle}>Foundation/Lifecycle/Review Memory DB Read-only UI v0.1</p>
        <h1 style={headingStyle}>Foundation Lifecycle Review Memory</h1>
      </header>
      <FoundationLifecycleReviewMemoryDbReadonlyPanel />
    </main>
  );
}

const pageShellStyle = {
  minHeight: "100vh",
  overflowWrap: "anywhere",
  padding: "clamp(16px, 4vw, 32px)",
  background: "var(--canvas)",
  color: "var(--ink)",
} as const;

const pageHeaderStyle = {
  maxWidth: "1180px",
  margin: "0 auto 20px",
} as const;

const eyebrowStyle = {
  margin: "0 0 8px",
  color: "var(--muted)",
  fontSize: ".8125rem",
  fontWeight: 700,
  letterSpacing: "0",
  textTransform: "uppercase",
} as const;

const headingStyle = {
  margin: 0,
  fontSize: "clamp(1.5rem, 3vw, 2rem)",
  lineHeight: 1.16,
  letterSpacing: "0",
} as const;
