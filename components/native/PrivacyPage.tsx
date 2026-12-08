import type { PageRendererProps } from "./types.ts";
import PolicyPage from "./PolicyPage.tsx";

// The privacy policy: its own registered page, rendered by the legal layout.
export default function PrivacyPage(props: PageRendererProps) {
  return <PolicyPage {...props} />;
}
