import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { subject } from "@casl/ability";
import { Link } from "@tanstack/react-router";
import {
  BanIcon,
  CheckIcon,
  ExternalLinkIcon,
  FilterIcon,
  HardDriveIcon,
  InfoIcon,
  MoreHorizontalIcon,
  PlusIcon,
  SearchIcon,
  TriangleAlertIcon,
  UserIcon,
  UserPlusIcon,
  UsersIcon
} from "lucide-react";

import { createNotification } from "@app/components/notifications";
import {
  Button,
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  FilterableSelect,
  IconButton,
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  Label,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Toggle,
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from "@app/components/v3";
import {
  OrgPermissionMemberActions,
  OrgPermissionSubjects,
  ProjectPermissionIdentityActions,
  ProjectPermissionMemberActions,
  ProjectPermissionSub,
  useOrganization,
  useOrgPermission,
  useProject,
  useProjectPermission,
  useUser
} from "@app/context";
import {
  PermissionConditionOperators,
  ProjectPermissionSecretActions
} from "@app/context/ProjectPermissionContext/types";
import { getProjectBaseURL } from "@app/helpers/project";
import {
  useAddUsersToOrg,
  useAddUserToWsNonE2EE,
  useGetOrgUsers,
  useGetWorkspaceUsers
} from "@app/hooks/api";
import { useGetAvailableOrgUsers } from "@app/hooks/api/organization/queries";
import { useCreateProjectUserAdditionalPrivilege } from "@app/hooks/api/projectUserAdditionalPrivilege";
import { useGetSecretAccessList } from "@app/hooks/api/secrets/queries";
import { SecretAccessListEntry } from "@app/hooks/api/secrets/types";
import { IdentityProjectAdditionalPrivilegeModifySection } from "@app/pages/project/IdentityDetailsByIDPage/components/IdentityProjectAdditionalPrivilegeSection/IdentityProjectAdditionalPrivilegeModifySection";
import { MembershipProjectAdditionalPrivilegeModifySection } from "@app/pages/project/MemberDetailsByIDPage/components/MemberProjectAdditionalPrivilegeSection/MembershipProjectAdditionalPrivilegeModifySection";

type Props = {
  secretKey: string;
  environment: string;
  secretPath: string;
};

type EditingPrivilege = {
  type: "user" | "identity";
  membershipId: string;
  identityId?: string;
  name: string;
};

type AccessRowType = "user" | "identity" | "group";

type AccessRow = {
  type: AccessRowType;
  entry: SecretAccessListEntry;
  linkTo: string;
  linkParams: Record<string, string>;
  canEdit: boolean;
  isSelf?: boolean;
  onEdit?: () => void;
  inheritedFromGroups?: string[];
  inheritedActions?: Set<string>;
};

const PERMISSION_COLUMN_DEFS = [
  { action: ProjectPermissionSecretActions.DescribeAndReadValue, labelKey: "read", isLegacy: true },
  { action: ProjectPermissionSecretActions.DescribeSecret, labelKey: "describe", isLegacy: false },
  { action: ProjectPermissionSecretActions.ReadValue, labelKey: "read-value", isLegacy: false },
  { action: ProjectPermissionSecretActions.Create, labelKey: "create", isLegacy: false },
  { action: ProjectPermissionSecretActions.Edit, labelKey: "edit", isLegacy: false },
  { action: ProjectPermissionSecretActions.Delete, labelKey: "delete", isLegacy: false }
] as const;

const TYPE_CONFIG: Record<AccessRowType, { icon: typeof UserIcon; labelKey: string }> = {
  user: { icon: UserIcon, labelKey: "user" },
  identity: { icon: HardDriveIcon, labelKey: "machine-identity" },
  group: { icon: UsersIcon, labelKey: "group" }
};

const ALL_TYPE_FILTERS: AccessRowType[] = ["user", "identity", "group"];

const SECRET_ACTION_DEFS = [
  { action: ProjectPermissionSecretActions.DescribeSecret, labelKey: "describe" },
  { action: ProjectPermissionSecretActions.ReadValue, labelKey: "read-value" },
  { action: ProjectPermissionSecretActions.Create, labelKey: "create" },
  { action: ProjectPermissionSecretActions.Edit, labelKey: "edit" },
  { action: ProjectPermissionSecretActions.Delete, labelKey: "delete" }
] as const;

function AddMemberPopover({
  secretKey,
  environment,
  secretPath
}: {
  secretKey: string;
  environment: string;
  secretPath: string;
}) {
  const { t } = useTranslation();
  const { currentOrg, isSubOrganization } = useOrganization();
  const { currentProject } = useProject();
  const { permission } = useProjectPermission();
  const { permission: orgPermission } = useOrgPermission();
  const [isOpen, setIsOpen] = useState(false);
  const [selectedUsers, setSelectedUsers] = useState<Set<string>>(() => new Set());
  const [selectedParentOrgUsers, setSelectedParentOrgUsers] = useState<Set<string>>(
    () => new Set()
  );
  const [selectedActions, setSelectedActions] = useState<{ value: string; label: string }[]>(() => [
    { value: ProjectPermissionSecretActions.DescribeSecret, label: t("secret-row.describe") },
    { value: ProjectPermissionSecretActions.ReadValue, label: t("secret-row.read-value") }
  ]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const canGrantAccess =
    orgPermission.can(OrgPermissionMemberActions.Read, OrgPermissionSubjects.Member) &&
    permission.can(ProjectPermissionMemberActions.Create, ProjectPermissionSub.Member) &&
    permission.can(
      ProjectPermissionMemberActions.AssignAdditionalPrivileges,
      ProjectPermissionSub.Member
    ) &&
    permission.can(ProjectPermissionMemberActions.Edit, ProjectPermissionSub.Member);

  const canAddParentOrgUsers =
    isSubOrganization &&
    orgPermission.can(OrgPermissionMemberActions.Create, OrgPermissionSubjects.Member);

  const { data: orgUsers } = useGetOrgUsers(currentOrg.id);
  const { data: parentOrgAvailableUsers } = useGetAvailableOrgUsers(canAddParentOrgUsers);
  const { data: projectMembers } = useGetWorkspaceUsers(currentProject.id);
  const { mutateAsync: addUserToProject } = useAddUserToWsNonE2EE();
  const { mutateAsync: addUsersToOrg } = useAddUsersToOrg();
  const { mutateAsync: createPrivilege } = useCreateProjectUserAdditionalPrivilege();

  const availableOrgUsers = useMemo(() => {
    if (!orgUsers || !projectMembers) return [];
    const projectUsernames = new Set(projectMembers.map((m) => m.user.username));
    return orgUsers
      .filter(({ user: u }) => !projectUsernames.has(u.username))
      .map(({ user: u }) => ({
        username: u.username,
        label:
          u.firstName && u.lastName
            ? `${u.firstName} ${u.lastName}`
            : u.firstName || u.lastName || u.email || u.username
      }));
  }, [orgUsers, projectMembers]);

  const availableParentUsers = useMemo(() => {
    if (!canAddParentOrgUsers || !parentOrgAvailableUsers) return [];
    return parentOrgAvailableUsers.map((u) => ({
      username: u.username,
      email: u.email ?? u.username,
      label:
        u.firstName && u.lastName
          ? `${u.firstName} ${u.lastName}`
          : u.firstName || u.lastName || u.username
    }));
  }, [canAddParentOrgUsers, parentOrgAvailableUsers]);

  const toggleUser = (username: string, source: "org" | "parent-org") => {
    setSelectedUsers((prev) => {
      const next = new Set(prev);
      if (next.has(username)) {
        next.delete(username);
      } else {
        next.add(username);
      }
      return next;
    });
    if (source === "parent-org") {
      setSelectedParentOrgUsers((prev) => {
        const next = new Set(prev);
        if (next.has(username)) {
          next.delete(username);
        } else {
          next.add(username);
        }
        return next;
      });
    }
  };

  const handleSubmit = async () => {
    if (selectedUsers.size === 0 || selectedActions.length === 0) return;

    setIsSubmitting(true);
    try {
      // If parent org users are selected, add them to the sub-org first
      if (selectedParentOrgUsers.size > 0) {
        const parentEmails = availableParentUsers
          .filter((u) => selectedParentOrgUsers.has(u.username))
          .map((u) => u.email);
        await addUsersToOrg({
          organizationId: currentOrg.id,
          inviteeEmails: parentEmails,
          organizationRoleSlug: currentOrg.defaultMembershipRole
        });
      }

      const result = (await addUserToProject({
        projectId: currentProject.id,
        orgId: currentOrg.id,
        usernames: [...selectedUsers],
        roleSlugs: ["no-access"]
      })) as { memberships: { id: string; userId: string }[] };

      const privilegePermissions = [
        {
          action: selectedActions.map((a) => a.value),
          subject: ProjectPermissionSub.Secrets,
          conditions: {
            environment,
            secretPath,
            secretName: { $eq: secretKey }
          }
        }
      ];

      await Promise.all(
        result.memberships.map((membership) =>
          createPrivilege({
            projectMembershipId: membership.id,
            type: { isTemporary: false },
            permissions: privilegePermissions
          })
        )
      );

      createNotification({
        text: t(
          selectedUsers.size > 1 ? "secret-row.added-users-plural" : "secret-row.added-users",
          {
            count: selectedUsers.size
          }
        ),
        type: "success"
      });
      setSelectedUsers(new Set());
      setSelectedParentOrgUsers(new Set());
      setIsOpen(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!canGrantAccess) {
    return (
      <Tooltip>
        <TooltipTrigger>
          <Button variant="project" isDisabled aria-label={t("secret-row.add-user-to-project")}>
            <UserPlusIcon /> {t("secret-row.grant-org-user-access")}
          </Button>
        </TooltipTrigger>
        <TooltipContent>{t("secret-row.cannot-add-members")}</TooltipContent>
      </Tooltip>
    );
  }

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <Button variant="project" aria-label={t("secret-row.add-user-to-project")}>
          <UserPlusIcon /> {t("secret-row.grant-org-user-access")}
        </Button>
      </PopoverTrigger>
      <PopoverContent onWheel={(e) => e.stopPropagation()} align="end" className="w-lg p-0">
        <Command>
          <CommandInput
            aria-label={t("secret-row.search-users")}
            placeholder={t("secret-row.search-users-placeholder")}
          />
          <CommandList>
            <CommandEmpty>{t("secret-row.no-users-to-add")}</CommandEmpty>
            {availableOrgUsers.length > 0 && (
              <CommandGroup
                heading={t(isSubOrganization ? "secret-row.sub-org-users" : "secret-row.org-users")}
              >
                {availableOrgUsers.map((user) => (
                  <CommandItem
                    key={user.username}
                    value={user.username}
                    keywords={[user.label]}
                    onSelect={() => toggleUser(user.username, "org")}
                  >
                    <CheckIcon
                      className={`size-4 ${selectedUsers.has(user.username) ? "opacity-100" : "opacity-0"}`}
                    />
                    <span className="truncate">{user.label}</span>
                    <span className="ml-auto truncate text-xs text-muted">{user.username}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {canAddParentOrgUsers && availableParentUsers.length > 0 && (
              <CommandGroup heading={t("secret-row.org-users")}>
                {availableParentUsers.map((user) => (
                  <CommandItem
                    key={`parent-${user.username}`}
                    value={`parent-${user.username}`}
                    keywords={[user.label, user.username]}
                    onSelect={() => toggleUser(user.username, "parent-org")}
                  >
                    <CheckIcon
                      className={`size-4 ${selectedUsers.has(user.username) ? "opacity-100" : "opacity-0"}`}
                    />
                    <span className="truncate">{user.label}</span>
                    <span className="ml-auto truncate text-xs text-muted">{user.username}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
        <div className="border-t border-border px-3 py-2">
          <span className="mb-1 block text-xs text-muted">{t("secret-row.grant-access")}</span>
          <FilterableSelect
            isMulti
            value={selectedActions}
            onChange={(opts) =>
              setSelectedActions([...(opts as { value: string; label: string }[])])
            }
            options={SECRET_ACTION_DEFS.map((opt) => ({
              value: opt.action,
              label: t(`secret-row.${opt.labelKey}`)
            }))}
            placeholder={t("secret-row.select-permissions")}
          />
        </div>
        <div className="border-t border-border px-3 py-2">
          {selectedParentOrgUsers.size > 0 && (
            <p className="mb-1 text-xs text-muted">
              {t(
                selectedParentOrgUsers.size !== 1
                  ? "secret-row.users-added-to-sub-org-plural"
                  : "secret-row.users-added-to-sub-org",
                { count: selectedParentOrgUsers.size }
              )}
            </p>
          )}
          <Button
            variant="project"
            size="sm"
            className="w-full"
            isDisabled={selectedUsers.size === 0 || selectedActions.length === 0}
            isPending={isSubmitting}
            onClick={handleSubmit}
          >
            <UserPlusIcon />
            {selectedUsers.size > 0
              ? t(
                  selectedUsers.size !== 1
                    ? "secret-row.grant-users-access-plural"
                    : "secret-row.grant-users-access",
                  { count: selectedUsers.size }
                )
              : t("secret-row.grant-user-access-empty")}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function SecretAccessInsights({ secretKey, environment, secretPath }: Props) {
  const { t } = useTranslation();
  const { currentOrg } = useOrganization();
  const { currentProject } = useProject();
  const { permission } = useProjectPermission();
  const { user: currentUser } = useUser();
  const sheetContainerRef = useRef<HTMLDivElement>(null);
  const [editingPrivilege, setEditingPrivilege] = useState<EditingPrivilege | null>(null);
  const [searchFilter, setSearchFilter] = useState("");
  const [typeFilters, setTypeFilters] = useState<Set<AccessRowType>>(() => new Set());
  const [showAllEntities, setShowAllEntities] = useState(true);

  const toggleTypeFilter = (type: AccessRowType) => {
    setTypeFilters((prev) => {
      const next = new Set(prev);
      if (next.has(type)) {
        next.delete(type);
      } else {
        next.add(type);
      }
      return next;
    });
  };

  const initialPermissions = useMemo(
    () => ({
      [ProjectPermissionSub.Secrets]: [
        {
          conditions: [
            {
              operator: PermissionConditionOperators.$EQ,
              lhs: "environment",
              rhs: environment
            },
            {
              operator: PermissionConditionOperators.$EQ,
              lhs: "secretPath",
              rhs: secretPath
            },
            {
              operator: PermissionConditionOperators.$EQ,
              lhs: "secretName",
              rhs: secretKey
            }
          ]
        }
      ]
    }),
    [environment, secretPath, secretKey]
  );

  const { data: secretAccessList, isLoading } = useGetSecretAccessList({
    projectId: currentProject.id,
    environment,
    secretPath,
    secretKey,
    includeAllEntities: showAllEntities
  });

  const flatRows = useMemo<AccessRow[]>(() => {
    if (!secretAccessList) return [];
    const baseUrl = getProjectBaseURL(currentProject.type);

    // Build lookup: for each user/identity, find groups they belong to that have access
    const groupsWithAccess = secretAccessList.groups.filter((g) => g.allowedActions.length > 0);

    const getGroupInheritance = (
      entityId: string,
      directActions: string[],
      memberField: "userIds" | "identityIds"
    ) => {
      const matchingGroups = groupsWithAccess.filter((g) => g[memberField].includes(entityId));
      const groupNames = matchingGroups.map((g) => g.name);
      const inherited = new Set<string>(
        matchingGroups
          .flatMap((g) => g.allowedActions)
          .filter((action) => !directActions.includes(action))
      );
      return { groupNames, inherited };
    };

    return [
      ...secretAccessList.users.map((user): AccessRow => {
        const { groupNames: inheritedFromGroups, inherited: inheritedActions } =
          getGroupInheritance(user.id, user.allowedActions, "userIds");
        return {
          type: "user",
          entry: user,
          linkTo: `${baseUrl}/members/$membershipId`,
          linkParams: {
            orgId: currentOrg.id,
            projectId: currentProject.id,
            membershipId: user.membershipId
          },
          isSelf: user.name === currentUser.username,
          canEdit:
            currentProject.isLegacyAdditionalPrivilegesEnabled &&
            user.name !== currentUser.username &&
            permission.can(
              ProjectPermissionMemberActions.AssignAdditionalPrivileges,
              subject(ProjectPermissionSub.Member, { userEmail: user.name })
            ),
          onEdit: () =>
            setEditingPrivilege({
              type: "user",
              membershipId: user.membershipId,
              name: user.name
            }),
          inheritedFromGroups,
          inheritedActions
        };
      }),
      ...secretAccessList.identities.map((identity): AccessRow => {
        const { groupNames: identityInheritedGroups, inherited: identityInheritedActions } =
          getGroupInheritance(identity.id, identity.allowedActions, "identityIds");
        return {
          type: "identity",
          entry: identity,
          linkTo: `${baseUrl}/identities/$identityId`,
          linkParams: {
            orgId: currentOrg.id,
            projectId: currentProject.id,
            identityId: identity.id
          },
          canEdit:
            currentProject.isLegacyAdditionalPrivilegesEnabled &&
            permission.can(
              ProjectPermissionIdentityActions.AssignAdditionalPrivileges,
              subject(ProjectPermissionSub.Identity, { identityId: identity.id })
            ),
          onEdit: () =>
            setEditingPrivilege({
              type: "identity",
              membershipId: identity.membershipId,
              identityId: identity.id,
              name: identity.name
            }),
          inheritedFromGroups: identityInheritedGroups,
          inheritedActions: identityInheritedActions
        };
      }),
      ...secretAccessList.groups.map(
        (group): AccessRow => ({
          type: "group",
          entry: group,
          linkTo: `${baseUrl}/groups/$groupId`,
          linkParams: {
            orgId: currentOrg.id,
            projectId: currentProject.id,
            groupId: group.id
          },
          canEdit: false
        })
      )
    ];
  }, [secretAccessList, permission, currentOrg.id, currentProject, setEditingPrivilege]);

  const hasLegacyRead = useMemo(
    () =>
      flatRows.some((row) =>
        row.entry.allowedActions.includes(ProjectPermissionSecretActions.DescribeAndReadValue)
      ),
    [flatRows]
  );

  const filteredRows = useMemo(
    () =>
      flatRows.filter(
        (row) =>
          (typeFilters.size === 0 || typeFilters.has(row.type)) &&
          row.entry.name.toLowerCase().includes(searchFilter.trim().toLowerCase())
      ),
    [flatRows, searchFilter, typeFilters]
  );

  const permissionColumns = PERMISSION_COLUMN_DEFS.map((col) => ({
    ...col,
    label: t(`secret-row.${col.labelKey}`)
  }));

  const visibleColumns = useMemo(
    () => permissionColumns.filter((col) => !col.isLegacy || hasLegacyRead),
    [hasLegacyRead, permissionColumns]
  );

  const isFilterActive = typeFilters.size > 0;

  return (
    <>
      <div className="flex thin-scrollbar flex-col gap-4 overflow-y-auto p-4">
        <div className="flex items-center gap-2">
          <Label className="cursor-pointer gap-1.5 text-xs whitespace-nowrap text-muted">
            <Toggle
              size="sm"
              variant="project"
              checked={showAllEntities}
              onCheckedChange={setShowAllEntities}
            />
            {t("secret-row.show-all-members")}
            <Tooltip>
              <TooltipTrigger asChild>
                <InfoIcon className="size-3.5 text-muted" />
              </TooltipTrigger>
              <TooltipContent side="bottom" className="max-w-60">
                {t("secret-row.show-all-members-tooltip")}
              </TooltipContent>
            </Tooltip>
          </Label>
          <InputGroup className="flex-1">
            <InputGroupAddon>
              <SearchIcon />
            </InputGroupAddon>
            <InputGroupInput
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              placeholder={t("secret-row.search-by-name")}
            />
          </InputGroup>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <IconButton
                variant={isFilterActive ? "project" : "outline"}
                aria-label={t("secret-row.filter-by-type")}
              >
                <FilterIcon />
              </IconButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {ALL_TYPE_FILTERS.map((type) => {
                const { icon: TypeIcon, labelKey } = TYPE_CONFIG[type];
                const label = t(`secret-row.${labelKey}`);
                return (
                  <DropdownMenuCheckboxItem
                    key={type}
                    checked={typeFilters.has(type)}
                    onCheckedChange={() => toggleTypeFilter(type)}
                    onSelect={(e) => e.preventDefault()}
                  >
                    <TypeIcon className="size-4" />
                    {label}
                  </DropdownMenuCheckboxItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>
          <AddMemberPopover
            secretKey={secretKey}
            environment={environment}
            secretPath={secretPath}
          />
        </div>
        {/* eslint-disable-next-line no-nested-ternary */}
        {isLoading ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("secret-row.type")}</TableHead>
                <TableHead>{t("secret-row.name")}</TableHead>
                {permissionColumns
                  .filter((col) => !col.isLegacy)
                  .map((col) => (
                    <TableHead key={col.action} className="w-[100px] text-center">
                      {col.label}
                    </TableHead>
                  ))}
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {Array.from({ length: 10 }).map((_, i) => (
                <TableRow key={`skeleton-row-${String(i)}`}>
                  <TableCell>
                    <Skeleton className="h-4 w-16 rounded" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-4 w-24 rounded" />
                  </TableCell>
                  {permissionColumns
                    .filter((col) => !col.isLegacy)
                    .map((col) => (
                      <TableCell key={col.action} className="w-[100px] text-center">
                        <Skeleton className="mx-auto h-4 w-4 rounded" />
                      </TableCell>
                    ))}
                  <TableCell>
                    <Skeleton className="h-4 w-6 rounded" />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : filteredRows.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyTitle>{t("secret-row.no-results")}</EmptyTitle>
              <EmptyDescription>{t("secret-row.no-results-description")}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <Table containerClassName="overflow-auto">
            <TableHeader className="sticky -top-px z-20 bg-container [&_tr]:border-b-0">
              <TableRow>
                <TableHead className="w-48 border-b-0 shadow-[inset_0_-1px_0_var(--color-border)]">
                  {t("secret-row.type")}
                </TableHead>
                <TableHead className="border-b-0 shadow-[inset_0_-1px_0_var(--color-border)]">
                  {t("secret-row.name")}
                </TableHead>
                {visibleColumns.map((col) => (
                  <TableHead
                    key={col.action}
                    className="w-[100px] border-b-0 text-center shadow-[inset_0_-1px_0_var(--color-border)]"
                  >
                    {col.isLegacy ? (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span className="inline-flex items-center gap-1">
                            {col.label}
                            <TriangleAlertIcon className="size-3.5 text-warning" />
                          </span>
                        </TooltipTrigger>
                        <TooltipContent>{t("secret-row.legacy-permission")}</TooltipContent>
                      </Tooltip>
                    ) : (
                      col.label
                    )}
                  </TableHead>
                ))}
                <TableHead className="w-10 border-b-0 shadow-[inset_0_-1px_0_var(--color-border)]" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredRows.map((row) => {
                const { icon: TypeIcon, labelKey } = TYPE_CONFIG[row.type];
                const typeLabel = t(`secret-row.${labelKey}`);
                return (
                  <TableRow key={`${row.type}-${row.entry.id}`}>
                    <TableCell>
                      <span className="flex items-center gap-2">
                        <TypeIcon className="size-4 text-accent" />
                        {typeLabel}
                      </span>
                    </TableCell>
                    <TableCell isTruncatable className="max-w-[180px] font-medium">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate">{row.entry.name}</span>
                        {row.inheritedFromGroups && row.inheritedFromGroups.length > 0 && (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <span className="inline-flex shrink-0 items-center gap-1 rounded bg-foreground/5 px-1.5 py-0.5 text-xs text-muted">
                                <UsersIcon className="size-3" />
                                {row.inheritedFromGroups.length}
                              </span>
                            </TooltipTrigger>
                            <TooltipContent side="bottom">
                              {row.inheritedFromGroups.length === 1
                                ? t("secret-row.access-through-group", {
                                    name: row.inheritedFromGroups[0]
                                  })
                                : t("secret-row.access-through-groups", {
                                    names: row.inheritedFromGroups.join(", ")
                                  })}
                            </TooltipContent>
                          </Tooltip>
                        )}
                      </div>
                    </TableCell>
                    {visibleColumns.map((col) => {
                      const hasDirect = row.entry.allowedActions.includes(col.action);
                      const hasInherited = row.inheritedActions?.has(col.action);
                      return (
                        <TableCell key={col.action} className="w-[100px] text-center">
                          {/* eslint-disable-next-line no-nested-ternary */}
                          {hasDirect ? (
                            <CheckIcon className="mx-auto size-4 text-success" />
                          ) : hasInherited ? (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <UsersIcon className="mx-auto size-4 text-success" />
                              </TooltipTrigger>
                              <TooltipContent>
                                {t("secret-row.inherited-from-group")}
                              </TooltipContent>
                            </Tooltip>
                          ) : (
                            <BanIcon className="mx-auto size-4 text-muted" />
                          )}
                        </TableCell>
                      );
                    })}
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <IconButton size="xs" variant="ghost">
                            <MoreHorizontalIcon />
                          </IconButton>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {row.onEdit && (
                            <Tooltip open={row.canEdit ? false : undefined}>
                              <TooltipTrigger>
                                <DropdownMenuItem
                                  isDisabled={!row.canEdit}
                                  onClick={() => row.onEdit?.()}
                                >
                                  <PlusIcon />
                                  {t("secret-row.add-additional-privilege")}
                                </DropdownMenuItem>
                              </TooltipTrigger>
                              <TooltipContent side="left">
                                {row.isSelf
                                  ? t("secret-row.cannot-modify-own")
                                  : t("secret-row.no-permission-action")}
                              </TooltipContent>
                            </Tooltip>
                          )}
                          <DropdownMenuItem asChild>
                            <Link to={row.linkTo as "."} params={row.linkParams} target="_blank">
                              <ExternalLinkIcon />
                              {row.isSelf
                                ? t("secret-row.view-access")
                                : t("secret-row.manage-access")}
                            </Link>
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
      </div>

      <Sheet
        open={editingPrivilege !== null}
        onOpenChange={(isOpen) => {
          if (!isOpen) setEditingPrivilege(null);
        }}
      >
        <SheetContent ref={sheetContainerRef} className="flex h-full flex-col gap-y-0 sm:max-w-6xl">
          <SheetHeader className="border-b">
            <SheetTitle>
              {t("secret-row.add-privilege-for", { name: editingPrivilege?.name })}
            </SheetTitle>
            <SheetDescription>
              {t("secret-row.grant-secret-access", {
                name: editingPrivilege?.name,
                secret: secretKey
              })}
            </SheetDescription>
          </SheetHeader>
          {editingPrivilege?.type === "user" && (
            <MembershipProjectAdditionalPrivilegeModifySection
              key={editingPrivilege.membershipId}
              projectMembershipId={editingPrivilege.membershipId}
              onGoBack={() => setEditingPrivilege(null)}
              menuPortalContainerRef={sheetContainerRef}
              initialPermissions={initialPermissions}
            />
          )}
          {editingPrivilege?.type === "identity" && editingPrivilege.identityId && (
            <IdentityProjectAdditionalPrivilegeModifySection
              key={editingPrivilege.identityId}
              identityId={editingPrivilege.identityId}
              onGoBack={() => setEditingPrivilege(null)}
              menuPortalContainerRef={sheetContainerRef}
              initialPermissions={initialPermissions}
            />
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}
