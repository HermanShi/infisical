import { useTranslation } from "react-i18next";
import { ActivityIcon, Blocks, BookCheck, FileText, Settings, Shield } from "lucide-react";

import { ProjectIcon, SidebarCollapsibleGroup } from "@app/components/v3";

import { ProjectNavList } from "./ProjectNavLink";
import { SM_SETTINGS_SUBMENU } from "./submenus";
import type { NavItem, Submenu } from "./types";
import { useApprovalSubmenu } from "./useApprovalSubmenu";

export const SecretManagerNav = ({
  onSubmenuOpen
}: {
  onSubmenuOpen: (submenu: Submenu) => void;
}) => {
  const { t } = useTranslation();
  const { pendingRequestsCount } = useApprovalSubmenu();

  const generalItems: NavItem[] = [
    {
      label: t("nav.secrets"),
      icon: ProjectIcon,
      pathSuffix: "overview",
      activeMatch: /\/secrets\//
    },
    {
      label: t("nav.approvals"),
      icon: BookCheck,
      pathSuffix: "approval",
      badgeCount: pendingRequestsCount || undefined
    },
    {
      label: t("nav.integrations"),
      icon: Blocks,
      pathSuffix: "integrations",
      // Keep highlighted on integration detail pages and the standalone app-connections page
      activeMatch: /\/app-connections|\/integrations\//
    },
    {
      label: t("nav.insights"),
      icon: ActivityIcon,
      pathSuffix: "insights"
    }
  ];

  const administrationItems: NavItem[] = [
    {
      label: t("nav.access-control"),
      icon: Shield,
      pathSuffix: "access-management",
      activeMatch: /\/groups\/|\/identities\/|\/members\/|\/roles\//
    },
    { label: t("nav.audit-logs"), icon: FileText, pathSuffix: "audit-logs" },
    {
      label: t("nav.settings"),
      icon: Settings,
      pathSuffix: "settings",
      submenu: SM_SETTINGS_SUBMENU
    }
  ];

  return (
    <>
      <ProjectNavList items={generalItems} onSubmenuOpen={onSubmenuOpen} />
      <SidebarCollapsibleGroup label={t("nav.administration")}>
        <ProjectNavList items={administrationItems} onSubmenuOpen={onSubmenuOpen} />
      </SidebarCollapsibleGroup>
    </>
  );
};
