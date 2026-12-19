import type { ComponentType } from "react";

import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import HomePage from "./HomePage.tsx";
import ContactPage from "./ContactPage.tsx";
import CookiesPage from "./CookiesPage.tsx";
import ExifViewerPage from "./ExifViewerPage.tsx";
import HowToRemoveMetadataPage from "./HowToRemoveMetadataPage.tsx";
import HowToEditPhotoMetadataPage from "./HowToEditPhotoMetadataPage.tsx";
import RemoveGpsFromPhotosPage from "./RemoveGpsFromPhotosPage.tsx";
import PricingPage from "./PricingPage.tsx";
import PrivacyPage from "./PrivacyPage.tsx";
import RefundPolicyPage from "./RefundPolicyPage.tsx";
import MetadataStandardsPage from "./MetadataStandardsPage.tsx";
import RemoveMetadataPage from "./RemoveMetadataPage.tsx";
import AddCopyrightToPhotosPage from "./AddCopyrightToPhotosPage.tsx";
import FieldsPage from "./FieldsPage.tsx";
import TermsPage from "./TermsPage.tsx";

// AUTO-COMPOSED by the per-route native authoring pass — entries are
// merged per route from each accepted patch; hand edits are overwritten.
// An unregistered route renders the deterministic composition.

export type NativeRouteProps = {
  route: Route;
  content: PageContent;
  config: SiteConfig;
};

export const nativeRoutes: Record<string, ComponentType<NativeRouteProps>> = {
  "/": HomePage,
  "/add-copyright-to-photos/": AddCopyrightToPhotosPage,
  "/contact/": ContactPage,
  "/cookies/": CookiesPage,
  "/exif-viewer/": ExifViewerPage,
  "/fields/": FieldsPage,
  "/how-to-remove-metadata-from-photos/": HowToRemoveMetadataPage,
  "/how-to-edit-photo-metadata/": HowToEditPhotoMetadataPage,
  "/metadata-standards/": MetadataStandardsPage,
  "/remove-gps-from-photos/": RemoveGpsFromPhotosPage,
  "/pricing/": PricingPage,
  "/privacy/": PrivacyPage,
  "/refund-policy/": RefundPolicyPage,
  "/remove-metadata/": RemoveMetadataPage,
  "/terms/": TermsPage,
};

