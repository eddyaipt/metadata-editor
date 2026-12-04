import type { Route, SiteConfig } from "../../lib/site-config";
import type { PageContent } from "../../lib/content";

// What PageRenderer hands every registered page: its route, its approved copy
// and the site's config (nav, footer, brand).
export type PageRendererProps = {
  route: Route;
  content: PageContent;
  config: SiteConfig;
};
