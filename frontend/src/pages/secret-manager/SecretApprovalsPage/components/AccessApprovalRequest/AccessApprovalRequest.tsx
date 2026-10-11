/* eslint-disable no-nested-ternary */
/* eslint-disable react/jsx-no-useless-fragment */
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { format, formatDistance } from "date-fns";
import {
  BanIcon,
  CheckIcon,
  ChevronDownIcon,
  ClipboardCheckIcon,
  EllipsisIcon,
  EyeIcon,
  FilterIcon,
  HourglassIcon,
  LucideIcon,
  PlusIcon,
  SearchIcon,
  ShieldBanIcon,
  TimerIcon
} from "lucide-react";

import { UpgradePlanModal } from "@app/components/license/UpgradePlanModal";
import {
  Badge,
  Button,
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Combobox,
  DocumentationLinkBadge,
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  IconButton,
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  Pagination,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  type TableSortDirection,
  Tabs,
  TabsList,
  TabsTrigger,
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from "@app/components/v3";
import { cn } from "@app/components/v3/utils";
import { ROUTE_PATHS } from "@app/const/routes";
import {
  ProjectPermissionMemberActions,
  ProjectPermissionSub,
  useProject,
  useProjectPermission,
  useSubscription,
  useUser
} from "@app/context";
import {
  getUserTablePreference,
  PreferenceKey,
  setUserTablePreference
} from "@app/helpers/userTablePreferences";
import { usePagination, usePopUp, useResetPageHelper } from "@app/hooks";
import { useGetWorkspaceUsers } from "@app/hooks/api";
import {
  accessApprovalKeys,
  useGetAccessApprovalPolicies,
  useGetAccessApprovalRequests,
  useGetAccessRequestsCount
} from "@app/hooks/api/accessApproval/queries";
import { TAccessApprovalRequest } from "@app/hooks/api/accessApproval/types";
import { EnforcementLevel } from "@app/hooks/api/policies/enums";
import { queryClient } from "@app/hooks/api/reactQuery";
import { ApprovalStatus, TWorkspaceUser } from "@app/hooks/api/types";

import { RequestAccessModal } from "./components/RequestAccessModal";
import { ReviewAccessRequestModal } from "./components/ReviewAccessModal";
import {
  formatAccessDuration,
  getAccessRequestState,
  parseAccessDurationMs
} from "./AccessApprovalRequest.utils";

enum AccessRequestOrderBy {
  Duration = "duration",
  Environment = "environment",
  SecretPath = "secret-path",
  RequestedBy = "requested-by",
  RequestedAt = "requested-at"
}

type ClosedRequestFilter = Exclude<ReturnType<typeof getAccessRequestState>, "pending">;

export const AccessApprovalRequest = ({
  projectSlug,
  projectId
}: {
  projectSlug: string;
  projectId: string;
}) => {
  const { t } = useTranslation();
  const closedRequestFiltersOptions: { label: string; value: ClosedRequestFilter }[] = [
    { label: t("approvals-page.common.approved"), value: "approved" },
    { label: t("approvals-page.common.rejected"), value: "rejected" },
    { label: t("approvals-page.common.revoked"), value: "revoked" },
    { label: t("approvals-page.common.expired"), value: "expired" },
    { label: t("approvals-page.common.policy-deleted"), value: "policy-deleted" }
  ];
  const [selectedRequest, setSelectedRequest] = useState<
    | (TAccessApprovalRequest & {
        user: { firstName?: string | null; lastName?: string | null; email?: string | null } | null;
        isRequestedByCurrentUser: boolean;
        isSelfApproveAllowed: boolean;
        isApprover: boolean;
        isDisabled?: boolean;
      })
    | null
  >(null);

  const { handlePopUpOpen, popUp, handlePopUpClose } = usePopUp([
    "requestAccess",
    "reviewRequest",
    "upgradePlan"
  ] as const);
  const { permission } = useProjectPermission();
  const { user } = useUser();
  const { subscription } = useSubscription();
  const { currentProject } = useProject();
  const canReadMembers = permission.can(
    ProjectPermissionMemberActions.Read,
    ProjectPermissionSub.Member
  );
  const navigate = useNavigate({
    from: ROUTE_PATHS.SecretManager.ApprovalPage.path
  });
  const searchParams = useSearch({
    from: ROUTE_PATHS.SecretManager.ApprovalPage.id
  });

  const { requestId } = searchParams;

  const { data: members, isPending: areMembersPending } = useGetWorkspaceUsers(projectId, true);
  const membersGroupById = useMemo(
    () =>
      members?.reduce<Record<string, TWorkspaceUser>>(
        (prev, curr) => ({ ...prev, [curr.user.id]: curr }),
        {}
      ),
    [members]
  );

  const environmentNamesBySlug = useMemo(
    () =>
      (currentProject?.environments ?? []).reduce<Record<string, string>>(
        (prev, curr) => ({ ...prev, [curr.slug]: curr.name }),
        {}
      ),
    [currentProject?.environments]
  );
  const environmentOptions = (currentProject?.environments ?? []).map((environment) => ({
    value: environment.slug,
    label: environment.name
  }));
  const requesterOptions = (members ?? []).map(({ user: membershipUser }) => ({
    value: membershipUser.id,
    label: membershipUser.username
  }));

  const [statusFilter, setStatusFilter] = useState<"open" | "close">("open");
  const [requestedByFilter, setRequestedByFilter] = useState<string | undefined>(undefined);
  const [envFilter, setEnvFilter] = useState<string | undefined>(undefined);
  const [closedRequestFilters, setClosedRequestFilters] = useState<ClosedRequestFilter[]>(() =>
    closedRequestFiltersOptions.map(({ value }) => value)
  );
  const [sort, setSort] = useState<{
    column: AccessRequestOrderBy;
    direction: Exclude<TableSortDirection, "none">;
  } | null>(null);
  const validEnvFilter =
    envFilter &&
    currentProject?.environments &&
    !currentProject.environments.some(({ slug }) => slug === envFilter)
      ? undefined
      : envFilter;
  const validRequestedByFilter =
    requestedByFilter &&
    canReadMembers &&
    (areMembersPending ||
      members?.some(({ user: membershipUser }) => membershipUser.id === requestedByFilter))
      ? requestedByFilter
      : undefined;

  const { data: requestCount } = useGetAccessRequestsCount({
    projectSlug
  });

  const { data: policies, isPending: policiesLoading } = useGetAccessApprovalPolicies({
    projectSlug
  });

  const {
    data: requests,
    refetch: refetchRequests,
    isPending: areRequestsPending
  } = useGetAccessApprovalRequests({
    projectSlug,
    authorUserId: validRequestedByFilter,
    envSlug: validEnvFilter
  });

  const { search, setSearch, setPage, page, perPage, setPerPage, offset } = usePagination("", {
    initPerPage: getUserTablePreference("accessRequestsTable", PreferenceKey.PerPage, 20)
  });

  const handlePerPageChange = (newPerPage: number) => {
    setPerPage(newPerPage);
    setUserTablePreference("accessRequestsTable", PreferenceKey.PerPage, newPerPage);
  };

  const isRequestExpired = useCallback((request: TAccessApprovalRequest) => {
    return getAccessRequestState(request) === "expired";
  }, []);

  const filteredRequests = useMemo(() => {
    let accessRequests: typeof requests;

    if (statusFilter === "open")
      accessRequests = requests?.filter((request) => getAccessRequestState(request) === "pending");
    else if (statusFilter === "close")
      accessRequests = requests?.filter((request) => getAccessRequestState(request) !== "pending");

    if (statusFilter === "close") {
      accessRequests = accessRequests?.filter((request) => {
        const requestState = getAccessRequestState(request);
        return requestState !== "pending" && closedRequestFilters.includes(requestState);
      });
    }

    return (
      accessRequests?.filter((request) => {
        const { environmentName, requestedByUser } = request;
        const environmentDisplayName = environmentNamesBySlug[environmentName] ?? environmentName;

        const searchValue = search.trim().toLowerCase();

        return (
          environmentName?.toLowerCase().includes(searchValue) ||
          environmentDisplayName?.toLowerCase().includes(searchValue) ||
          `${requestedByUser?.email ?? ""} ${requestedByUser?.firstName ?? ""} ${requestedByUser?.lastName ?? ""}`
            .toLowerCase()
            .includes(searchValue)
        );
      }) ?? []
    );
  }, [requests, statusFilter, search, closedRequestFilters, environmentNamesBySlug]);

  const sortedRequests = useMemo(() => {
    if (!sort) return filteredRequests;

    const getRequesterName = (request: TAccessApprovalRequest) => {
      const requester =
        membersGroupById?.[request.requestedByUserId]?.user || request.requestedByUser;

      return (
        [requester?.firstName, requester?.lastName].filter(Boolean).join(" ") ||
        requester?.email ||
        ""
      );
    };

    return [...filteredRequests].sort((requestOne, requestTwo) => {
      let comparison = 0;

      switch (sort.column) {
        case AccessRequestOrderBy.Duration:
          comparison =
            (requestOne.isTemporary
              ? (parseAccessDurationMs(requestOne.temporaryRange) ?? 0)
              : Number.MAX_SAFE_INTEGER) -
            (requestTwo.isTemporary
              ? (parseAccessDurationMs(requestTwo.temporaryRange) ?? 0)
              : Number.MAX_SAFE_INTEGER);
          break;
        case AccessRequestOrderBy.Environment:
          comparison = (
            environmentNamesBySlug[requestOne.environmentName] ?? requestOne.environmentName
          ).localeCompare(
            environmentNamesBySlug[requestTwo.environmentName] ?? requestTwo.environmentName
          );
          break;
        case AccessRequestOrderBy.SecretPath:
          comparison = (requestOne.policy.secretPath ?? "").localeCompare(
            requestTwo.policy.secretPath ?? ""
          );
          break;
        case AccessRequestOrderBy.RequestedBy:
          comparison = getRequesterName(requestOne).localeCompare(getRequesterName(requestTwo));
          break;
        case AccessRequestOrderBy.RequestedAt:
          comparison =
            new Date(requestOne.createdAt).getTime() - new Date(requestTwo.createdAt).getTime();
          break;
        default:
          break;
      }

      return sort.direction === "ascending" ? comparison : -comparison;
    });
  }, [environmentNamesBySlug, filteredRequests, membersGroupById, sort]);

  const getSortDirection = (column: AccessRequestOrderBy): TableSortDirection =>
    sort?.column === column ? sort.direction : "none";

  const handleSort = (column: AccessRequestOrderBy, direction: TableSortDirection) => {
    setSort(direction === "none" ? null : { column, direction });
  };

  const getSortIconClassName = (column: AccessRequestOrderBy) => {
    const direction = getSortDirection(column);

    return cn(
      "transition-transform",
      direction === "descending" && "rotate-180",
      direction === "none" && "opacity-30"
    );
  };

  useEffect(() => {
    if (
      envFilter &&
      currentProject?.environments &&
      !currentProject.environments.some(({ slug }) => slug === envFilter)
    ) {
      setEnvFilter(undefined);
    }
  }, [currentProject?.environments, envFilter]);

  useEffect(() => {
    if (
      requestedByFilter &&
      (!canReadMembers ||
        (!areMembersPending &&
          !members?.some(({ user: membershipUser }) => membershipUser.id === requestedByFilter)))
    ) {
      setRequestedByFilter(undefined);
    }
  }, [areMembersPending, canReadMembers, members, requestedByFilter]);

  useResetPageHelper({
    totalCount: filteredRequests.length,
    offset,
    setPage
  });

  const generateRequestDetails = useCallback(
    (request: TAccessApprovalRequest) => {
      const requestState = getAccessRequestState(request);
      const isReviewedByUser =
        request.reviewers.findIndex(({ userId }) => userId === user.id) !== -1;
      const isRejectedByAnyone =
        request.status === ApprovalStatus.REJECTED ||
        request.reviewers.some(({ status }) => status === ApprovalStatus.REJECTED);
      const isApprover =
        request.policy.approvers.findIndex((el) => el.userId === user.id || "") !== -1;
      const isAccepted = requestState === "approved";
      const isSoftEnforcement = request.policy.enforcementLevel === EnforcementLevel.Soft;
      const isRequestedByCurrentUser = request.requestedByUserId === user.id;
      const isSelfApproveAllowed = request.policy.allowedSelfApprovals;
      const userReviewStatus = request.reviewers.find(({ userId }) => userId === user.id)?.status;
      const canBypass =
        !request.policy.bypassers.length || request.policy.bypassers.includes(user.id);

      let displayData: {
        label: string;
        type: "warning" | "danger" | "success";
        tooltipContent?: string;
        icon: LucideIcon | null;
      } = {
        label: "",
        type: "warning",
        icon: null
      };

      const isRevoked = requestState === "revoked";
      const isPolicyDeleted = requestState === "policy-deleted";

      const isAccessExpired =
        request.privilege &&
        request.isApproved &&
        new Date() > new Date(request.privilege.temporaryAccessEndTime || ("" as string));

      const hasRequestExpired = requestState === "expired";

      if (hasRequestExpired)
        displayData = {
          label: t("approvals-page.common.expired"),
          type: "danger",
          icon: TimerIcon,
          tooltipContent: t("approvals-page.access.expired-at", {
            time: format(request.expiresAt!, "M/d/yyyy h:mm aa")
          })
        };
      else if (isRevoked)
        displayData = {
          label: t("approvals-page.common.revoked"),
          type: "danger",
          icon: ShieldBanIcon,
          tooltipContent: request.revokedAt
            ? t("approvals-page.access.revoked-at", {
                time: format(request.revokedAt, "M/d/yyyy h:mm aa")
              })
            : undefined
        };
      else if (isAccessExpired)
        displayData = {
          label: t("approvals-page.access.access-expired"),
          type: "danger",
          icon: TimerIcon,
          tooltipContent: request.privilege?.temporaryAccessEndTime
            ? t("approvals-page.access.expired-at", {
                time: format(request.privilege.temporaryAccessEndTime, "M/d/yyyy h:mm aa")
              })
            : undefined
        };
      else if (isAccepted)
        displayData = {
          label: t("approvals-page.access.access-granted"),
          type: "success",
          icon: CheckIcon,
          tooltipContent: t("approvals-page.access.granted-at", {
            time: format(request.updatedAt, "M/d/yyyy h:mm aa")
          })
        };
      else if (requestState === "rejected")
        displayData = {
          label: t("approvals-page.common.rejected"),
          type: "danger",
          icon: BanIcon,
          tooltipContent: t("approvals-page.access.rejected-at", {
            time: format(request.updatedAt, "M/d/yyyy h:mm aa")
          })
        };
      else if (isPolicyDeleted)
        displayData = {
          label: t("approvals-page.common.policy-deleted"),
          type: "danger",
          icon: ShieldBanIcon
        };
      else if (userReviewStatus === ApprovalStatus.APPROVED) {
        displayData = {
          label: t("approvals-page.access.pending-additional"),
          type: "warning",
          icon: ClipboardCheckIcon
        };
      } else if (!isReviewedByUser)
        displayData = {
          label: t("approvals-page.access.review-required"),
          type: "warning",
          icon: ClipboardCheckIcon
        };

      return {
        displayData,
        isReviewedByUser,
        isRejectedByAnyone,
        isApprover,
        userReviewStatus,
        isAccepted,
        isSoftEnforcement,
        canBypass,
        isRequestedByCurrentUser,
        isSelfApproveAllowed
      };
    },
    [user, t]
  );

  const handleSelectRequest = useCallback(
    (request: TAccessApprovalRequest) => {
      const details = generateRequestDetails(request);
      const memberUser = membersGroupById?.[request.requestedByUserId]?.user;

      navigate({ search: (prev) => ({ ...prev, requestId: request.id }) });

      setSelectedRequest({
        ...request,
        user: details.isRequestedByCurrentUser
          ? user
          : memberUser || {
              firstName: request.requestedByUser?.firstName,
              lastName: request.requestedByUser?.lastName,
              email: request.requestedByUser?.email
            },
        isRequestedByCurrentUser: details.isRequestedByCurrentUser,
        isSelfApproveAllowed: details.isSelfApproveAllowed,
        isApprover: details.isApprover
      });

      handlePopUpOpen("reviewRequest");
    },
    [generateRequestDetails, membersGroupById, user, setSelectedRequest, handlePopUpOpen]
  );

  const isFiltered = Boolean(
    search ||
      validEnvFilter ||
      validRequestedByFilter ||
      (statusFilter === "close" && closedRequestFilters.length < closedRequestFiltersOptions.length)
  );

  useEffect(() => {
    if (requestId && !selectedRequest && requests?.length) {
      const foundRequest = requests.find((r) => r.id === requestId);
      if (foundRequest) {
        handleSelectRequest(foundRequest);
      }
    }
  }, [requestId, requests]);

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>
            {t("approvals-page.access.title")}
            <DocumentationLinkBadge href="https://infisical.com/docs/documentation/platform/access-controls/access-requests" />
          </CardTitle>
          <CardDescription>{t("approvals-page.access.description")}</CardDescription>
          <CardAction>
            {(() => {
              const requestAccessButton = (
                <Button
                  onClick={() => {
                    if (subscription && !subscription?.secretApproval) {
                      handlePopUpOpen("upgradePlan", {
                        text: t("approvals-page.access.upgrade")
                      });
                      return;
                    }
                    handlePopUpOpen("requestAccess");
                  }}
                  variant="project"
                  isDisabled={policiesLoading || !policies?.length}
                >
                  <PlusIcon />
                  {t("approvals-page.access.request-access")}
                </Button>
              );

              if (!policiesLoading && !policies?.length) {
                return (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- focusable wrapper required so the tooltip surfaces on keyboard focus despite the inner button being disabled */}
                      <span tabIndex={0}>{requestAccessButton}</span>
                    </TooltipTrigger>
                    <TooltipContent>{t("approvals-page.access.need-policy")}</TooltipContent>
                  </Tooltip>
                );
              }

              return requestAccessButton;
            })()}
          </CardAction>
        </CardHeader>
        <CardContent className="@container flex flex-col">
          <div className="mb-4 flex flex-wrap items-center gap-2 @4xl:flex-nowrap">
            <InputGroup className="min-w-48 flex-1">
              <InputGroupAddon>
                <SearchIcon />
              </InputGroupAddon>
              <InputGroupInput
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("approvals-page.access.search-placeholder")}
              />
            </InputGroup>
            <div className="flex shrink-0 items-center">
              {statusFilter === "close" && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <IconButton
                      aria-label={t("approvals-page.access.filter-status")}
                      className="mr-2"
                      variant={
                        closedRequestFilters.length < closedRequestFiltersOptions.length
                          ? "project"
                          : "outline"
                      }
                    >
                      <FilterIcon />
                    </IconButton>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuLabel>
                      {t("approvals-page.common.filter-by-status")}
                    </DropdownMenuLabel>
                    {closedRequestFiltersOptions.map((filter) => (
                      <DropdownMenuCheckboxItem
                        key={filter.value}
                        checked={closedRequestFilters.includes(filter.value)}
                        onClick={(event) => {
                          event.preventDefault();
                          setClosedRequestFilters((currentFilters) =>
                            currentFilters.includes(filter.value)
                              ? currentFilters.filter((value) => value !== filter.value)
                              : [...currentFilters, filter.value]
                          );
                        }}
                      >
                        {filter.label}
                      </DropdownMenuCheckboxItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
              <Tabs
                value={statusFilter}
                onValueChange={(value) => setStatusFilter(value as "open" | "close")}
              >
                <TabsList variant="filled">
                  <TabsTrigger value="open">
                    <HourglassIcon className="size-3.5" />
                    {t("approvals-page.access.pending-count", {
                      count: requestCount?.pendingCount ?? 0
                    })}
                  </TabsTrigger>
                  <TabsTrigger value="close">
                    <CheckIcon className="size-3.5" />
                    {t("approvals-page.access.closed-count", {
                      count: requestCount?.finalizedCount ?? 0
                    })}
                  </TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
            <div className="w-42 shrink-0">
              <Combobox
                aria-label={t("approvals-page.common.filter-environments")}
                className="w-full"
                options={environmentOptions}
                value={environmentOptions.find((option) => option.value === envFilter) ?? null}
                onValueChange={(option) => setEnvFilter(option.value)}
                onClear={() => setEnvFilter(undefined)}
                getOptionValue={(option) => option.value}
                getOptionLabel={(option) => option.label}
                clearAriaLabel={t("approvals-page.common.clear-environment-filter")}
                searchPlaceholder={t("approvals-page.common.filter-environments")}
                searchAriaLabel={t("approvals-page.common.filter-environments")}
                emptyMessage={t("approvals-page.common.no-results")}
                placeholder={t("approvals-page.common.all-environments")}
              />
            </div>
            {canReadMembers && (
              <div className="w-42 shrink-0">
                <Combobox
                  aria-label={t("approvals-page.access.filter-users")}
                  className="w-full"
                  options={requesterOptions}
                  value={
                    requesterOptions.find((option) => option.value === requestedByFilter) ?? null
                  }
                  onValueChange={(option) => setRequestedByFilter(option.value)}
                  onClear={() => setRequestedByFilter(undefined)}
                  getOptionValue={(option) => option.value}
                  getOptionLabel={(option) => option.label}
                  clearAriaLabel={t("approvals-page.access.clear-user-filter")}
                  searchPlaceholder={t("approvals-page.access.filter-users")}
                  searchAriaLabel={t("approvals-page.access.filter-users")}
                  emptyMessage={t("approvals-page.common.no-results")}
                  placeholder={t("approvals-page.access.all-users")}
                />
              </div>
            )}
          </div>
          {!areRequestsPending && filteredRequests?.length === 0 && !isFiltered && (
            <Empty className="border">
              <EmptyHeader>
                <EmptyTitle>
                  {statusFilter === "open"
                    ? t("approvals-page.access.empty-open-title")
                    : t("approvals-page.access.empty-closed-title")}
                </EmptyTitle>
                <EmptyDescription>
                  {statusFilter === "open"
                    ? t("approvals-page.access.empty-open-desc")
                    : t("approvals-page.access.empty-closed-desc")}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          )}
          {Boolean(!filteredRequests?.length && isFiltered && !areRequestsPending) && (
            <Empty className="border">
              <EmptyHeader>
                <EmptyTitle>{t("approvals-page.common.no-match-title")}</EmptyTitle>
                <EmptyDescription>{t("approvals-page.access.no-match-desc")}</EmptyDescription>
              </EmptyHeader>
            </Empty>
          )}
          {(areRequestsPending || !!filteredRequests?.length) && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead
                    sortDirection={getSortDirection(AccessRequestOrderBy.Duration)}
                    onSortChange={(direction) =>
                      handleSort(AccessRequestOrderBy.Duration, direction)
                    }
                  >
                    {t("approvals-page.access.col-duration")}
                    <ChevronDownIcon
                      className={getSortIconClassName(AccessRequestOrderBy.Duration)}
                    />
                  </TableHead>
                  <TableHead
                    sortDirection={getSortDirection(AccessRequestOrderBy.Environment)}
                    onSortChange={(direction) =>
                      handleSort(AccessRequestOrderBy.Environment, direction)
                    }
                  >
                    {t("approvals-page.common.environment")}
                    <ChevronDownIcon
                      className={getSortIconClassName(AccessRequestOrderBy.Environment)}
                    />
                  </TableHead>
                  <TableHead
                    sortDirection={getSortDirection(AccessRequestOrderBy.SecretPath)}
                    onSortChange={(direction) =>
                      handleSort(AccessRequestOrderBy.SecretPath, direction)
                    }
                  >
                    {t("approvals-page.common.secret-path")}
                    <ChevronDownIcon
                      className={getSortIconClassName(AccessRequestOrderBy.SecretPath)}
                    />
                  </TableHead>
                  <TableHead
                    sortDirection={getSortDirection(AccessRequestOrderBy.RequestedBy)}
                    onSortChange={(direction) =>
                      handleSort(AccessRequestOrderBy.RequestedBy, direction)
                    }
                  >
                    {t("approvals-page.access.col-requested-by")}
                    <ChevronDownIcon
                      className={getSortIconClassName(AccessRequestOrderBy.RequestedBy)}
                    />
                  </TableHead>
                  <TableHead
                    sortDirection={getSortDirection(AccessRequestOrderBy.RequestedAt)}
                    onSortChange={(direction) =>
                      handleSort(AccessRequestOrderBy.RequestedAt, direction)
                    }
                  >
                    {t("approvals-page.access.col-requested")}
                    <ChevronDownIcon
                      className={getSortIconClassName(AccessRequestOrderBy.RequestedAt)}
                    />
                  </TableHead>
                  <TableHead>{t("approvals-page.common.status")}</TableHead>
                  <TableHead variant="action" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {areRequestsPending &&
                  Array.from({ length: 3 }).map((_, idx) => (
                    // eslint-disable-next-line react/no-array-index-key
                    <TableRow key={`access-request-skeleton-${idx}`}>
                      <TableCell>
                        <Skeleton className="h-5 w-full" />
                      </TableCell>
                      <TableCell>
                        <Skeleton className="h-5 w-full" />
                      </TableCell>
                      <TableCell>
                        <Skeleton className="h-5 w-full" />
                      </TableCell>
                      <TableCell>
                        <Skeleton className="h-5 w-full" />
                      </TableCell>
                      <TableCell>
                        <Skeleton className="h-5 w-full" />
                      </TableCell>
                      <TableCell>
                        <Skeleton className="h-5 w-full" />
                      </TableCell>
                      <TableCell variant="action">
                        <Skeleton className="h-5 w-full" />
                      </TableCell>
                    </TableRow>
                  ))}
                {sortedRequests.slice(offset, perPage * page).map((request) => {
                  const details = generateRequestDetails(request);
                  const StatusIcon = details.displayData.icon;
                  const memberUser = membersGroupById?.[request.requestedByUserId]?.user;
                  const requester = memberUser || request.requestedByUser;
                  const requesterName =
                    [requester?.firstName, requester?.lastName].filter(Boolean).join(" ") ||
                    requester?.email;
                  const isExpiringSoon =
                    request.expiresAt &&
                    request.status === ApprovalStatus.PENDING &&
                    !isRequestExpired(request);
                  const environmentDisplayName =
                    environmentNamesBySlug[request.environmentName] ?? request.environmentName;

                  return (
                    <TableRow
                      key={request.id}
                      tabIndex={0}
                      onClick={() => handleSelectRequest(request)}
                      onKeyDown={(evt) => {
                        if (evt.key === "Enter") handleSelectRequest(request);
                      }}
                    >
                      <TableCell>
                        {request.isTemporary ? (
                          <Badge variant="info">
                            <TimerIcon />
                            <span className="whitespace-nowrap">
                              {(() => {
                                const rangeMs = parseAccessDurationMs(request.temporaryRange);
                                return rangeMs
                                  ? formatAccessDuration(rangeMs, t)
                                  : t("approvals-page.common.temporary");
                              })()}
                            </span>
                          </Badge>
                        ) : (
                          <Badge variant="neutral">{t("approvals-page.common.permanent")}</Badge>
                        )}
                      </TableCell>
                      <TableCell title={environmentDisplayName}>{environmentDisplayName}</TableCell>
                      <TableCell title={request.policy.secretPath ?? undefined}>
                        {request.policy.secretPath}
                      </TableCell>
                      <TableCell>
                        {requester ? (
                          <div className="flex items-center gap-2">
                            <span className="text-foreground">{requesterName}</span>
                            {request.requestedByUserId === user.id && (
                              <Badge variant="neutral">{t("approvals-page.common.you")}</Badge>
                            )}
                          </div>
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span>
                              {t("approvals-page.common.ago", {
                                distance: formatDistance(new Date(request.createdAt), new Date())
                              })}
                            </span>
                          </TooltipTrigger>
                          <TooltipContent>
                            {format(new Date(request.createdAt), "M/d/yyyy h:mm aa")}
                          </TooltipContent>
                        </Tooltip>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          {details.displayData.tooltipContent ? (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Badge variant={details.displayData.type}>
                                  {StatusIcon && <StatusIcon />}
                                  <span className="whitespace-nowrap">
                                    {details.displayData.label}
                                  </span>
                                </Badge>
                              </TooltipTrigger>
                              <TooltipContent>{details.displayData.tooltipContent}</TooltipContent>
                            </Tooltip>
                          ) : (
                            <Badge variant={details.displayData.type}>
                              {StatusIcon && <StatusIcon />}
                              <span className="whitespace-nowrap">{details.displayData.label}</span>
                            </Badge>
                          )}
                          {isExpiringSoon && (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Badge
                                  variant={
                                    new Date(request.expiresAt!).getTime() - Date.now() <
                                    24 * 60 * 60 * 1000
                                      ? "danger"
                                      : "warning"
                                  }
                                >
                                  <TimerIcon />
                                  {formatDistance(new Date(request.expiresAt!), new Date())}
                                </Badge>
                              </TooltipTrigger>
                              <TooltipContent>
                                {t("approvals-page.access.expires-at", {
                                  time: format(request.expiresAt!, "M/d/yyyy h:mm aa")
                                })}
                              </TooltipContent>
                            </Tooltip>
                          )}
                        </div>
                      </TableCell>
                      <TableCell
                        variant="action"
                        onClick={(e) => e.stopPropagation()}
                        onKeyDown={(e) => e.stopPropagation()}
                      >
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <IconButton
                              variant="ghost"
                              size="xs"
                              aria-label={t("approvals-page.common.request-actions")}
                            >
                              <EllipsisIcon />
                            </IconButton>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => handleSelectRequest(request)}>
                              <EyeIcon />
                              {t("approvals-page.common.view-request")}
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
          {Boolean(filteredRequests.length) && (
            <Pagination
              count={filteredRequests.length}
              page={page}
              perPage={perPage}
              onChangePage={setPage}
              onChangePerPage={handlePerPageChange}
            />
          )}
        </CardContent>
      </Card>
      {!!policies && (
        <RequestAccessModal
          policies={policies}
          isOpen={popUp.requestAccess.isOpen}
          onOpenChange={() => {
            queryClient.invalidateQueries({
              queryKey: accessApprovalKeys.getAccessApprovalRequests(
                projectSlug,
                validEnvFilter,
                validRequestedByFilter
              )
            });
            handlePopUpClose("requestAccess");
          }}
        />
      )}

      {!!selectedRequest && (
        <ReviewAccessRequestModal
          policies={policies || []}
          projectSlug={projectSlug}
          request={selectedRequest}
          members={members || []}
          isOpen={popUp.reviewRequest.isOpen}
          onOpenChange={(open) => {
            if (!open) {
              navigate({ search: (prev) => ({ ...prev, requestId: "" }) });
            }

            handlePopUpClose("reviewRequest");
            setSelectedRequest(null);
            refetchRequests();
          }}
          onUpdate={(request) => {
            // scott: this isn't ideal but our current use of state makes this complicated...
            // we shouldn't be using state like this...
            handleSelectRequest({
              ...selectedRequest,
              isTemporary: request.isTemporary,
              temporaryRange: request.temporaryRange,
              reviewers: []
            });
          }}
          canBypass={generateRequestDetails(selectedRequest).canBypass}
        />
      )}

      <UpgradePlanModal
        paywallKey="secret-manager.access-approval-request"
        text={popUp.upgradePlan.data?.text}
        isOpen={popUp.upgradePlan.isOpen}
        onOpenChange={() => handlePopUpClose("upgradePlan")}
      />
    </>
  );
};
