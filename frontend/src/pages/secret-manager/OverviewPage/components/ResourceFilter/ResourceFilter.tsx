import { useTranslation } from "react-i18next";
import {
  ChevronsLeftRightEllipsisIcon,
  FilterIcon,
  FingerprintIcon,
  FolderIcon,
  HexagonIcon,
  ImportIcon,
  KeyIcon,
  RefreshCwIcon
} from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  IconButton,
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from "@app/components/v3";
import { WsTag } from "@app/hooks/api/tags/types";
import { RowType } from "@app/pages/secret-manager/OverviewPage/OverviewPage";

import { ResourceFilterMenuContent, type ResourceTypeOption } from "./ResourceFilterMenuContent";

// Use string literals to avoid circular dependency with OverviewPage at module init time
type Props = {
  onToggleRowType: (resource: RowType) => void;
  rowTypeFilter: Record<RowType, boolean>;
  tags?: WsTag[];
  selectedTagSlugs: Record<string, boolean>;
  onToggleTag: (tagSlug: string) => void;
  onClearTags: () => void;
};

export function ResourceFilter({
  onToggleRowType,
  rowTypeFilter,
  tags,
  selectedTagSlugs,
  onToggleTag,
  onClearTags
}: Props) {
  const { t } = useTranslation();
  const resourceTypes: ResourceTypeOption[] = [
    {
      type: "secret",
      label: t("secret-actions.filter.secrets"),
      icon: <KeyIcon className="text-accent" />
    },
    {
      type: "folder",
      label: t("secret-actions.filter.folders"),
      icon: <FolderIcon className="text-folder" />
    },
    {
      type: "dynamic",
      label: t("secret-actions.filter.dynamic-secrets"),
      icon: <FingerprintIcon className="text-dynamic-secret" />
    },
    {
      type: "rotation",
      label: t("secret-actions.filter.secret-rotations"),
      icon: <RefreshCwIcon className="text-secret-rotation" />
    },
    {
      type: "import",
      label: t("secret-actions.filter.secret-imports"),
      icon: <ImportIcon className="text-import" />
    },
    {
      type: "honeyToken",
      label: t("secret-actions.filter.honey-tokens"),
      icon: <HexagonIcon className="text-warning" />
    },
    {
      type: "proxiedService",
      label: t("secret-actions.filter.proxied-services"),
      icon: <ChevronsLeftRightEllipsisIcon className="text-proxied-service" />
    }
  ];
  const filterCount = Object.values(rowTypeFilter).filter(Boolean).length;
  const tagCount = Object.values(selectedTagSlugs).filter(Boolean).length;
  const isActive = filterCount > 0 || tagCount > 0;

  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <IconButton
              aria-label={t("secret-actions.filter.resources")}
              className="relative"
              size="md"
              variant={isActive ? "project" : "outline"}
            >
              <FilterIcon />
            </IconButton>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent>{t("secret-actions.filter.resources")}</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end">
        <ResourceFilterMenuContent
          resourceTypes={resourceTypes}
          resourceTypeFilter={rowTypeFilter}
          onToggleResourceType={onToggleRowType as (type: string) => void}
          tags={tags}
          selectedTagSlugs={selectedTagSlugs}
          onToggleTag={onToggleTag}
          onClearTags={onClearTags}
        />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
