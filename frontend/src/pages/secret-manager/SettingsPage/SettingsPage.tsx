import { Helmet } from "react-helmet";
import { useTranslation } from "react-i18next";
import { useSearch } from "@tanstack/react-router";

import { PageHeader } from "@app/components/v2";
import { LookingForOrgPageLink } from "@app/components/v3";
import { ROUTE_PATHS } from "@app/const/routes";
import { useProject } from "@app/context";
import { ProjectType, ProjectVersion } from "@app/hooks/api/projects/types";
import { ProjectGeneralTab } from "@app/pages/project/SettingsPage/components/ProjectGeneralTab";

import { EncryptionTab } from "./components/EncryptionTab";
import { EnvironmentsTab } from "./components/EnvironmentsTab";
import { PoliciesTab } from "./components/PoliciesTab";
import { TagsTab } from "./components/TagsTab";
import { WebhooksTab } from "./components/WebhooksTab";
import { WorkflowIntegrationTab } from "./components/WorkflowIntegrationSection";

export const SettingsPage = () => {
  const { t } = useTranslation();
  const { currentProject } = useProject();

  const { selectedTab } = useSearch({
    from: ROUTE_PATHS.SecretManager.SettingsPage.id
  });

  const tabs = [
    {
      name: t("settings.project-general.name"),
      description: t("settings.project-general.description"),
      key: "tab-project-general",
      Component: ProjectGeneralTab
    },
    {
      name: t("settings.project-tabs.environments-name"),
      description: t("settings.project-tabs.environments-description"),
      key: "tab-secret-environments",
      Component: EnvironmentsTab
    },
    {
      name: t("settings.project-tabs.tags-name"),
      description: t("settings.project-tabs.tags-description"),
      key: "tab-secret-tags",
      Component: TagsTab
    },
    {
      name: t("settings.project-tabs.policies-name"),
      description: t("settings.project-tabs.policies-description"),
      key: "tab-secret-policies",
      Component: PoliciesTab
    },
    {
      name: t("settings.project-tabs.encryption-name"),
      description: t("settings.project-tabs.encryption-description"),
      key: "tab-project-encryption",
      isHidden: currentProject?.version !== ProjectVersion.V3,
      Component: EncryptionTab
    },
    {
      name: t("settings.project-tabs.workflow-integrations-name"),
      description: t("settings.project-tabs.workflow-integrations-description"),
      key: "tab-workflow-integrations",
      Component: WorkflowIntegrationTab
    },
    {
      name: t("settings.project-tabs.webhooks-name"),
      description: t("settings.project-tabs.webhooks-description"),
      key: "tab-project-webhooks",
      Component: WebhooksTab
    }
  ];

  const visibleTabs = tabs.filter((tab) => !tab.isHidden);
  const activeTab =
    visibleTabs.find((tab) => tab.key === selectedTab) ??
    visibleTabs.find((tab) => tab.key === "tab-project-general") ??
    visibleTabs[0];
  const baseTitle = t("settings.project.title");
  const pageTitle = activeTab ? `${activeTab.name} - ${baseTitle}` : baseTitle;
  const ActiveTabComponent = activeTab?.Component;

  return (
    <div className="flex h-full w-full justify-center bg-page text-foreground-inverse">
      <Helmet>
        <title>{t("common.head-title", { title: pageTitle })}</title>
      </Helmet>
      <div className="w-full max-w-8xl">
        <PageHeader
          scope={ProjectType.SecretManager}
          title={activeTab?.name ?? baseTitle}
          description={activeTab?.description}
        >
          <LookingForOrgPageLink page="settings" />
        </PageHeader>
        <div className="grow rounded-br-md rounded-bl-md py-5 outline-hidden xl:overflow-x-hidden xl:py-0">
          {ActiveTabComponent ? <ActiveTabComponent /> : null}
        </div>
      </div>
    </div>
  );
};
