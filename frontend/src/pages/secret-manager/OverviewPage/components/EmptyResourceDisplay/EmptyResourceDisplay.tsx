import { useTranslation } from "react-i18next";
import { FolderPlusIcon, LayersIcon, PlusIcon, SearchIcon } from "lucide-react";

import { ProjectPermissionCan } from "@app/components/permissions";
import {
  Button,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle
} from "@app/components/v3";
import { ProjectPermissionActions, ProjectPermissionSub } from "@app/context";

type Props = {
  isFiltered?: boolean;
  variant?: "secrets" | "no-environments";
  onAddEnvironment?: () => void;
};

export function EmptyResourceDisplay({ isFiltered, variant = "secrets", onAddEnvironment }: Props) {
  const { t } = useTranslation();
  if (variant === "no-environments") {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <LayersIcon />
          </EmptyMedia>
          <EmptyTitle>{t("secret-actions.empty.no-environments-title")}</EmptyTitle>
          <EmptyDescription>
            {t("secret-actions.empty.no-environments-description")}
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <ProjectPermissionCan
            I={ProjectPermissionActions.Create}
            a={ProjectPermissionSub.Environments}
          >
            {(isAllowed) => (
              <Button size="xs" isDisabled={!isAllowed} onClick={onAddEnvironment}>
                <PlusIcon />
                {t("secret-actions.empty.add-environment")}
              </Button>
            )}
          </ProjectPermissionCan>
        </EmptyContent>
      </Empty>
    );
  }

  const { title, description } = isFiltered
    ? {
        title: t("secret-actions.empty.no-match-title"),
        description: t("secret-actions.empty.no-match-description")
      }
    : {
        title: t("secret-actions.empty.no-secrets-title"),
        description: t("secret-actions.empty.no-secrets-description")
      };

  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon">{isFiltered ? <SearchIcon /> : <FolderPlusIcon />}</EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}
