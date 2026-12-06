import type { PageRendererProps } from "./types";
import PolicyPage from "./PolicyPage";

// What the browser stores, on its own registered page.
export default function CookiesPage(props: PageRendererProps) {
  return <PolicyPage {...props} />;
}
