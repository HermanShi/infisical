import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { format, formatDistance } from "date-fns";
import {
  BanIcon,
  CheckIcon,
  ChevronDownIcon,
  ClipboardCheckIcon,
  EllipsisIcon,
  EyeIcon,
  GitMergeIcon,
  GitPullRequestIcon,
  HourglassIcon,
  LucideIcon,
  PlusIcon,
  SearchIcon
} from "lucide-react";

import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Combobox,
  DocumentationLinkBadge,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Empty,
  EmptyContent,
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
  ProjectPermissionActions,
  ProjectPermissionMemberActions,
  ProjectPermissionSub,
  useProject,
  useProjectPermission,
  useUser
} from "@app/context";
import {
  getUserTablePreference,
  PreferenceKey,
  setUserTablePreference
} from "@app/helpers/userTablePreferences";
import { usePagination, useResetPageHelper } from "@app/hooks";
import {
  useGetSecretApprovalPolicies,
  useGetSecretApprovalRequestCount,
  useGetSecretApprovalRequests,
  useGetWorkspaceUsers
} from "@app/hooks/api";
import { OrderByDirection } from "@app/hooks/api/generic/types";
import { secretApprovalRequestKeys } from "@app/hooks/api/secretApprovalRequest/queries";
import { SecretApprovalRequestOrderBy } from "@app/hooks/api/secretApprovalRequest/types";
import { ApprovalStatus } from "@app/hooks/api/types";

import {
  generateCommitText,
  SecretApprovalRequestChanges
} from "./components/SecretApprovalRequestChanges";

enum ChangeRequestOrderBy {
  Environment = SecretApprovalRequestOrderBy.Environment,
  SecretPath = SecretApprovalRequestOrderBy.SecretPath,
  Author = SecretApprovalRequestOrderBy.Author,
  OpenedAt = SecretApprovalRequestOrderBy.CreatedAt
}

type Props = {
  onConfigurePolicies: () => void;
};

