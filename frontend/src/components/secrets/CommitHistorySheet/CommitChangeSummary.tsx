import { TFunction } from "i18next";
import { useTranslation } from "react-i18next";

import { CommitChangeSummary } from "@app/hooks/api/folderCommits";

type ChangeKind = {
  count: number;
  symbol: string;
  label: string;
  className: string;
};

const getChangeKinds = (summary: CommitChangeSummary, t: TFunction): ChangeKind[] =>
  [
    { count: summary.addedCount, symbol: "+", label: t("commit-history.summary-added"), className: "text-success" },
    { count: summary.updatedCount, symbol: "~", label: t("commit-history.summary-updated"), className: "text-warning" },
    { count: summary.deletedCount, symbol: "-", label: t("commit-history.summary-deleted"), className: "text-danger" }
  ].filter((kind) => kind.count > 0);

export const CommitChangeSummaryText = ({
  summary,
  showLabels = false
}: {
  summary: CommitChangeSummary;
  showLabels?: boolean;
}) => {
  const { t } = useTranslation();
  const kinds = getChangeKinds(summary, t);

  if (!kinds.length) return null;

  return (
    <div className="flex shrink-0 items-center gap-2 text-xs">
      {kinds.map((kind) => (
        <span key={kind.label} className={kind.className}>
          <span className="font-mono">
            {kind.symbol}
            {kind.count}
          </span>
          {showLabels && ` ${kind.label}`}
        </span>
      ))}
    </div>
  );
};

export const formatCommitResourceSummary = (summary: CommitChangeSummary, t: TFunction) =>
  [
    { count: summary.secretCount, one: "commit-history.summary-secret", many: "commit-history.summary-secrets" },
    { count: summary.folderCount, one: "commit-history.summary-folder", many: "commit-history.summary-folders" }
  ]
    .filter((resource) => resource.count > 0)
    .map((resource) => t(resource.count === 1 ? resource.one : resource.many, { count: resource.count }))
    .join(", ");
