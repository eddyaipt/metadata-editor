import type { PageRendererProps } from "./types.ts";
import PolicyPage from "./PolicyPage.tsx";

// Refunds and cancellation, on its own registered page.
export default function RefundPolicyPage(props: PageRendererProps) {
  return <PolicyPage {...props} />;
}
