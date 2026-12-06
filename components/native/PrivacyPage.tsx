import type { PageRendererProps } from "./types";
import PolicyPage from "./PolicyPage";

// The privacy policy: its own registered page, rendered by the legal layout.
export default function PrivacyPage(props: PageRendererProps) {
  return <PolicyPage {...props} />;
}
