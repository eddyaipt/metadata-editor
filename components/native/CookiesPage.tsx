import type { PageRendererProps } from "./types.ts";
import PolicyPage from "./PolicyPage.tsx";

// What the browser stores, on its own registered page.
export default function CookiesPage(props: PageRendererProps) {
  return <PolicyPage {...props} />;
}
