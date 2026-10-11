import { Helmet } from "react-helmet";
import { useTranslation } from "react-i18next";

import { PageHeader } from "@app/components/v2";
import { LookingForOrgPageLink } from "@app/components/v3";
import { useProject } from "@app/context";
import { ProjectType } from "@app/hooks/api/projects/types";
import { LogsSection } from "@app/pages/organization/AuditLogsPage/components";

export const AuditLogsPage = () => {
  const { t } = useTranslation();
  const { currentProject } = useProject();
  const isCertManager = currentProject.type === ProjectType.CertificateManager;
  return (
    <div className="mx-auto flex flex-col justify-between bg-page text-foreground-inverse">
      <Helmet>
        <title>{isCertManager ? t("audit-logs.tab-logs") : t("audit-logs.project-page-title")}</title>
        <link rel="icon" href="/infisical.ico" />
      </Helmet>
      <div className="flex h-full w-full justify-center bg-page text-foreground-inverse">
        <div className="w-full max-w-8xl">
          <PageHeader
            scope={currentProject.type}
            title={isCertManager ? t("audit-logs.tab-logs") : t("audit-logs.project-title")}
            description={t("audit-logs.description")}
          >
            <LookingForOrgPageLink page="auditLogs" />
          </PageHeader>
          <LogsSection pageView project={currentProject} />
        </div>
      </div>
    </div>
  );
};
