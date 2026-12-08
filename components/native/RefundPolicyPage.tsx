import type { PageRendererProps } from "./types";
import PolicyPage from "./PolicyPage";

// Refunds and cancellation, on its own registered page.
export default function RefundPolicyPage(props: PageRendererProps) {
  return <PolicyPage {...props} />;
}
