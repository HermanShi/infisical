import { Fragment, useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { format } from "date-fns";
import {
  BanIcon,
  CheckIcon,
  FilterIcon,
  HourglassIcon,
  InfoIcon,
  ShieldAlertIcon,
  SquarePenIcon,
  TimerIcon,
  TriangleAlertIcon,
  UserIcon,
  UsersIcon
} from "lucide-react";
import ms from "ms";
import picomatch from "picomatch";
import { twMerge } from "tailwind-merge";

import { createNotification } from "@app/components/notifications";
import {
  Alert,
  AlertDescription,
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertTitle,
  Badge,
  Button,
  Checkbox,
  Detail,
  DetailLabel,
  DetailValue,
  Field,
  FieldLabel,
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
  IconButton,
  Input,
  Item,
  ItemActions,
  ItemContent,
  ItemGroup,
  ItemMedia,
  ItemSeparator,
  Label,
  Popover,
  PopoverContent,
  PopoverTrigger,
  ProjectIcon,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TextArea,
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from "@app/components/v3";
import {
  ProjectPermissionMemberActions,
  ProjectPermissionSub,
  useProject,
  useProjectPermission,
  useUser
} from "@app/context";
import { PermissionConditionOperators } from "@app/context/ProjectPermissionContext/types";
import { usePopUp } from "@app/hooks";
import {
  useListWorkspaceGroups,
  useReviewAccessRequest,
  useRevokeAccessRequest
} from "@app/hooks/api";
import {
  Approver,
  ApproverType,
  TAccessApprovalPolicy,
  TAccessApprovalRequest
} from "@app/hooks/api/accessApproval/types";
import { EnforcementLevel } from "@app/hooks/api/policies/enums";
import { ApprovalStatus, TWorkspaceUser } from "@app/hooks/api/types";
import { groupBy } from "@app/lib/fn/array";
import {
  canModifyByGrantConditions,
  getMemberAssignPrivilegesConditions
} from "@app/lib/fn/permission";
import {
  getActionLabelsForSubject,
  PROJECT_PERMISSION_OBJECT
} from "@app/pages/project/RoleDetailsBySlugPage/components/ProjectRoleModifySection.utils";
import { EditAccessRequestModal } from "@app/pages/secret-manager/SecretApprovalsPage/components/AccessApprovalRequest/components/EditAccessRequestModal";

import { getAccessDurationLabel } from "../AccessApprovalRequest.utils";

type TTranslate = (key: string, options?: Record<string, unknown>) => string;

// The four basic CRUD actions render with clean labels rather than the role editor's
// granular secret labels (e.g. "read" maps to "Read (legacy)" there), so existing
// secret requests keep reading naturally.
const actionLabelOverrides = (t: TTranslate): Record<string, string> => ({
  read: t("approvals-page.review.action-read"),
  create: t("approvals-page.review.action-create"),
  edit: t("approvals-page.review.action-edit"),
  delete: t("approvals-page.review.action-delete")
});

const humanizeSlug = (slug: string) =>
  slug
    .split(/[-_]/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");

const getSubjectLabel = (subject: string, t: TTranslate) => {
  if (subject === "all") return t("approvals-page.review.all-resources");
  return PROJECT_PERMISSION_OBJECT[subject as ProjectPermissionSub]?.title ?? humanizeSlug(subject);
};

const getActionLabel = (subject: string, action: string, t: TTranslate) => {
  const overrides = actionLabelOverrides(t);
  if (overrides[action]) return overrides[action];
  return getActionLabelsForSubject(subject as ProjectPermissionSub)[action] ?? humanizeSlug(action);
};

const conditionFieldLabels = (t: TTranslate): Record<string, string> => ({
  environment: t("approvals-page.common.environment"),
  secretPath: t("approvals-page.common.secret-path"),
  secretName: t("approvals-page.review.field-secret-name"),
  secretTags: t("approvals-page.review.field-secret-tags"),
  identityId: t("approvals-page.review.field-identity"),
  metadata: t("approvals-page.review.field-metadata")
});

const conditionOperatorLabels = (t: TTranslate): Record<string, string> => ({
  [PermissionConditionOperators.$EQ]: t("approvals-page.review.op-is"),
  [PermissionConditionOperators.$NEQ]: t("approvals-page.review.op-is-not"),
  [PermissionConditionOperators.$IN]: t("approvals-page.review.op-any-of"),
  [PermissionConditionOperators.$ALL]: t("approvals-page.review.op-all-of"),
  [PermissionConditionOperators.$GLOB]: t("approvals-page.review.op-matches"),
  [PermissionConditionOperators.$REGEX]: t("approvals-page.review.op-regex"),
  [PermissionConditionOperators.$ELEMENTMATCH]: t("approvals-page.review.op-element")
});

type FormattedCondition = { field: string; operator: string; value: string };

const formatConditionValue = (value: unknown) =>
  Array.isArray(value) ? value.join(", ") : String(value);

// Flatten a CASL conditions object into readable "field operator value" rows. A plain
// value is treated as equality; an operator object ({ $glob, $in, ... }) expands per operator.
const formatConditions = (
  conditions: Record<string, unknown>,
  t: TTranslate
): FormattedCondition[] => {
  const fieldLabels = conditionFieldLabels(t);
  const operatorLabels = conditionOperatorLabels(t);
  return Object.entries(conditions).flatMap(([field, raw]) => {
    const fieldLabel = fieldLabels[field] ?? humanizeSlug(field);

    if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
      return [
        {
          field: fieldLabel,
          operator: t("approvals-page.review.op-is"),
          value: formatConditionValue(raw)
        }
      ];
    }

    return Object.entries(raw as Record<string, unknown>).map(([operator, value]) => ({
      field: fieldLabel,
      operator: operatorLabels[operator] ?? operator,
      value: formatConditionValue(value)
    }));
  });
};

export const ReviewAccessRequestModal = ({
  isOpen,
  onOpenChange,
  request,
  projectSlug,
  canBypass,
  policies = [],
  members = [],
  onUpdate
}: {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  request: TAccessApprovalRequest & {
    user: { firstName?: string | null; lastName?: string | null; email?: string | null } | null;
    isRequestedByCurrentUser: boolean;
    isSelfApproveAllowed: boolean;
    isApprover: boolean;
  };
  projectSlug: string;
  canBypass: boolean;
  policies: TAccessApprovalPolicy[];
  members: TWorkspaceUser[];
  onUpdate: (request: TAccessApprovalRequest) => void;
}) => {
  const { t } = useTranslation();
  const [isLoading, setIsLoading] = useState<"approved" | "rejected" | "revoked" | null>(null);
  const [bypassApproval, setBypassApproval] = useState(false);

  const [bypassReason, setBypassReason] = useState("");
  const [revokeConfirmText, setRevokeConfirmText] = useState("");
  const { currentProject } = useProject();
  const { data: groupMemberships = [] } = useListWorkspaceGroups(currentProject?.id || "");
  const { user } = useUser();
  const { permission } = useProjectPermission();

  const { popUp, handlePopUpToggle, handlePopUpOpen } = usePopUp([
    "editRequest",
    "revokeConfirm"
  ] as const);

  const isSoftEnforcement = request.policy.enforcementLevel === EnforcementLevel.Soft;

  const assignPrivilegesConditions = useMemo(
    () => getMemberAssignPrivilegesConditions(permission),
    [permission]
  );

  const canRevokeAccess = useMemo(() => {
    if (request.isApprover) return true;

    const hasBasePermission = permission.can(
      ProjectPermissionMemberActions.AssignAdditionalPrivileges,
      ProjectPermissionSub.Member
    );
    if (!hasBasePermission) return false;

    const targetEmail = request.user?.email;
    if (!targetEmail) return false;

    return canModifyByGrantConditions({
      targetValue: targetEmail,
      allowed: assignPrivilegesConditions?.emails,
      forbidden: assignPrivilegesConditions?.forbiddenEmails,
      isMatch: (value, pattern) => picomatch.isMatch(value, pattern, { nocase: true })
    });
  }, [permission, assignPrivilegesConditions, request.user?.email, request.isApprover]);

  const accessDetails = {
    env:
      currentProject?.environments.find((env) => env.slug === request.environmentName)?.name ??
      request.environmentName,
    // secret path will be inside $glob operator
    secretPath: request.policy.secretPath,
    temporaryAccess: {
      isTemporary: request.isTemporary,
      temporaryRange: request.temporaryRange
    }
  };

  // Collapse the details grid to a single column when the environment name or secret
  // path is long enough that two side-by-side columns would feel cramped.
  const DETAILS_COLLAPSE_THRESHOLD = 30;
  const shouldCollapseDetails =
    (accessDetails.env?.length ?? 0) > DETAILS_COLLAPSE_THRESHOLD ||
    (accessDetails.secretPath?.length ?? 0) > DETAILS_COLLAPSE_THRESHOLD;

  const permissionGroups = useMemo(() => {
    // Group rules by subject + effect (allow/deny) + conditions: rules that differ only in
    // action collapse into one row, while a different scope or effect stays on its own row.
    // Every rule is surfaced (including deny rules and unknown subjects) so nothing a request
    // carries can be hidden from the reviewer.
    const groups = new Map<
      string,
      {
        key: string;
        subject: string;
        inverted: boolean;
        conditions?: Record<string, unknown>;
        actions: Set<string>;
      }
    >();

    (request.permissions ?? []).forEach((rule) => {
      const subjects = Array.isArray(rule.subject) ? rule.subject : [rule.subject];
      const actions = Array.isArray(rule.action) ? rule.action : [rule.action];
      const inverted = Boolean(rule.inverted);
      const conditions =
        rule.conditions && Object.keys(rule.conditions).length ? rule.conditions : undefined;
      const conditionKey = conditions ? JSON.stringify(conditions) : "";

      subjects.forEach((rawSubject) => {
        const subject = rawSubject || "all";
        const key = `${subject}::${inverted ? "deny" : "allow"}::${conditionKey}`;
        let group = groups.get(key);
        if (!group) {
          group = { key, subject, inverted, conditions, actions: new Set<string>() };
          groups.set(key, group);
        }
        actions.forEach((action) => action && group.actions.add(action));
      });
    });

    return Array.from(groups.values()).map((group) => ({
      key: group.key,
      label: getSubjectLabel(group.subject, t),
      inverted: group.inverted,
      actions: Array.from(group.actions).map((action) => ({
        value: action,
        label: getActionLabel(group.subject, action, t)
      })),
      conditions: group.conditions ? formatConditions(group.conditions, t) : []
    }));
  }, [request.permissions, t]);

  const reviewAccessRequest = useReviewAccessRequest();
  const revokeAccessRequest = useRevokeAccessRequest();

  const handleReview = useCallback(
    async (status: "approved" | "rejected") => {
      if (bypassApproval && bypassReason.length < 10) {
        createNotification({
          title: t("approvals-page.review.bypass-failed-title"),
          text: t("approvals-page.review.bypass-failed-text"),
          type: "error"
        });
        return;
      }

      setIsLoading(status);
      try {
        await reviewAccessRequest.mutateAsync({
          requestId: request.id,
          status,
          projectSlug,
          bypassReason: bypassApproval ? bypassReason : undefined
        });

        createNotification({
          title: t(
            status === "approved"
              ? "approvals-page.review.request-approved-title"
              : "approvals-page.review.request-rejected-title"
          ),
          text: t(
            status === "approved"
              ? "approvals-page.review.request-approved-text"
              : "approvals-page.review.request-rejected-text"
          ),
          type: status === "approved" ? "success" : "info"
        });
      } catch {
        setIsLoading(null);
        return;
      }

      setIsLoading(null);
      onOpenChange(false);
    },
    [bypassApproval, bypassReason, reviewAccessRequest, request, onOpenChange, t]
  );

  const handleRevoke = useCallback(async () => {
    setIsLoading("revoked");
    try {
      await revokeAccessRequest.mutateAsync({
        requestId: request.id,
        projectSlug
      });
      createNotification({
        title: t("approvals-page.review.access-revoked-title"),
        text: t("approvals-page.review.access-revoked-text"),
        type: "success"
      });
    } catch {
      setIsLoading(null);
      return;
    }
    setIsLoading(null);
    onOpenChange(false);
  }, [revokeAccessRequest, request, projectSlug, onOpenChange, t]);

  const approverSequence = useMemo(() => {
    const policy = policies.find((el) => el.id === request.policy.id);
    const reviewesGroupById = groupBy(request.reviewers, (i) => i.userId);
    const membersGroupById = groupBy(members, (i) => i.user.id);
    const projectGroupsGroupById = groupBy(groupMemberships, (i) => i.group.id);
    const approversBySequence = policy?.approvers?.reduce(
      (acc, curr) => {
        if (acc.length && acc[acc.length - 1].sequence === curr.sequence) {
          acc[acc.length - 1][curr.type]?.push(curr);

          return acc;
        }

        const approvals = curr.approvalsRequired || policy.approvals;
        const sequence = curr.sequence || 1;

        acc.push(
          curr.type === ApproverType.User
            ? { user: [curr], group: [], sequence, approvals }
            : { group: [curr], user: [], sequence, approvals }
        );

        return acc;
      },
      [] as {
        user: Approver[];
        group: Approver[];
        sequence?: number;
        approvals?: number;
      }[]
    );

    const approvers = approversBySequence?.map((approverChain) => {
      const reviewers = request.policy.approvers
        .filter((el) => (el.sequence || 1) === approverChain.sequence)
        .map((el) => ({
          ...el,
          status: reviewesGroupById?.[el.userId]?.[0]?.status
        }));
      const hasApproved =
        reviewers.filter((el) => el.status === "approved").length >=
        (approverChain?.approvals || 1);

      const hasRejected = reviewers.filter((el) => el.status === ApprovalStatus.REJECTED).length;
      return { ...approverChain, reviewers, hasApproved, hasRejected };
    });
    const currentSequenceApprover = approvers?.find((el) => !el.hasApproved);
    const currentSequence =
      currentSequenceApprover?.sequence ?? (approvers?.[approvers.length - 1]?.sequence ?? 1) + 1;
    const isMyReviewInThisSequence = currentSequenceApprover?.reviewers.find(
      (i) => i.userId === user.id
    );

    return {
      approvers,
      membersGroupById,
      projectGroupsGroupById,
      currentSequence,
      isMyReviewInThisSequence
    };
  }, [request, policies, members, groupMemberships, user]);

  const hasRejected = request.status === ApprovalStatus.REJECTED;
  const hasApproved = request.status === ApprovalStatus.APPROVED;
  const hasRevoked = request.status === ApprovalStatus.REVOKED;
  const hasExpired =
    !hasApproved &&
    !hasRejected &&
    !hasRevoked &&
    request.expiresAt &&
    new Date(request.expiresAt) < new Date();
  const hasAccessExpired =
    request.privilege &&
    request.isApproved &&
    new Date() > new Date(request.privilege.temporaryAccessEndTime || ("" as string));
  const isReviewedByMe = request.reviewers.find((i) => i.userId === user.id);

  const shouldBlockRequestActions =
    hasRejected ||
    hasApproved ||
    hasRevoked ||
    hasExpired ||
    isReviewedByMe ||
    (!approverSequence?.isMyReviewInThisSequence && !canBypass);

  const renderCompletedMessages = () => {
    if (hasExpired) return t("approvals-page.review.msg-expired");
    if (hasRejected) return t("approvals-page.review.msg-rejected");
    if (hasRevoked) {
      const revokedByEmail = request.revokedByUser?.email;
      return revokedByEmail
        ? t("approvals-page.review.msg-revoked-by", { email: revokedByEmail })
        : t("approvals-page.review.msg-revoked");
    }
    if (hasAccessExpired) return t("approvals-page.review.msg-access-expired");
    if (hasApproved && request.bypassReason) return t("approvals-page.review.msg-approved-bypass");
    if (hasApproved) return t("approvals-page.review.msg-approved");
    if (isReviewedByMe) return t("approvals-page.review.msg-reviewed");
    return t("approvals-page.review.msg-not-reviewer");
  };

  const renderCompletedDescription = () => {
    const stamp = (value: string | Date) => format(new Date(value), "MMM d, yyyy h:mm aa");
    if (hasExpired && request.expiresAt)
      return t("approvals-page.review.expired-on", { time: stamp(request.expiresAt) });
    if (hasRejected)
      return t("approvals-page.review.rejected-on", { time: stamp(request.updatedAt) });
    if (hasRevoked) {
      const timestamps = [
        request.approvedAt &&
          t("approvals-page.review.approved-on", { time: stamp(request.approvedAt) }),
        request.revokedAt &&
          t("approvals-page.review.revoked-on", { time: stamp(request.revokedAt) })
      ].filter(Boolean);
      return timestamps.length ? timestamps.join(" · ") : null;
    }
    if (hasAccessExpired) {
      const approvedAt = stamp(request.approvedAt || request.updatedAt);
      const endTime = request.privilege?.temporaryAccessEndTime;
      const expiredAt = endTime ? stamp(endTime) : null;
      return expiredAt
        ? t("approvals-page.review.approved-expired-on", {
            approved: approvedAt,
            expired: expiredAt
          })
        : t("approvals-page.review.approved-on", { time: approvedAt });
    }
    if (hasApproved) {
      return t("approvals-page.review.approved-on", {
        time: stamp(request.approvedAt || request.updatedAt)
      });
    }
    return null;
  };

  const getBannerVariant = () => {
    if (hasRejected || hasRevoked || hasExpired || hasAccessExpired) return "danger";
    if (hasApproved) return request.bypassReason ? "warning" : "success";
    return "info";
  };
  const completedMessageVariant = getBannerVariant();
  const completedDescription = renderCompletedDescription();

  const renderBannerIcon = () => {
    if (hasExpired || hasAccessExpired) return <TimerIcon />;
    if (hasApproved && request.bypassReason) return <ShieldAlertIcon />;
    if (completedMessageVariant === "danger") return <TriangleAlertIcon />;
    if (completedMessageVariant === "success") return <CheckIcon />;
    return <InfoIcon />;
  };

  // users can always reject (cancel) their own request; approvers can reject others'
  // requests regardless of the self-approval setting (that only governs your own request)
  const isRejectionDisabled = request.isRequestedByCurrentUser
    ? false
    : !request.isApprover && !bypassApproval;

  const requesterFullName = [request.user?.firstName, request.user?.lastName]
    .filter(Boolean)
    .join(" ");
  const requesterDisplay =
    requesterFullName && request.user?.email
      ? `${requesterFullName} (${request.user.email})`
      : null;

  // The status banner moved to the top of the sheet, so the footer only renders when there
  // are actions to take: Approve/Reject when unblocked, or Revoke on an approved request.
  const showFooter = !shouldBlockRequestActions || (hasApproved && canRevokeAccess);

  type ApproverChain = NonNullable<typeof approverSequence.approvers>[number];

  const approvers = approverSequence?.approvers ?? [];

  const getStatusBadge = (approver: ApproverChain) => {
    if (approver.hasRejected)
      return (
        <Badge variant="danger">
          <BanIcon />
          {t("approvals-page.common.rejected")}
        </Badge>
      );
    if (approver.hasApproved)
      return (
        <Badge variant="success">
          <CheckIcon />
          {t("approvals-page.common.approved")}
        </Badge>
      );
    if (approverSequence?.currentSequence === approver.sequence && !hasExpired)
      return (
        <Badge variant="warning">
          <HourglassIcon />
          {t("approvals-page.common.pending")}
        </Badge>
      );
    return null;
  };

  const getReviewerStatusBadge = (status?: ApprovalStatus) => {
    if (status === ApprovalStatus.APPROVED)
      return (
        <Badge variant="success">
          <CheckIcon />
          {t("approvals-page.common.approved")}
        </Badge>
      );
    if (status === ApprovalStatus.REJECTED)
      return (
        <Badge variant="danger">
          <BanIcon />
          {t("approvals-page.common.rejected")}
        </Badge>
      );
    return (
      <Badge variant="warning">
        <HourglassIcon />
        {t("approvals-page.common.pending")}
      </Badge>
    );
  };

  const renderReviewerProgress = (approver: ApproverChain, badge: React.ReactNode) => {
    if (!badge) return null;

    return (
      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            className="rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={t("approvals-page.review.progress-aria", { step: approver.sequence ?? 1 })}
          >
            {badge}
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="end"
          className="z-[70] max-h-64 thin-scrollbar w-72 overflow-y-auto px-3 py-2.5"
          aria-label={t("approvals-page.review.progress-label", { step: approver.sequence ?? 1 })}
        >
          <div className="mb-2 text-sm font-medium text-foreground">
            {t("approvals-page.review.progress")}
          </div>
          <ul className="flex flex-col divide-y divide-border">
            {approver.reviewers.map((reviewer, index) => {
              const reviewerName =
                reviewer.userId === user.id
                  ? t("approvals-page.common.you")
                  : reviewer.username ||
                    reviewer.email ||
                    reviewer.userId ||
                    t("approvals-page.common.unknown-reviewer");

              return (
                <li
                  key={reviewer.userId ?? `reviewer-${index + 1}`}
                  className={twMerge(
                    "flex items-center justify-between gap-3 py-2 text-sm first:pt-0 last:pb-0",
                    !reviewer.isOrgMembershipActive && "opacity-50"
                  )}
                >
                  <span className="min-w-0 truncate text-foreground">{reviewerName}</span>
                  {getReviewerStatusBadge(reviewer.status as ApprovalStatus | undefined)}
                </li>
              );
            })}
          </ul>
        </PopoverContent>
      </Popover>
    );
  };

  const canReadMembers = permission.can(
    ProjectPermissionMemberActions.Read,
    ProjectPermissionSub.Member
  );

  const renderApproverMembers = (approver: ApproverChain) => {
    const users = [...approver.user].sort(
      (first, second) => Number(second.id === user.id) - Number(first.id === user.id)
    );

    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        {users.map((el) => {
          if (el.id === user.id) {
            return (
              <span className="flex items-center gap-1.5 font-medium text-warning" key={el.id}>
                <UserIcon className="size-3.5 shrink-0" />
                {t("approvals-page.common.you")}
              </span>
            );
          }

          const member = approverSequence?.membersGroupById?.[el.id]?.[0];

          if (!member) {
            const policyApprover = request.policy.approvers.find((a) => a.userId === el.id);
            const approverName = policyApprover?.email || policyApprover?.username || el.id;

            // We can only assert an approver was removed when we can read project members.
            // A viewer without member:read (e.g. a NoAccess requester viewing their own
            // request) gets an empty members list, so absence here means "not visible to me",
            // not "removed". Fall back to the identity carried on the request and surface only
            // org-level status, which the request payload does include.
            if (!canReadMembers) {
              if (policyApprover && !policyApprover.isOrgMembershipActive) {
                return (
                  <span className="flex items-center gap-1.5 opacity-40" key={el.id}>
                    <UserIcon className="size-3.5 shrink-0 text-muted" />
                    {approverName}
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Badge variant="neutral">
                          <BanIcon />
                          {t("approvals-page.common.inactive")}
                        </Badge>
                      </TooltipTrigger>
                      <TooltipContent>
                        {t("approvals-page.common.inactive-membership")}
                      </TooltipContent>
                    </Tooltip>
                  </span>
                );
              }

              return (
                <span className="flex items-center gap-1.5" key={el.id}>
                  <UserIcon className="size-3.5 shrink-0 text-muted" />
                  {approverName}
                </span>
              );
            }

            return (
              <span className="flex items-center gap-1.5 opacity-40" key={el.id}>
                <UserIcon className="size-3.5 shrink-0 text-muted" />
                {approverName}
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Badge variant="neutral">
                      <BanIcon />
                      {t("approvals-page.common.removed")}
                    </Badge>
                  </TooltipTrigger>
                  <TooltipContent>{t("approvals-page.common.removed-from-project")}</TooltipContent>
                </Tooltip>
              </span>
            );
          }

          return member.user.isOrgMembershipActive ? (
            <span className="flex items-center gap-1.5" key={member.user.id}>
              <UserIcon className="size-3.5 shrink-0 text-muted" />
              {member.user.username}
            </span>
          ) : (
            <span className="flex items-center gap-1.5 opacity-40" key={member.user.id}>
              <UserIcon className="size-3.5 shrink-0 text-muted" />
              {member.user.username}
              <Tooltip>
                <TooltipTrigger asChild>
                  <Badge variant="neutral">
                    <BanIcon />
                    Inactive
                  </Badge>
                </TooltipTrigger>
                <TooltipContent>
                  This user has been deactivated and no longer has an active organization
                  membership.
                </TooltipContent>
              </Tooltip>
            </span>
          );
        })}
        {approver.group.map((el) => (
          <span className="flex items-center gap-1.5" key={el.id}>
            <UsersIcon className="size-3.5 shrink-0 text-muted" />
            {approverSequence?.projectGroupsGroupById?.[el.id]?.[0]?.group?.name ?? el.id}
          </span>
        ))}
      </div>
    );
  };

  return (
    <>
      <Sheet open={isOpen} onOpenChange={onOpenChange}>
        <SheetContent
          className="flex h-full flex-col gap-y-0 overflow-hidden sm:max-w-2xl"
          onOpenAutoFocus={(event) => event.preventDefault()}
        >
          <SheetHeader className="border-b">
            <SheetTitle>{t("approvals-page.review.title")}</SheetTitle>
            <SheetDescription>{t("approvals-page.review.description")}</SheetDescription>
          </SheetHeader>
          <div className="flex min-h-0 thin-scrollbar flex-1 flex-col gap-4 overflow-y-auto p-4">
            {shouldBlockRequestActions && (
              <Alert variant={completedMessageVariant}>
                {renderBannerIcon()}
                <AlertTitle>{renderCompletedMessages()}</AlertTitle>
                {completedDescription && (
                  <AlertDescription>{completedDescription}</AlertDescription>
                )}
                {hasApproved && request.bypassReason && (
                  <AlertDescription className="mt-2 break-words">
                    <span className="font-medium text-warning">
                      {t("approvals-page.common.reason")}
                    </span>{" "}
                    {request.bypassReason}
                  </AlertDescription>
                )}
              </Alert>
            )}
            <div className="flex flex-col gap-3 rounded-lg bg-container p-3 text-foreground">
              <div className="flex items-start gap-2 text-sm text-accent">
                <ProjectIcon className="mt-0.5 size-4 shrink-0 text-project" />
                <p>
                  {requesterDisplay
                    ? t("approvals-page.review.requested-by", { name: requesterDisplay })
                    : t("approvals-page.review.requested-by-user")}
                </p>
              </div>
              <div
                className={twMerge(
                  "flex gap-x-8 gap-y-4",
                  shouldCollapseDetails ? "flex-col" : "flex-wrap"
                )}
              >
                <Detail className={shouldCollapseDetails ? undefined : "min-w-36 flex-[1_1_0]"}>
                  <DetailLabel>{t("approvals-page.common.environment")}</DetailLabel>
                  <DetailValue className="break-words">{accessDetails.env}</DetailValue>
                </Detail>
                <Detail className={shouldCollapseDetails ? undefined : "min-w-36 flex-[1_1_0]"}>
                  <DetailLabel>{t("approvals-page.common.secret-path")}</DetailLabel>
                  <DetailValue className="break-words">{accessDetails.secretPath}</DetailValue>
                </Detail>
                <Detail className={shouldCollapseDetails ? undefined : "min-w-36 flex-[1_1_0]"}>
                  <DetailLabel>{t("approvals-page.review.access-duration")}</DetailLabel>
                  <DetailValue>
                    <div className="flex min-w-0 items-center gap-1">
                      {getAccessDurationLabel(
                        accessDetails.temporaryAccess.isTemporary,
                        accessDetails.temporaryAccess.temporaryRange,
                        t
                      )}
                      {request.isApprover && request.status === ApprovalStatus.PENDING && (
                        <>
                          <EditAccessRequestModal
                            isOpen={popUp.editRequest.isOpen}
                            onOpenChange={(open) => handlePopUpToggle("editRequest", open)}
                            accessRequest={request}
                            onComplete={onUpdate}
                            projectSlug={projectSlug}
                          />
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <IconButton
                                onClick={() => handlePopUpOpen("editRequest")}
                                variant="ghost"
                                size="xs"
                                tabIndex={-1}
                                aria-label={t("approvals-page.review.edit-duration-aria")}
                                className="-my-1"
                              >
                                <SquarePenIcon />
                              </IconButton>
                            </TooltipTrigger>
                            <TooltipContent>
                              {t("approvals-page.review.edit-duration")}
                            </TooltipContent>
                          </Tooltip>
                        </>
                      )}
                    </div>
                  </DetailValue>
                </Detail>
                {request.note && (
                  <Detail className="w-full flex-none">
                    <DetailLabel>{t("approvals-page.common.note")}</DetailLabel>
                    <DetailValue>{request.note}</DetailValue>
                  </Detail>
                )}
                {request.expiresAt &&
                  request.status === ApprovalStatus.PENDING &&
                  new Date(request.expiresAt) > new Date() && (
                    <Detail className={shouldCollapseDetails ? undefined : "min-w-36 flex-[1_1_0]"}>
                      <DetailLabel>{t("approvals-page.review.request-expires")}</DetailLabel>
                      <DetailValue>
                        <span>
                          {t("approvals-page.review.in-duration", {
                            duration: ms(new Date(request.expiresAt).getTime() - Date.now(), {
                              long: true
                            })
                          })}
                        </span>
                      </DetailValue>
                    </Detail>
                  )}
              </div>
            </div>

            <section className="flex flex-col gap-3">
              <h3 className="text-sm font-medium text-foreground">
                {t("approvals-page.review.requested-permissions")}
              </h3>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("approvals-page.review.col-resource")}</TableHead>
                    <TableHead>{t("approvals-page.review.col-permissions")}</TableHead>
                    <TableHead>{t("approvals-page.common.conditions")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {permissionGroups.length ? (
                    permissionGroups.map((group) => (
                      <TableRow key={group.key}>
                        <TableCell className="py-2 align-middle font-medium text-foreground">
                          <div className="flex items-center gap-2">
                            {group.label}
                            {group.inverted && (
                              <Badge variant="danger">
                                <BanIcon />
                                {t("approvals-page.common.deny")}
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="py-2 align-middle whitespace-normal">
                          <div className="flex flex-wrap gap-1.5">
                            {group.actions.map((action) => (
                              <Badge key={action.value} variant="neutral">
                                {action.label}
                              </Badge>
                            ))}
                          </div>
                        </TableCell>
                        <TableCell className="py-2 align-middle">
                          {group.conditions.length ? (
                            <HoverCard openDelay={100} closeDelay={100}>
                              <HoverCardTrigger asChild>
                                <button
                                  type="button"
                                  className="flex items-center gap-1 text-xs text-accent transition-colors hover:text-foreground"
                                >
                                  <FilterIcon className="size-3.5 shrink-0" />
                                  {t(
                                    group.conditions.length === 1
                                      ? "approvals-page.common.condition-one"
                                      : "approvals-page.common.condition-many",
                                    { count: group.conditions.length }
                                  )}
                                </button>
                              </HoverCardTrigger>
                              <HoverCardContent align="end" className="z-[70] w-auto max-w-xs">
                                <div className="mb-1.5 text-xs font-medium text-foreground">
                                  {t("approvals-page.common.conditions")}
                                </div>
                                <div className="flex flex-col gap-1">
                                  {group.conditions.map((condition, idx) => (
                                    <div
                                      key={`${group.key}-condition-${idx + 1}`}
                                      className="text-xs text-foreground"
                                    >
                                      <span className="text-muted">{condition.field}</span>{" "}
                                      {condition.operator}{" "}
                                      <span className="font-medium text-foreground">
                                        {condition.value}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </HoverCardContent>
                            </HoverCard>
                          ) : (
                            <span className="text-xs text-muted">
                              {t("approvals-page.common.none")}
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={3} className="text-muted">
                        {t("approvals-page.review.no-permissions")}
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </section>

            <section className="flex flex-col gap-3">
              <h3 className="text-sm font-medium text-foreground">
                {t("approvals-page.review.approvers")}
              </h3>
              {approvers.length === 1 ? (
                <ItemGroup className="gap-0 rounded-lg border border-border bg-container">
                  <Item className="flex-nowrap items-start rounded-none border-0">
                    <ItemContent className="min-w-0 gap-1.5">
                      {renderApproverMembers(approvers[0])}
                    </ItemContent>
                    <ItemActions className="shrink-0">
                      {renderReviewerProgress(approvers[0], getStatusBadge(approvers[0]))}
                      <span className="text-xs whitespace-nowrap text-muted">
                        {t(
                          (approvers[0].approvals ?? 1) === 1
                            ? "approvals-page.common.approval-required-one"
                            : "approvals-page.common.approval-required-many",
                          { count: approvers[0].approvals ?? 1 }
                        )}
                      </span>
                    </ItemActions>
                  </Item>
                </ItemGroup>
              ) : (
                <ItemGroup className="gap-0 rounded-lg border border-border bg-container">
                  {approvers.map((approver, index) => {
                    const isInactive =
                      approverSequence?.currentSequence < (approver.sequence ?? approvers.length);
                    const badge = getStatusBadge(approver);

                    return (
                      <Fragment key={`approval-list-${index + 1}`}>
                        {index > 0 && <ItemSeparator className="m-0" />}
                        <Item
                          className={twMerge(
                            "flex-nowrap items-start rounded-none border-0",
                            isInactive && "opacity-50"
                          )}
                        >
                          <ItemMedia>
                            <Badge variant="neutral">
                              {t("approvals-page.common.step", { number: index + 1 })}
                            </Badge>
                          </ItemMedia>
                          <ItemContent className="min-w-0 gap-1.5">
                            {renderApproverMembers(approver)}
                          </ItemContent>
                          <ItemActions className="shrink-0">
                            {renderReviewerProgress(approver, badge)}
                            <span className="text-xs whitespace-nowrap text-muted">
                              {t(
                                (approver.approvals ?? 1) === 1
                                  ? "approvals-page.common.approval-required-one"
                                  : "approvals-page.common.approval-required-many",
                                { count: approver.approvals ?? 1 }
                              )}
                            </span>
                          </ItemActions>
                        </Item>
                      </Fragment>
                    );
                  })}
                </ItemGroup>
              )}
            </section>
          </div>
          <SheetFooter className={twMerge("flex-col border-t", !showFooter && "hidden")}>
            {!shouldBlockRequestActions && (
              <>
                {isSoftEnforcement && request.isRequestedByCurrentUser && canBypass && (
                  <div className="mb-2 flex flex-col space-y-2">
                    <div className="flex items-center gap-2">
                      <Checkbox
                        onCheckedChange={(checked) => setBypassApproval(checked === true)}
                        isChecked={bypassApproval}
                        id="byPassApproval"
                        variant="warning"
                      />
                      <Label htmlFor="byPassApproval" className="text-xs font-normal text-warning">
                        {t("approvals-page.review.bypass-label")}
                      </Label>
                    </div>
                    {bypassApproval && (
                      <Field className="mt-2">
                        <FieldLabel htmlFor="bypassReason">
                          {t("approvals-page.review.bypass-reason")}
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <TriangleAlertIcon className="text-warning" />
                            </TooltipTrigger>
                            <TooltipContent>
                              {t("approvals-page.review.bypass-tooltip")}
                            </TooltipContent>
                          </Tooltip>
                        </FieldLabel>
                        <TextArea
                          id="bypassReason"
                          value={bypassReason}
                          onChange={(e) => setBypassReason(e.currentTarget.value)}
                          placeholder={t("approvals-page.review.bypass-placeholder")}
                        />
                      </Field>
                    )}
                  </div>
                )}
                <div className="space-x-2">
                  <Button
                    isPending={isLoading === "approved"}
                    isDisabled={
                      Boolean(isLoading) ||
                      (!(
                        request.isApprover &&
                        (!request.isRequestedByCurrentUser || request.isSelfApproveAllowed)
                      ) &&
                        !bypassApproval)
                    }
                    onClick={() => handleReview("approved")}
                    size="sm"
                    variant={!request.isApprover && isSoftEnforcement ? "danger" : "project"}
                  >
                    <CheckIcon />
                    {t("approvals-page.review.approve")}
                  </Button>
                  <Button
                    isPending={isLoading === "rejected"}
                    isDisabled={!!isLoading || isRejectionDisabled}
                    onClick={() => handleReview("rejected")}
                    size="sm"
                    variant="danger"
                  >
                    <BanIcon />
                    {t("approvals-page.review.reject")}
                  </Button>
                </div>
              </>
            )}
            {hasApproved && canRevokeAccess && (
              <div>
                <Button
                  isDisabled={Boolean(isLoading)}
                  onClick={() => handlePopUpOpen("revokeConfirm")}
                  size="sm"
                  variant="danger"
                >
                  {t("approvals-page.review.revoke")}
                </Button>
              </div>
            )}
          </SheetFooter>
        </SheetContent>
      </Sheet>
      <AlertDialog
        open={popUp.revokeConfirm.isOpen}
        onOpenChange={(open) => {
          handlePopUpToggle("revokeConfirm", open);
          if (!open) setRevokeConfirmText("");
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("approvals-page.review.revoke-title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("approvals-page.review.revoke-desc")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="flex flex-col gap-2">
            <Label htmlFor="revoke-confirm">
              {t("approvals-page.review.revoke-type-prefix")}{" "}
              <span className="font-semibold text-foreground">confirm</span>{" "}
              {t("approvals-page.review.revoke-type-suffix")}
            </Label>
            <Input
              id="revoke-confirm"
              value={revokeConfirmText}
              onChange={(e) => setRevokeConfirmText(e.target.value)}
              placeholder="confirm"
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setRevokeConfirmText("")}>
              {t("approvals-page.common.cancel")}
            </AlertDialogCancel>
            <Button
              variant="danger"
              isPending={isLoading === "revoked"}
              isDisabled={revokeConfirmText !== "confirm" || isLoading === "revoked"}
              onClick={handleRevoke}
            >
              {t("approvals-page.review.revoke")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};
