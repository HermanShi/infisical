import { useState } from "react";
import { useTranslation } from "react-i18next";
import { AxiosError } from "axios";
import { CopyIcon, DownloadIcon } from "lucide-react";

import { createNotification } from "@app/components/notifications";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
  IconButton,
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from "@app/components/v3";
import {
  downloadTxtFile,
  formatSecretEnvFile,
  getSecretEnvFileEntryCount
} from "@app/helpers/download";
import {
  fetchProjectSecrets,
  useGetProjectSecretsExportPreflight
} from "@app/hooks/api/secrets/queries";
import { ApiErrorTypes, ProjectEnv, TApiErrors } from "@app/hooks/api/types";

type Props = {
  secretPath: string;
  environments: ProjectEnv[];
  projectId: string;
};

type ExportAction = "clipboard" | "download";

export const DownloadEnvButton = ({ environments, projectId, secretPath }: Props) => {
  const { t } = useTranslation();
  const [pendingAction, setPendingAction] = useState<ExportAction>();
  const environment = environments.length === 1 ? environments[0].slug : "";
  const {
    data: preflightData,
    isError: isPreflightError,
    isLoading: isPreflightLoading
  } = useGetProjectSecretsExportPreflight({ projectId, environment, secretPath });
  const secretCount = preflightData
    ? getSecretEnvFileEntryCount(preflightData.secrets, preflightData.imports)
    : 0;
  const hasDownloadableSecrets = secretCount > 0;
  const isExporting = Boolean(pendingAction);
  const isEmpty = !isPreflightLoading && !isPreflightError && !hasDownloadableSecrets;
  const isDisabled = environments.length !== 1 || isPreflightLoading || isEmpty;

  let tooltipContent = t("secret-actions.export.tooltip");
  if (environments.length !== 1) {
    tooltipContent = t("secret-actions.export.select-one-environment");
  } else if (isPreflightLoading) {
    tooltipContent = t("secret-actions.export.checking");
  } else if (isEmpty) {
    tooltipContent = t("secret-actions.export.none-in-folder");
  }

  const handleSecretExport = async (action: ExportAction) => {
    if (!environment) return;

    setPendingAction(action);
    try {
      const { secrets: localSecrets, imports: localImportedSecrets } = await fetchProjectSecrets({
        projectId,
        expandSecretReferences: true,
        includeImports: true,
        environment,
        secretPath
      });

      const file = formatSecretEnvFile(localSecrets, localImportedSecrets);
      if (!file) {
        createNotification({
          title: t("secret-actions.export.none-in-folder"),
          text: t("secret-actions.export.none-to-export"),
          type: "info"
        });
        return;
      }

      if (action === "clipboard") {
        await navigator.clipboard.writeText(file);
        createNotification({
          title: t("secret-actions.export.copied-title"),
          text: t("secret-actions.export.copied-text"),
          type: "success"
        });
      } else {
        downloadTxtFile(`${environment}.env`, file);
      }
    } catch (err) {
      if (err instanceof AxiosError) {
        const error = err?.response?.data as TApiErrors;

        if (error?.error === ApiErrorTypes.ForbiddenError && error.message.includes("readValue")) {
          createNotification({
            title: t("secret-actions.export.no-permission-title"),
            text: t("secret-actions.export.no-permission-text"),
            type: "error"
          });
          return;
        }
      }
      createNotification({
        title: t("secret-actions.export.failed-title"),
        text: t("secret-actions.export.failed-text"),
        type: "error"
      });
    } finally {
      setPendingAction(undefined);
    }
  };

  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="inline-flex">
            <DropdownMenuTrigger asChild>
              <IconButton
                aria-label={t("secret-actions.export.aria")}
                variant="outline"
                size="md"
                isDisabled={isDisabled}
                isPending={isExporting || isPreflightLoading}
              >
                <DownloadIcon />
              </IconButton>
            </DropdownMenuTrigger>
          </span>
        </TooltipTrigger>
        <TooltipContent>{tooltipContent}</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end">
        {preflightData && (
          <DropdownMenuLabel>
            {secretCount}{" "}
            {secretCount === 1
              ? t("secret-actions.export.secret-count")
              : t("secret-actions.export.secrets-count")}
          </DropdownMenuLabel>
        )}
        <DropdownMenuItem onClick={() => handleSecretExport("clipboard")}>
          <CopyIcon />
          {t("secret-actions.export.copy")}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => handleSecretExport("download")}>
          <DownloadIcon />
          {t("secret-actions.export.download")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
