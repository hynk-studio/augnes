import { ProductShell } from "@/components/product-shell";

// The framework fallback sets the body colors from the OS, even when the
// reader chose a different skin. Keep this boundary independent of project data.
export default function NotFound() {
  return (
    <ProductShell primaryZone={null}>
      <main className="missing-page">
        <p>404</p>
        <h1>This page could not be found</h1>
        <p>Check the address or return to your workspace to find saved work.</p>
        <a href="/">Back to Continuities</a>
      </main>
    </ProductShell>
  );
}
