import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ChevronDownIcon,
  CircleAlertIcon,
  FilterIcon,
  PlusIcon,
  RefreshCwIcon,
  SearchIcon
} from "lucide-react";

import { UpgradePlanModal } from "@app/components/license/UpgradePlanModal";
import {
  AccessRestrictedNotice,
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DocumentationLinkBadge,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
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
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from "@app/components/v3";
import { cn } from "@app/components/v3/utils";
import {
  ProjectPermissionMemberActions,
  ProjectPermissionSub,
  TProjectPermission,
  useProject,
  useProjectPermission,
  useSubscription
} from "@app/context";
import { ProjectPermissionActions } from "@app/context/ProjectPermissionContext/types";
import {
  getUserTablePreference,
  PreferenceKey,
  setUserTablePreference
} from "@app/helpers/userTablePreferences";
import { usePagination, usePopUp, useResetPageHelper } from "@app/hooks";
import {
  useGetSecretApprovalPolicies,
  useGetWorkspaceUsers,
  useListWorkspaceGroups
} from "@app/hooks/api";
import { useGetAccessApprovalPolicies } from "@app/hooks/api/accessApproval/queries";
import { OrderByDirection } from "@app/hooks/api/generic/types";
import { PolicyType } from "@app/hooks/api/policies/enums";
import { Project, TAccessApprovalPolicy } from "@app/hooks/api/types";

import { AccessPolicyForm } from "./components/AccessPolicyModal";
import { ApprovalPolicyRow } from "./components/ApprovalPolicyRow";
import { EnvironmentFilterSelect } from "./components/EnvironmentFilterSelect";
import { RemoveApprovalPolicyModal } from "./components/RemoveApprovalPolicyModal";

interface IProps {
  projectId: string;
}

enum PolicyOrderBy {
  Name = "name",
  Environment = "environment",
  SecretPath = "secret-path",
  Type = "type"
}

type PolicyFilters = {
  type: null | PolicyType;
  environmentIds: string[];
};

const useApprovalPolicies = (permission: TProjectPermission, currentProject?: Project) => {
  const canReadPolicies = permission.can(
    ProjectPermissionActions.Read,
    ProjectPermissionSub.SecretApproval
  );
  const {
    data: accessPolicies,
    isPending: isAccessPoliciesLoading,
    isError: isAccessPoliciesError,
    isFetching: isAccessPoliciesFetching,
    refetch: refetchAccessPolicies
  } = useGetAccessApprovalPolicies({
    projectSlug: currentProject?.slug as string,
    options: {
      enabled: canReadPolicies && !!currentProject?.slug
    }
  });
  const {
    data: secretPolicies,
    isPending: isSecretPoliciesLoading,
    isError: isSecretPoliciesError,
    isFetching: isSecretPoliciesFetching,
    refetch: refetchSecretPolicies
  } = useGetSecretApprovalPolicies({
    projectId: currentProject?.id as string,
    options: {
      enabled: canReadPolicies && !!currentProject?.id
    }
  });

  // merge data sorted by updatedAt
  const policies = [
    ...(accessPolicies?.map((policy) => ({ ...policy, policyType: PolicyType.AccessPolicy })) ||
      []),
    ...(secretPolicies?.map((policy) => ({ ...policy, policyType: PolicyType.ChangePolicy })) || [])
  ].sort((a, b) => {
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });

  return {
    policies,
    isLoading: canReadPolicies && (isAccessPoliciesLoading || isSecretPoliciesLoading),
    isError: isAccessPoliciesError || isSecretPoliciesError,
    isRetrying: isAccessPoliciesFetching || isSecretPoliciesFetching,
    refetchAccessPolicies,
    refetchSecretPolicies
  };
};

export const ApprovalPolicyList = ({ projectId }: IProps) => {
  const { t } = useTranslation();
  const { handlePopUpToggle, handlePopUpOpen, popUp } = usePopUp([
    "policyForm",
    "deletePolicy",
    "upgradePlan"
  ] as const);
  const { permission } = useProjectPermission();
  const { subscription } = useSubscription();
  const { currentProject } = useProject();

  const canReadPolicies = permission.can(
    ProjectPermissionActions.Read,
    ProjectPermissionSub.SecretApproval
  );
  const canCreatePolicies = permission.can(
    ProjectPermissionActions.Create,
    ProjectPermissionSub.SecretApproval
  );
  const canEditPolicies = permission.can(
    ProjectPermissionActions.Edit,
    ProjectPermissionSub.SecretApproval
  );
  const canDeletePolicies = permission.can(
    ProjectPermissionActions.Delete,
    ProjectPermissionSub.SecretApproval
  );

  const canReadMembers = permission.can(
    ProjectPermissionMemberActions.Read,
    ProjectPermissionSub.Member
  );
  const canReadGroups = permission.can(ProjectPermissionActions.Read, ProjectPermissionSub.Groups);

  const {
    data: members,
    isError: isMembersError,
    isFetching: isMembersFetching,
    refetch: refetchMembers
  } = useGetWorkspaceUsers(projectId, true, undefined, {
    enabled: canReadMembers && Boolean(projectId)
  });
  const {
    data: groups,
    isError: isGroupsError,
    isFetching: isGroupsFetching,
    refetch: refetchGroups
  } = useListWorkspaceGroups(currentProject?.id || "", undefined, {
    enabled: canReadGroups && Boolean(currentProject?.id)
  });

  const {
    policies,
    isLoading: isPoliciesLoading,
    isError: isPoliciesError,
    isRetrying: isPoliciesRetrying,
    refetchAccessPolicies,
    refetchSecretPolicies
  } = useApprovalPolicies(permission, currentProject);

  const isApproverOptionsError =
    (canReadMembers && isMembersError) || (canReadGroups && isGroupsError);
  const isApproverOptionsRetrying =
    (canReadMembers && isMembersFetching) || (canReadGroups && isGroupsFetching);
  const addPolicyDisabledReason = canCreatePolicies
    ? undefined
    : t("approvals-page.common.access-restricted");

  const [filters, setFilters] = useState<PolicyFilters>({
    type: null,
    environmentIds: []
  });

  const {
    search,
    setSearch,
    setPage,
    page,
    perPage,
    setPerPage,
    offset,
    orderDirection,
    orderBy,
    setOrderBy,
    setOrderDirection
  } = usePagination<PolicyOrderBy>(PolicyOrderBy.Name, {
    initPerPage: getUserTablePreference("approvalPoliciesTable", PreferenceKey.PerPage, 20)
  });

  const handlePerPageChange = (newPerPage: number) => {
    setPerPage(newPerPage);
    setUserTablePreference("approvalPoliciesTable", PreferenceKey.PerPage, newPerPage);
  };

  const filteredPolicies = useMemo(
    () =>
      policies
        .filter(({ policyType, environments, name, secretPath }) => {
          if (filters.type && policyType !== filters.type) return false;

          if (
            filters.environmentIds.length &&
            !environments.some((env) => filters.environmentIds.includes(env.id))
          )
            return false;

          const searchValue = search.trim().toLowerCase();

          return (
            name.toLowerCase().includes(searchValue) ||
            environments.some((env) => env.name.toLowerCase().includes(searchValue)) ||
            (secretPath ?? "*").toLowerCase().includes(searchValue)
          );
        })
        .sort((a, b) => {
          const [policyOne, policyTwo] = orderDirection === OrderByDirection.ASC ? [a, b] : [b, a];

          switch (orderBy) {
            case PolicyOrderBy.Type:
              return policyOne.policyType
                .toLowerCase()
                .localeCompare(policyTwo.policyType.toLowerCase());
            case PolicyOrderBy.Environment:
              // eslint-disable-next-line no-case-declarations
              const getFirstEnvName = (policy: { environments: { name: string }[] }) => {
                if (!policy.environments?.length) return "";
                return (
                  policy.environments
                    .map((env) => env.name?.toLowerCase() || "")
                    .filter((name) => name)
                    .sort()[0] || ""
                );
              };

              return getFirstEnvName(policyOne).localeCompare(getFirstEnvName(policyTwo));
            case PolicyOrderBy.SecretPath:
              return (policyOne.secretPath ?? "*")
                .toLowerCase()
                .localeCompare((policyTwo.secretPath ?? "*").toLowerCase());
            case PolicyOrderBy.Name:
            default:
              return policyOne.name.toLowerCase().localeCompare(policyTwo.name.toLowerCase());
          }
        }),
    [policies, filters, search, orderBy, orderDirection]
  );

  useResetPageHelper({
    totalCount: filteredPolicies.length,
    offset,
    setPage
  });

  const handleSort = (column: PolicyOrderBy, direction: TableSortDirection) => {
    setOrderBy(column);
    setOrderDirection(direction === "descending" ? OrderByDirection.DESC : OrderByDirection.ASC);
  };

  const getSortDirection = (column: PolicyOrderBy): TableSortDirection => {
    if (orderBy !== column) return "none";

    return orderDirection === OrderByDirection.DESC ? "descending" : "ascending";
  };

  const getSortIconClassName = (column: PolicyOrderBy) => {
    const direction = getSortDirection(column);

    return cn(
      "transition-transform",
      direction === "descending" && "rotate-180",
      direction === "none" && "opacity-30"
    );
  };

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>
            {t("approvals-page.policies.title")}
            <DocumentationLinkBadge href="https://infisical.com/docs/documentation/platform/pr-workflows" />
          </CardTitle>
          <CardDescription>{t("approvals-page.policies.description")}</CardDescription>
          <CardAction>
            <Tooltip open={addPolicyDisabledReason ? undefined : false}>
              <TooltipTrigger asChild>
                <span className="inline-flex">
                  <Button
                    onClick={() => {
                      if (subscription && !subscription?.secretApproval) {
                        handlePopUpOpen("upgradePlan");
                        return;
                      }
                      handlePopUpOpen("policyForm");
                    }}
                    variant="project"
                    isDisabled={Boolean(addPolicyDisabledReason)}
                  >
                    <PlusIcon />
                    {t("approvals-page.policies.add")}
                  </Button>
                </span>
              </TooltipTrigger>
              <TooltipContent>{addPolicyDisabledReason}</TooltipContent>
            </Tooltip>
          </CardAction>
        </CardHeader>
        <CardContent className="@container flex flex-col gap-4">
          {!canReadPolicies ? (
            <AccessRestrictedNotice title={t("approvals-page.common.access-restricted-title")} />
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2 @4xl:flex-nowrap">
                <InputGroup className="min-w-48 flex-[3]">
                  <InputGroupAddon>
                    <SearchIcon />
                  </InputGroupAddon>
                  <InputGroupInput
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={t("approvals-page.policies.search-placeholder")}
                    aria-label={t("approvals-page.policies.search-aria")}
                  />
                </InputGroup>
                <EnvironmentFilterSelect
                  environments={currentProject.environments}
                  selectedEnvironmentIds={filters.environmentIds}
                  onChange={(environmentIds) => setFilters((prev) => ({ ...prev, environmentIds }))}
                />
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <IconButton
                      aria-label={t("approvals-page.policies.filter")}
                      variant={filters.type !== null ? "project" : "outline"}
                    >
                      <FilterIcon />
                    </IconButton>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    className="max-h-[70vh] thin-scrollbar overflow-y-auto"
                    align="end"
                  >
                    <DropdownMenuLabel>
                      {t("approvals-page.policies.policy-type")}
                    </DropdownMenuLabel>
                    <DropdownMenuRadioGroup
                      value={filters.type ?? "all"}
                      onValueChange={(value) =>
                        setFilters((prev) => ({
                          ...prev,
                          type: value === "all" ? null : (value as PolicyType)
                        }))
                      }
                    >
                      <DropdownMenuRadioItem value="all">
                        {t("approvals-page.policies.all")}
                      </DropdownMenuRadioItem>
                      <DropdownMenuRadioItem value={PolicyType.AccessPolicy}>
                        {t("approvals-page.policies.access-policy")}
                      </DropdownMenuRadioItem>
                      <DropdownMenuRadioItem value={PolicyType.ChangePolicy}>
                        {t("approvals-page.policies.change-policy")}
                      </DropdownMenuRadioItem>
                    </DropdownMenuRadioGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
              {isPoliciesError && (
                <Alert variant="danger">
                  <CircleAlertIcon />
                  <AlertTitle>{t("approvals-page.policies.load-error-title")}</AlertTitle>
                  <AlertDescription>
                    <span>{t("approvals-page.policies.load-error-desc")}</span>
                    <Button
                      size="xs"
                      variant="danger"
                      isPending={isPoliciesRetrying}
                      isDisabled={isPoliciesRetrying}
                      onClick={() => {
                        refetchAccessPolicies().catch(() => undefined);
                        refetchSecretPolicies().catch(() => undefined);
                      }}
                    >
                      <RefreshCwIcon />
                      {t("approvals-page.common.retry")}
                    </Button>
                  </AlertDescription>
                </Alert>
              )}
              {isApproverOptionsError && (
                <Alert variant="danger">
                  <CircleAlertIcon />
                  <AlertTitle>{t("approvals-page.policies.approver-error-title")}</AlertTitle>
                  <AlertDescription>
                    <span>{t("approvals-page.policies.approver-error-desc")}</span>
                    <Button
                      size="xs"
                      variant="danger"
                      isPending={isApproverOptionsRetrying}
                      isDisabled={isApproverOptionsRetrying}
                      onClick={() => {
                        if (canReadMembers) refetchMembers().catch(() => undefined);
                        if (canReadGroups) refetchGroups().catch(() => undefined);
                      }}
                    >
                      <RefreshCwIcon />
                      {t("approvals-page.common.retry")}
                    </Button>
                  </AlertDescription>
                </Alert>
              )}
              {(isPoliciesLoading || filteredPolicies.length > 0) && (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead
                        sortDirection={getSortDirection(PolicyOrderBy.Name)}
                        onSortChange={(direction) => handleSort(PolicyOrderBy.Name, direction)}
                      >
                        {t("approvals-page.policies.col-name")}
                        <ChevronDownIcon className={getSortIconClassName(PolicyOrderBy.Name)} />
                      </TableHead>
                      <TableHead
                        sortDirection={getSortDirection(PolicyOrderBy.Environment)}
                        onSortChange={(direction) =>
                          handleSort(PolicyOrderBy.Environment, direction)
                        }
                      >
                        {t("approvals-page.common.environment")}
                        <ChevronDownIcon
                          className={getSortIconClassName(PolicyOrderBy.Environment)}
                        />
                      </TableHead>
                      <TableHead
                        sortDirection={getSortDirection(PolicyOrderBy.SecretPath)}
                        onSortChange={(direction) =>
                          handleSort(PolicyOrderBy.SecretPath, direction)
                        }
                      >
                        {t("approvals-page.common.secret-path")}
                        <ChevronDownIcon
                          className={getSortIconClassName(PolicyOrderBy.SecretPath)}
                        />
                      </TableHead>
                      <TableHead
                        sortDirection={getSortDirection(PolicyOrderBy.Type)}
                        onSortChange={(direction) => handleSort(PolicyOrderBy.Type, direction)}
                      >
                        {t("approvals-page.policies.col-type")}
                        <ChevronDownIcon className={getSortIconClassName(PolicyOrderBy.Type)} />
                      </TableHead>
                      <TableHead variant="action" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {isPoliciesLoading &&
                      Array.from({ length: 5 }).map((_, idx) => (
                        // eslint-disable-next-line react/no-array-index-key
                        <TableRow key={`policy-skeleton-${idx}`}>
                          <TableCell>
                            <Skeleton className="h-5" />
                          </TableCell>
                          <TableCell>
                            <Skeleton className="h-5" />
                          </TableCell>
                          <TableCell>
                            <Skeleton className="h-5" />
                          </TableCell>
                          <TableCell>
                            <Skeleton className="h-5" />
                          </TableCell>
                          <TableCell>
                            <Skeleton className="h-5" />
                          </TableCell>
                        </TableRow>
                      ))}
                    {!isPoliciesLoading &&
                      !!currentProject &&
                      filteredPolicies
                        ?.slice(offset, perPage * page)
                        .map((policy) => (
                          <ApprovalPolicyRow
                            policy={policy}
                            key={policy.id}
                            members={members}
                            groups={groups}
                            canEdit={canEditPolicies}
                            canDelete={canDeletePolicies}
                            onEdit={() => handlePopUpOpen("policyForm", policy)}
                            onDelete={() => handlePopUpOpen("deletePolicy", policy)}
                          />
                        ))}
                  </TableBody>
                </Table>
              )}
              {!isPoliciesLoading && !isPoliciesError && !policies?.length && (
                <Empty className="border">
                  <EmptyHeader>
                    <EmptyTitle>{t("approvals-page.policies.empty-title")}</EmptyTitle>
                    <EmptyDescription>{t("approvals-page.policies.empty-desc")}</EmptyDescription>
                  </EmptyHeader>
                </Empty>
              )}
              {Boolean(
                !filteredPolicies.length &&
                  policies.length &&
                  !isPoliciesLoading &&
                  !isPoliciesError
              ) && (
                <Empty className="border">
                  <EmptyHeader>
                    <EmptyTitle>{t("approvals-page.policies.no-match-title")}</EmptyTitle>
                    <EmptyDescription>
                      {t("approvals-page.policies.no-match-desc")}
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              )}
              {Boolean(filteredPolicies.length) && (
                <Pagination
                  count={filteredPolicies.length}
                  page={page}
                  perPage={perPage}
                  onChangePage={setPage}
                  onChangePerPage={handlePerPageChange}
                />
              )}
            </>
          )}
        </CardContent>
      </Card>
      <AccessPolicyForm
        projectId={currentProject.id}
        projectSlug={currentProject.slug}
        isOpen={popUp.policyForm.isOpen}
        onToggle={(isOpen) => handlePopUpToggle("policyForm", isOpen)}
        members={members}
        groups={groups}
        hasApproverOptionsError={isApproverOptionsError}
        isRetryingApproverOptions={isApproverOptionsRetrying}
        onRetryApproverOptions={() => {
          if (canReadMembers) refetchMembers().catch(() => undefined);
          if (canReadGroups) refetchGroups().catch(() => undefined);
        }}
        editValues={popUp.policyForm.data as TAccessApprovalPolicy}
      />
      {popUp.deletePolicy.data && (
        <RemoveApprovalPolicyModal
          isOpen={popUp.deletePolicy.isOpen}
          onOpenChange={(isOpen) => handlePopUpToggle("deletePolicy", isOpen)}
          policyType={popUp.deletePolicy.data.policyType}
          policyId={popUp.deletePolicy.data.id}
        />
      )}
      <UpgradePlanModal
        paywallKey="secret-manager.approval-policy-list"
        isOpen={popUp.upgradePlan.isOpen}
        onOpenChange={(isOpen) => handlePopUpToggle("upgradePlan", isOpen)}
        text={t("approvals-page.policies.upgrade")}
      />
    </>
  );
};
