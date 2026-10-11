import {
  ArrowLeftRight,
  Cable,
  ClipboardList,
  Cog,
  FileCheck,
  FileKey,
  HardDrive,
  IdCardLanyard,
  Layers,
  Lock,
  MapPin,
  Plug,
  ScanSearch,
  Search,
  Shield,
  Tag,
  User,
  Users,
  Webhook
} from "lucide-react";

import type { Submenu } from "./types";

// --- Shared submenu definitions ---

export const PROJECT_ACCESS_CONTROL_SUBMENU: Submenu = {
  title: "Access Control",
  pathSuffix: "access-management",
  defaultTab: "members",
  activeMatch: /\/members\/|\/groups\/|\/identities\/|\/roles\//,
  items: [
    { label: "Users", icon: User, tab: "members", activeMatch: /\/members\// },
    { label: "Groups", icon: Users, tab: "groups", activeMatch: /\/groups\// },
    {
      label: "Machine Identities",
      icon: HardDrive,
      tab: "identities",
      activeMatch: /\/identities\//
    },
    { label: "Roles", icon: IdCardLanyard, tab: "roles", activeMatch: /\/roles\// }
  ]
};

export const CERT_MANAGER_ACCESS_CONTROL_SUBMENU: Submenu = {
  title: "Access Control",
  pathSuffix: "access-management",
  defaultTab: "members",
  activeMatch: /\/members\/|\/groups\/|\/identities\//,
  items: [
    { label: "Users", icon: User, tab: "members", activeMatch: /\/members\// },
    { label: "Groups", icon: Users, tab: "groups", activeMatch: /\/groups\// },
    {
      label: "Machine Identities",
      icon: HardDrive,
      tab: "identities",
      activeMatch: /\/identities\//
    }
  ]
};

export const SM_SETTINGS_SUBMENU: Submenu = {
  title: "Settings",
  pathSuffix: "settings",
  defaultTab: "tab-project-general",
  items: [
    { label: "General", icon: Cog, tab: "tab-project-general" },
    { label: "Environments", icon: Layers, tab: "tab-secret-environments" },
    { label: "Tags", icon: Tag, tab: "tab-secret-tags" },
    { label: "Policies", icon: Shield, tab: "tab-secret-policies" },
    { label: "Encryption", icon: Lock, tab: "tab-project-encryption" },
    { label: "Workflow Integrations", icon: Plug, tab: "tab-workflow-integrations" },
    { label: "Webhooks", icon: Webhook, tab: "tab-project-webhooks" }
  ]
};

// --- Cert manager submenus ---

export const CERT_CERTIFICATES_SUBMENU: Submenu = {
  title: "Certificates",
  titleKey: "nav.cert-manager.certificates",
  pathSuffix: "policies",
  defaultTab: "certificates",
  items: [
    {
      label: "Certificates",
      labelKey: "nav.cert-manager.certificates",
      icon: FileKey,
      tab: "certificates"
    },
    {
      label: "Certificate Requests",
      labelKey: "nav.cert-manager.certificate-requests",
      icon: FileCheck,
      tab: "certificate-requests"
    },
    {
      label: "Certificate Profiles",
      labelKey: "nav.cert-manager.certificate-profiles",
      icon: ClipboardList,
      tab: "profiles"
    },
    {
      label: "Certificate Policies",
      labelKey: "nav.cert-manager.certificate-policies",
      icon: Shield,
      tab: "policies"
    }
  ]
};

export const CERT_DISCOVERY_SUBMENU: Submenu = {
  title: "Discovery",
  titleKey: "nav.cert-manager.discovery",
  pathSuffix: "discovery",
  defaultTab: "jobs",
  items: [
    { label: "Jobs", labelKey: "nav.cert-manager.jobs", icon: Search, tab: "jobs" },
    {
      label: "Installations",
      labelKey: "nav.cert-manager.installations",
      icon: MapPin,
      tab: "installations"
    }
  ]
};

export const CERT_APPROVALS_SUBMENU: Submenu = {
  title: "Approvals",
  titleKey: "nav.approvals",
  pathSuffix: "approvals",
  defaultTab: "requests",
  items: [
    { label: "Requests", labelKey: "nav.cert-manager.requests", icon: FileCheck, tab: "requests" },
    { label: "Policies", labelKey: "nav.cert-manager.policies", icon: Shield, tab: "policies" }
  ]
};

export const CERT_INTEGRATIONS_SUBMENU: Submenu = {
  title: "Integrations",
  titleKey: "nav.integrations",
  pathSuffix: "integrations",
  defaultTab: "app-connections",
  items: [
    {
      label: "App Connections",
      labelKey: "nav.cert-manager.app-connections",
      icon: Cable,
      tab: "app-connections"
    },
    {
      label: "Certificate Syncs",
      labelKey: "nav.cert-manager.certificate-syncs",
      icon: ArrowLeftRight,
      tab: "pki-syncs"
    }
  ]
};

// --- Secret scanning submenus ---

export const SECRET_SCANNING_SETTINGS_SUBMENU: Submenu = {
  title: "Settings",
  pathSuffix: "settings",
  defaultTab: "general",
  items: [
    { label: "General", icon: Cog, tab: "general" },
    { label: "Scanning Settings", icon: ScanSearch, tab: "scanning-settings" }
  ]
};
