import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  CheckIcon,
  CircleXIcon,
  GitMergeIcon,
  GitPullRequestClosedIcon,
  LockIcon,
  LockOpenIcon,
  ShieldAlertIcon,
  TriangleAlertIcon
} from "lucide-react";

import { createNotification } from "@app/components/notifications";
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Checkbox,
  Field,
  FieldLabel,
  Input,
  Label,
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from "@app/components/v3";
import { useProject, useProjectPermission } from "@app/context";
import {
  usePerformSecretApprovalRequestMerge,
  useUpdateSecretApprovalRequestStatus
} from "@app/hooks/api";
import { EnforcementLevel } from "@app/hooks/api/policies/enums";
import { ProjectMembershipRole } from "@app/hooks/api/roles/types";

type Props = {
  approvalRequestId: string;
  hasMerged?: boolean;
  isMergable?: boolean;
  status: "close" | "open";
  approvals: number;
  canApprove?: boolean;
  isCommitter?: boolean;
  isBypasser: boolean;
  statusChangeByEmail?: string;
  enforcementLevel: EnforcementLevel;
  bypassReason?: string | null;
  environment: string;
  secretPath: string;
};

export const SecretApprovalRequestAction = ({
  approvalRequestId,
  hasMerged,
  status,
  isMergable,
  approvals,
  statusChangeByEmail,
  enforcementLevel,
  canApprove,
  isCommitter,
  isBypasser,
  bypassReason,
  environment,
  secretPath
}: Props) => {
  const { t } = useTranslation();
  const { projectId } = useProject();
  const { hasProjectRole } = useProjectPermission();
  const { mutateAsync: performSecretApprovalMerge, isPending: isMerging } =
    usePerformSecretApprovalRequestMerge();

  const { mutateAsync: updateSecretStatusChange, isPending: isStatusChanging } =
    useUpdateSecretApprovalRequestStatus();

  const [byPassApproval, setByPassApproval] = useState(false);
  const [bypassReasonInput, setBypassReasonInput] = useState("");

  const isValidBypassReason = (value: string) => value.trim().length >= 10;

  const handleSecretApprovalRequestMerge = async () => {
    await performSecretApprovalMerge({
      id: approvalRequestId,
      projectId,
      environment,
      secretPath,
      bypassReason: byPassApproval ? bypassReasonInput : undefined
    });
    createNotification({
      type: "success",
      text: t("approvals-page.detail.merged")
    });
  };

  const handleSecretApprovalStatusChange = async (reqState: "open" | "close") => {
    await updateSecretStatusChange({
      id: approvalRequestId,
      status: reqState,
      projectId
    });
    createNotification({
      type: "success",
      text: t("approvals-page.action.updated")
    });
  };

  const isSoftEnforcement = enforcementLevel === EnforcementLevel.Soft;
  // Mirrors the backend merge privilege check: project admins, the request author,
  // and policy approvers can all merge once the required approvals are met.
  const canMerge = canApprove || isCommitter || hasProjectRole(ProjectMembershipRole.Admin);

  const isBypassMerge = isSoftEnforcement && !isMergable;

  if (!hasMerged && status === "open") {
    return (
      <div className="flex w-full flex-col gap-3">
        {isSoftEnforcement && !isMergable && isBypasser && (
          <div className="flex flex-col gap-2 border-b border-border pb-3">
            <div className="flex items-center gap-2">
              <Checkbox
                id="byPassApproval"
                isChecked={byPassApproval}
                onCheckedChange={(checked) => setByPassApproval(checked === true)}
                variant="warning"
              />
              <Label htmlFor="byPassApproval" className="text-xs font-normal text-warning">
                {t("approvals-page.action.bypass-label")}
              </Label>
            </div>
            {byPassApproval && (
              <Field>
                <FieldLabel htmlFor="bypassReason" className="flex items-center gap-1">
                  {t("approvals-page.review.bypass-reason")}
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <TriangleAlertIcon className="size-3.5 text-warning" />
                    </TooltipTrigger>
                    <TooltipContent>{t("approvals-page.action.bypass-tooltip")}</TooltipContent>
                  </Tooltip>
                </FieldLabel>
                <Input
                  id="bypassReason"
                  value={bypassReasonInput}
                  onChange={(e) => setBypassReasonInput(e.target.value)}
                  placeholder={t("approvals-page.review.bypass-placeholder")}
                />
              </Field>
            )}
          </div>
        )}
        <div className="flex flex-col gap-3 @2xl:flex-row @2xl:items-center @2xl:justify-between">
          <div className="flex items-center gap-2">
            {isMergable ? (
              <CheckIcon className="size-4 shrink-0 text-success" />
            ) : (
              <CircleXIcon className="size-4 shrink-0 text-danger" />
            )}
            <div className="flex flex-col">
              <span className="text-sm font-medium text-foreground">
                {isMergable
                  ? t("approvals-page.action.good-to-merge")
                  : t("approvals-page.action.blocked")}
              </span>
              {!isMergable && (
                <span className="text-xs text-muted">
                  {t(
                    approvals > 1
                      ? "approvals-page.action.reviews-many"
                      : "approvals-page.action.reviews-one",
                    { count: approvals }
                  )}
                  {statusChangeByEmail
                    ? ` ${t("approvals-page.action.reopened-by", { email: statusChangeByEmail })}`
                    : ""}
                </span>
              )}
            </div>
          </div>
          {canMerge || isSoftEnforcement ? (
            <div className="flex items-center gap-2">
              <Button
                onClick={() => handleSecretApprovalStatusChange("close")}
                isPending={isStatusChanging}
                variant="danger"
                size="sm"
              >
                <GitPullRequestClosedIcon />
                {t("approvals-page.action.close-request")}
              </Button>
              <Button
                isDisabled={
                  !(
                    (isMergable && canMerge) ||
                    (isSoftEnforcement && byPassApproval && isValidBypassReason(bypassReasonInput))
                  )
                }
                isPending={isMerging}
                onClick={handleSecretApprovalRequestMerge}
                variant={isBypassMerge ? "warning" : "project"}
                size="sm"
              >
                {isBypassMerge ? <ShieldAlertIcon /> : <GitMergeIcon />}
                {t("approvals-page.action.merge")}
              </Button>
            </div>
          ) : (
            <span className="text-sm text-muted">{t("approvals-page.action.only-approvers")}</span>
          )}
        </div>
      </div>
    );
  }

  if (hasMerged && status === "close") {
    if (bypassReason)
      return (
        <Alert variant="warning">
          <ShieldAlertIcon />
          <AlertTitle>{t("approvals-page.action.merged-bypass-title")}</AlertTitle>
          <AlertDescription>
            <span>
              {statusChangeByEmail
                ? t("approvals-page.action.merged-by-without", { email: statusChangeByEmail })
                : t("approvals-page.action.merged-without")}
            </span>
            <span className="break-words">
              <span className="font-medium text-warning">{t("approvals-page.common.reason")}</span>{" "}
              {bypassReason}
            </span>
          </AlertDescription>
        </Alert>
      );

    return (
      <Alert variant="success">
        <CheckIcon />
        <AlertTitle>{t("approvals-page.action.merged-title")}</AlertTitle>
        {statusChangeByEmail && (
          <AlertDescription>
            {t("approvals-page.action.merged-by", { email: statusChangeByEmail })}
          </AlertDescription>
        )}
      </Alert>
    );
  }

  return (
    <Alert variant="warning">
      <LockIcon />
      <div className="col-start-2 flex items-center justify-between gap-3">
        <div>
          <AlertTitle>{t("approvals-page.action.closed-title")}</AlertTitle>
          {statusChangeByEmail && (
            <AlertDescription>
              {t("approvals-page.action.closed-by", { email: statusChangeByEmail })}
            </AlertDescription>
          )}
        </div>
        <Button
          onClick={() => handleSecretApprovalStatusChange("open")}
          isPending={isStatusChanging}
          variant="warning"
          size="sm"
          className="shrink-0"
        >
          <LockOpenIcon />
          {t("approvals-page.action.reopen")}
        </Button>
      </div>
    </Alert>
  );
};
