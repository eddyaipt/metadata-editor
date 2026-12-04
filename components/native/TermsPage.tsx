import type { PageRendererProps } from "./types";
import PolicyPage from "./PolicyPage";

// The terms of use: its own registered page, rendered by the legal layout.
export default function TermsPage(props: PageRendererProps) {
  return <PolicyPage {...props} />;
}
