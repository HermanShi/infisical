import { Helmet } from "react-helmet";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearch } from "@tanstack/react-router";

import { PageHeader } from "@app/components/v2";
import {
  LookingForOrgPageLink,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger
} from "@app/components/v3";
import { ROUTE_PATHS } from "@app/const/routes";
import { useOrganization } from "@app/context";

import { AuditLogStreamsTab } from "./components/AuditLogStreamTab";
import { LogsSection } from "./components";

enum AuditLogsPageTabs {
  AuditLogs = "audit-logs",
  Streams = "streams"
}

const AuditLogsTab = () => <LogsSection pageView />;

export const AuditLogsPage = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { isSubOrganization, currentOrg } = useOrganization();
  const { selectedTab } = useSearch({
    from: ROUTE_PATHS.Organization.AuditLogsPage.id
  });

  const tabs = [
    { key: AuditLogsPageTabs.AuditLogs, label: t("audit-logs.tab-logs"), component: AuditLogsTab },
    { key: AuditLogsPageTabs.Streams, label: t("audit-logs.tab-streams"), component: AuditLogStreamsTab }
  ];

  const activeTab = tabs.some((tab) => tab.key === selectedTab)
    ? selectedTab
    : AuditLogsPageTabs.AuditLogs;

  const updateSelectedTab = (tab: string) => {
    navigate({
      to: "/organizations/$orgId/audit-logs",
      params: { orgId: currentOrg.id },
      search: { selectedTab: tab }
    });
  };

  return (
    <div className="h-full bg-page">
      <Helmet>
        <title>{t("audit-logs.page-title")}</title>
        <link rel="icon" href="/infisical.ico" />
        <meta property="og:image" content="/images/message.png" />
      </Helmet>
      <div className="flex w-full justify-center bg-page pb-6 text-foreground-inverse">
        <div className="w-full max-w-8xl">
          <PageHeader
            scope={isSubOrganization ? "namespace" : "org"}
            title={isSubOrganization ? t("audit-logs.sub-org-title") : t("audit-logs.org-title")}
            description={t("audit-logs.description")}
          >
            <LookingForOrgPageLink page="auditLogs" target="root" />
          </PageHeader>
          <Tabs value={activeTab} onValueChange={updateSelectedTab}>
            <TabsList variant={isSubOrganization ? "sub-org" : "org"}>
              {tabs.map(({ key, label }) => (
                <TabsTrigger value={key} key={`tab-${key}`}>
                  {label}
                </TabsTrigger>
              ))}
            </TabsList>
            {tabs.map(({ key, component: Component }) => (
              <TabsContent value={key} key={`tab-panel-${key}`}>
                <Component />
              </TabsContent>
            ))}
          </Tabs>
        </div>
      </div>
    </div>
  );
};