export const SecretApprovalRequest = ({ onConfigurePolicies }: Props) => {
  const { t } = useTranslation();
  const { currentProject, projectId } = useProject();
  const queryClient = useQueryClient();

  const navigate = useNavigate({
    from: ROUTE_PATHS.SecretManager.ApprovalPage.path
  });

  // filters
  const [statusFilter, setStatusFilter] = useState<"open" | "close">("open");
  const [envFilter, setEnvFilter] = useState<string>();
  const [committerFilter, setCommitterFilter] = useState<string>();
  const [sort, setSort] = useState<{
    column: ChangeRequestOrderBy;
    direction: Exclude<TableSortDirection, "none">;
  } | null>(null);

  const {
    debouncedSearch: debouncedSearchFilter,
    search: searchFilter,
    setSearch: setSearchFilter,
    setPage,
    page,
    perPage,
    setPerPage,
    offset,
    limit
  } = usePagination("", {
    initPerPage: getUserTablePreference("changeRequestsTable", PreferenceKey.PerPage, 20)
  });

  const handlePerPageChange = (newPerPage: number) => {
    setPerPage(newPerPage);
    setUserTablePreference("changeRequestsTable", PreferenceKey.PerPage, newPerPage);
  };

  const {
    data,
    isPending: isApprovalRequestLoading,
    refetch
  } = useGetSecretApprovalRequests({
    projectId,
    status: statusFilter,
    environment: envFilter,
    committer: committerFilter,
    search: debouncedSearchFilter,
    limit,
    offset,
    orderBy: sort?.column as SecretApprovalRequestOrderBy | undefined,
    orderDirection: sort?.direction === "ascending" ? OrderByDirection.ASC : OrderByDirection.DESC
  });

  const totalApprovalCount = data?.totalCount ?? 0;
  const secretApprovalRequests = data?.approvals ?? [];

  useResetPageHelper({
    totalCount: totalApprovalCount,
    offset,
    setPage
  });

  const { data: secretApprovalRequestCount } = useGetSecretApprovalRequestCount({ projectId });
  const { user: userSession } = useUser();
  const search = useSearch({
    from: ROUTE_PATHS.SecretManager.ApprovalPage.id
  });

  const { permission } = useProjectPermission();
  const { data: members, isPending: areMembersPending } = useGetWorkspaceUsers(projectId, true);

  // Change requests are only ever created by change policies. When the project
  // has none, point users at the Policies tab so the empty state is actionable.
  // Listing policies requires Read, so a role with Create but not Read cannot
  // check whether any exist; it can still create one, so always show the CTA.
  const canReadPolicies = permission.can(
    ProjectPermissionActions.Read,
    ProjectPermissionSub.SecretApproval
  );
  const canCreatePolicies = permission.can(
    ProjectPermissionActions.Create,
    ProjectPermissionSub.SecretApproval
  );
  const { data: secretPolicies, isSuccess: arePoliciesLoaded } = useGetSecretApprovalPolicies({
    projectId,
    options: { enabled: canCreatePolicies && canReadPolicies }
  });
  const showConfigurePoliciesCta =
    canCreatePolicies && (!canReadPolicies || (arePoliciesLoaded && secretPolicies?.length === 0));

  const { requestId } = search;
  const handleCloseRequestDetail = () => {
    navigate({ search: (prev) => ({ ...prev, requestId: "" }) });
    refetch();
  };

  const isRequestListEmpty = !isApprovalRequestLoading && secretApprovalRequests?.length === 0;
  const isFiltered = Boolean(searchFilter || envFilter || committerFilter);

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
  const authorOptions = (members ?? []).map(({ user }) => ({
    value: user.id,
    label: user.username
  }));

  const getSortDirection = (column: ChangeRequestOrderBy): TableSortDirection =>
    sort?.column === column ? sort.direction : "none";

  const handleSort = (column: ChangeRequestOrderBy, direction: TableSortDirection) => {
    setSort(direction === "none" ? null : { column, direction });
    setPage(1);
  };

  const getSortIconClassName = (column: ChangeRequestOrderBy) => {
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
      committerFilter &&
      !areMembersPending &&
      members &&
      !members.some(({ user }) => user.id === committerFilter)
    ) {
      setCommitterFilter(undefined);
    }
  }, [areMembersPending, committerFilter, members]);

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>
            {t("approvals-page.changes.title")}
            <DocumentationLinkBadge href="https://infisical.com/docs/documentation/platform/pr-workflows" />
          </CardTitle>
          <CardDescription>{t("approvals-page.changes.description")}</CardDescription>
        </CardHeader>
        <CardContent className="@container flex flex-col">
          <div className="mb-4 flex flex-wrap items-center gap-2 @4xl:flex-nowrap">
            <InputGroup className="min-w-48 flex-1">
              <InputGroupAddon>
                <SearchIcon />
              </InputGroupAddon>
              <InputGroupInput
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder={t("approvals-page.changes.search-placeholder")}
              />
            </InputGroup>
            <Tabs
              value={statusFilter}
              onValueChange={(value) => {
                setStatusFilter(value as "open" | "close");
                // Refetch both the lists and the open/closed counts on toggle so
                // the table rows and the tab-label counts reflect changes made
                // elsewhere. The target list is inactive here and the count query
                // only polls every 30s, so type: "all" forces both immediately.
                queryClient.refetchQueries({
                  queryKey: secretApprovalRequestKeys.listAllForProject({ projectId }),
                  type: "all"
                });
                queryClient.refetchQueries({
                  queryKey: secretApprovalRequestKeys.count({ projectId }),
                  type: "all"
                });
              }}
            >
              <TabsList variant="filled">
                <TabsTrigger value="open">
                  <GitPullRequestIcon className="size-3.5" />
                  {t("approvals-page.changes.open-count", {
                    count: secretApprovalRequestCount?.open ?? 0
                  })}
                </TabsTrigger>
                <TabsTrigger value="close">
                  <CheckIcon className="size-3.5" />
                  {t("approvals-page.changes.closed-count", {
                    count: secretApprovalRequestCount?.closed ?? 0
                  })}
                </TabsTrigger>
              </TabsList>
            </Tabs>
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
                placeholder={t("approvals-page.common.all-environments")}
              />
            </div>
            {permission.can(ProjectPermissionMemberActions.Read, ProjectPermissionSub.Member) && (
              <div className="w-42 shrink-0">
                <Combobox
                  aria-label={t("approvals-page.changes.filter-authors")}
                  className="w-full"
                  options={authorOptions}
                  value={authorOptions.find((option) => option.value === committerFilter) ?? null}
                  onValueChange={(option) => setCommitterFilter(option.value)}
                  onClear={() => setCommitterFilter(undefined)}
                  getOptionValue={(option) => option.value}
                  getOptionLabel={(option) => option.label}
                  clearAriaLabel={t("approvals-page.changes.clear-author-filter")}
                  searchPlaceholder={t("approvals-page.changes.filter-authors")}
                  searchAriaLabel={t("approvals-page.changes.filter-authors")}
                  placeholder={t("approvals-page.changes.all-authors")}
                />
              </div>
            )}
          </div>
          {isRequestListEmpty && !isFiltered && (
            <Empty className="border">
              <EmptyHeader>
                <EmptyTitle>
                  {statusFilter === "open"
                    ? t("approvals-page.changes.empty-open-title")
                    : t("approvals-page.changes.empty-closed-title")}
                </EmptyTitle>
                <EmptyDescription>
                  {statusFilter === "open"
                    ? t("approvals-page.changes.empty-open-desc")
                    : t("approvals-page.changes.empty-closed-desc")}
                </EmptyDescription>
              </EmptyHeader>
              {showConfigurePoliciesCta && (
                <EmptyContent>
                  <Button variant="project" size="sm" onClick={onConfigurePolicies}>
                    <PlusIcon />
                    {t("approvals-page.changes.configure-policy")}
                  </Button>
                </EmptyContent>
              )}
            </Empty>
          )}
          {Boolean(!secretApprovalRequests.length && isFiltered && !isApprovalRequestLoading) && (
            <Empty className="border">
              <EmptyHeader>
                <EmptyTitle>{t("approvals-page.common.no-match-title")}</EmptyTitle>
                <EmptyDescription>{t("approvals-page.changes.no-match-desc")}</EmptyDescription>
              </EmptyHeader>
            </Empty>
          )}
          {(isApprovalRequestLoading || !!secretApprovalRequests.length) && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("approvals-page.changes.col-change")}</TableHead>
                  <TableHead
                    sortDirection={getSortDirection(ChangeRequestOrderBy.Environment)}
                    onSortChange={(direction) =>
                      handleSort(ChangeRequestOrderBy.Environment, direction)
                    }
                  >
                    {t("approvals-page.common.environment")}
                    <ChevronDownIcon
                      className={getSortIconClassName(ChangeRequestOrderBy.Environment)}
                    />
                  </TableHead>
                  <TableHead
                    sortDirection={getSortDirection(ChangeRequestOrderBy.SecretPath)}
                    onSortChange={(direction) =>
                      handleSort(ChangeRequestOrderBy.SecretPath, direction)
                    }
                  >
                    {t("approvals-page.common.secret-path")}
                    <ChevronDownIcon
                      className={getSortIconClassName(ChangeRequestOrderBy.SecretPath)}
                    />
                  </TableHead>
                  <TableHead
                    sortDirection={getSortDirection(ChangeRequestOrderBy.Author)}
                    onSortChange={(direction) => handleSort(ChangeRequestOrderBy.Author, direction)}
                  >
                    {t("approvals-page.changes.col-author")}
                    <ChevronDownIcon
                      className={getSortIconClassName(ChangeRequestOrderBy.Author)}
                    />
                  </TableHead>
                  <TableHead
                    sortDirection={getSortDirection(ChangeRequestOrderBy.OpenedAt)}
                    onSortChange={(direction) =>
                      handleSort(ChangeRequestOrderBy.OpenedAt, direction)
                    }
                  >
                    {t("approvals-page.changes.col-opened")}
                    <ChevronDownIcon
                      className={getSortIconClassName(ChangeRequestOrderBy.OpenedAt)}
                    />
                  </TableHead>
                  <TableHead>{t("approvals-page.common.status")}</TableHead>
                  <TableHead variant="action" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {isApprovalRequestLoading &&
                  Array.from({ length: 3 }).map((_, idx) => (
                    // eslint-disable-next-line react/no-array-index-key
                    <TableRow key={`change-request-skeleton-${idx}`}>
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
                {secretApprovalRequests.map((secretApproval) => {
                  const {
                    id: reqId,
                    commits,
                    createdAt,
                    reviewers,
                    status,
                    committerUser,
                    committerUserId,
                    committerIdentity,
                    hasMerged,
                    updatedAt,
                    policy,
                    environment,
                    isReplicated
                  } = secretApproval;

                  const isMergable =
                    reviewers.filter(
                      ({ status: reviewStatus }) => reviewStatus === ApprovalStatus.APPROVED
                    ).length >= policy.approvals;

                  const requiresUserReview =
                    policy.approvers.find((approver) => approver.userId === userSession.id) &&
                    !reviewers.find(({ userId }) => userId === userSession.id);

                  const environmentDisplayName = environmentNamesBySlug[environment] ?? environment;
                  const committerName = committerUser
                    ? [committerUser.firstName, committerUser.lastName].filter(Boolean).join(" ") ||
                      committerUser.email
                    : (committerIdentity?.name ?? null);

                  let statusDisplay: {
                    label: string;
                    type: "success" | "danger" | "warning" | "info";
                    icon: LucideIcon;
                    tooltipContent?: string;
                  };

                  if (status === "close") {
                    const closedAt = updatedAt
                      ? format(new Date(updatedAt), "M/d/yyyy h:mm aa")
                      : undefined;
                    statusDisplay = hasMerged
                      ? {
                          label: t("approvals-page.common.merged"),
                          type: "success",
                          icon: GitMergeIcon,
                          tooltipContent: closedAt
                        }
                      : {
                          label: t("approvals-page.common.rejected"),
                          type: "danger",
                          icon: BanIcon,
                          tooltipContent: closedAt
                        };
                  } else if (requiresUserReview) {
                    statusDisplay = {
                      label: t("approvals-page.access.review-required"),
                      type: "warning",
                      icon: ClipboardCheckIcon
                    };
                  } else if (isMergable) {
                    statusDisplay = {
                      label: t("approvals-page.changes.pending-merge"),
                      type: "info",
                      icon: GitMergeIcon
                    };
                  } else {
                    statusDisplay = {
                      label: t("approvals-page.changes.review-in-progress"),
                      type: "warning",
                      icon: HourglassIcon
                    };
                  }

                  const StatusIcon = statusDisplay.icon;

                  return (
                    <TableRow
                      key={reqId}
                      tabIndex={0}
                      onClick={() =>
                        navigate({ search: (prev) => ({ ...prev, requestId: reqId }) })
                      }
                      onKeyDown={(evt) => {
                        if (evt.key === "Enter")
                          navigate({ search: (prev) => ({ ...prev, requestId: reqId }) });
                      }}
                    >
                      <TableCell>{generateCommitText(t, commits, isReplicated, true)}</TableCell>
                      <TableCell title={environmentDisplayName}>{environmentDisplayName}</TableCell>
                      <TableCell title={policy.secretPath}>{policy.secretPath}</TableCell>
                      <TableCell>
                        {committerUser || committerIdentity ? (
                          <div className="flex items-center gap-2">
                            <span className="text-foreground">{committerName}</span>
                            {committerUser && committerUserId === userSession.id && (
                              <Badge variant="neutral">{t("approvals-page.common.you")}</Badge>
                            )}
                            {committerIdentity && (
                              <Badge variant="neutral">{t("approvals-page.common.machine")}</Badge>
                            )}
                          </div>
                        ) : (
                          <span className="text-muted">
                            {t("approvals-page.common.deleted-user")}
                          </span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span>
                              {t("approvals-page.common.ago", {
                                distance: formatDistance(new Date(createdAt), new Date())
                              })}
                            </span>
                          </TooltipTrigger>
                          <TooltipContent>
                            {format(new Date(createdAt), "M/d/yyyy h:mm aa")}
                          </TooltipContent>
                        </Tooltip>
                      </TableCell>
                      <TableCell>
                        {statusDisplay.tooltipContent ? (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Badge variant={statusDisplay.type}>
                                <StatusIcon />
                                <span className="whitespace-nowrap">{statusDisplay.label}</span>
                              </Badge>
                            </TooltipTrigger>
                            <TooltipContent>{statusDisplay.tooltipContent}</TooltipContent>
                          </Tooltip>
                        ) : (
                          <Badge variant={statusDisplay.type}>
                            <StatusIcon />
                            <span className="whitespace-nowrap">{statusDisplay.label}</span>
                          </Badge>
                        )}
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
                            <DropdownMenuItem
                              onClick={() =>
                                navigate({ search: (prev) => ({ ...prev, requestId: reqId }) })
                              }
                            >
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
          {Boolean(totalApprovalCount) && (
            <Pagination
              count={totalApprovalCount}
              page={page}
              perPage={perPage}
              onChangePage={setPage}
              onChangePerPage={handlePerPageChange}
            />
          )}
        </CardContent>
      </Card>
      <SecretApprovalRequestChanges
        approvalRequestId={requestId || ""}
        isOpen={Boolean(requestId)}
        onOpenChange={(open) => {
          if (!open) handleCloseRequestDetail();
        }}
      />
    </>
  );
};
