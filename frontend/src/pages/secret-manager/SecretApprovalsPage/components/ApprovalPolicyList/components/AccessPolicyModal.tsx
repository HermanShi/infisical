import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { FormatOptionLabelMeta, MultiValue } from "react-select";
import { zodResolver } from "@hookform/resolvers/zod";
import axios from "axios";
import {
  CircleAlertIcon,
  GripVerticalIcon,
  InfoIcon,
  PlusIcon,
  RefreshCwIcon,
  Trash2Icon,
  TriangleAlertIcon
} from "lucide-react";
import { twMerge } from "tailwind-merge";

import { createNotification } from "@app/components/notifications";
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Combobox,
  CreatableSelect,
  DiscardChangesAlertDialog,
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldTitle,
  IconButton,
  Input,
  Item,
  ItemActions,
  ItemContent,
  ItemGroup,
  ItemMedia,
  ItemSeparator,
  SecretPathInput,
  Sheet,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  Toggle,
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from "@app/components/v3";
import { useProject } from "@app/context";
import { getMemberLabel } from "@app/helpers/members";
import { useDiscardChangesGuard } from "@app/hooks";
import { useCreateSecretApprovalPolicy, useUpdateSecretApprovalPolicy } from "@app/hooks/api";
import {
  useCreateAccessApprovalPolicy,
  useUpdateAccessApprovalPolicy
} from "@app/hooks/api/accessApproval";
import {
  ApproverType,
  BypasserType,
  TAccessApprovalPolicy,
  TApprovalPolicyApproverInput
} from "@app/hooks/api/accessApproval/types";
import { TGroupMembership } from "@app/hooks/api/groups/types";
import { EnforcementLevel, PolicyType } from "@app/hooks/api/policies/enums";
import { onRequestError } from "@app/hooks/api/reactQuery";
import { ApiErrorTypes } from "@app/hooks/api/types";
import { TWorkspaceUser } from "@app/hooks/api/users/types";

import {
  createApprovalPolicyFormSchema,
  isValidMemberEmail,
  TApprovalPolicyFormSchema
} from "./approvalPolicyFormSchema";
import { groupApproversBySequence } from "./approvalPolicyRowUtils";
import { ApproverOption, ApproverOptionData } from "./ApproverOption";

const getApproverOptionValue = (option: ApproverOptionData) =>
  `${option.type}-${option.id ?? option.username ?? ""}`;

const getApproverOptionLabel = (option: ApproverOptionData, unknownApprover: string) =>
  option.name ?? option.username ?? option.id ?? unknownApprover;

const formatApproverOptionLabel =
  (unknownApprover: string) =>
  (option: ApproverOptionData, { context }: FormatOptionLabelMeta<ApproverOptionData>) =>
    context === "menu" ? (
      <ApproverOption option={option} label={getApproverOptionLabel(option, unknownApprover)} />
    ) : (
      getApproverOptionLabel(option, unknownApprover)
    );

const filterApproverOption = ({ data }: { data: ApproverOptionData }, input: string) => {
  const search = input.trim().toLowerCase();
  return [data.name, data.memberEmail, data.username, data.id].some((value) =>
    value?.toLowerCase().includes(search)
  );
};

const getManualMemberOption = (
  email: string,
  type: ApproverType.User | BypasserType.User
): ApproverOptionData => {
  const username = email.trim().toLowerCase();
  return { type, username, name: username };
};

const canAddMemberEmail = (input: string, options: readonly ApproverOptionData[]) => {
  const username = input.trim().toLowerCase();
  if (!isValidMemberEmail(username)) return false;

  return !options.some((option) =>
    [option.username, option.memberEmail].some((value) => value?.toLowerCase() === username)
  );
};

const hasOptionId = (option: ApproverOptionData): option is ApproverOptionData & { id: string } =>
  Boolean(option.id);

type Props = {
  isOpen?: boolean;
  onToggle: (isOpen: boolean) => void;
  members?: TWorkspaceUser[];
  groups?: TGroupMembership[];
  projectId: string;
  projectSlug: string;
  editValues?: TAccessApprovalPolicy;
  hasApproverOptionsError: boolean;
  isRetryingApproverOptions: boolean;
  onRetryApproverOptions: () => void;
};

const Form = ({
  onToggle,
  members = [],
  groups = [],
  projectId,
  projectSlug,
  editValues,
  isEditMode,
  onDirtyChange,
  onSubmittingChange,
  onRequestClose,
  hasApproverOptionsError,
  isRetryingApproverOptions,
  onRetryApproverOptions
}: Props & {
  isEditMode: boolean;
  onDirtyChange: (isDirty: boolean) => void;
  onSubmittingChange: (isSubmitting: boolean) => void;
  onRequestClose: () => void;
}) => {
  const { t } = useTranslation();
  const approvalPolicyFormSchema = useMemo(() => createApprovalPolicyFormSchema(t), [t]);
  const unknownApprover = t("approvals-page.policy.unknown-approver");
  const [draggedItem, setDraggedItem] = useState<number | null>(null);
  const [dragOverItem, setDragOverItem] = useState<number | null>(null);
  const editFormValues = useMemo<TApprovalPolicyFormSchema | undefined>(
    () =>
      editValues
        ? ({
            ...editValues,
            environments: editValues.environments,
            userApprovers:
              editValues.approvers
                ?.filter((approver) => approver.type === ApproverType.User)
                .map(({ id, type, name, isOrgMembershipActive }) => ({
                  id,
                  type: type as ApproverType.User,
                  name,
                  isOrgMembershipActive
                })) || [],
            groupApprovers:
              editValues.approvers
                ?.filter((approver) => approver.type === ApproverType.Group)
                .map(({ id, type, name }) => ({
                  id,
                  type: type as ApproverType.Group,
                  name
                })) || [],
            userBypassers:
              editValues.bypassers
                ?.filter((bypasser) => bypasser.type === BypasserType.User)
                .map(({ id, type }) => ({ id, type: type as BypasserType.User })) || [],
            groupBypassers:
              editValues.bypassers
                ?.filter((bypasser) => bypasser.type === BypasserType.Group)
                .map(({ id, type }) => ({ id, type: type as BypasserType.Group })) || [],
            approvals: editValues.approvals,
            allowedSelfApprovals: editValues.allowedSelfApprovals,
            bypassForMachineIdentities: editValues.bypassForMachineIdentities ?? true,
            maxTimePeriod: editValues.maxTimePeriod,
            requestExpirationTime: editValues.requestExpirationTime,
            sequenceApprovers: groupApproversBySequence(editValues.approvers, editValues.approvals)
          } as TApprovalPolicyFormSchema)
        : undefined,
    [editValues]
  );
  const {
    control,
    handleSubmit,
    watch,
    resetField,
    setError,
    setValue,
    formState: { isDirty, isSubmitting, errors }
  } = useForm<TApprovalPolicyFormSchema>({
    resolver: zodResolver(approvalPolicyFormSchema),
    values: editFormValues,
    defaultValues: !editValues
      ? {
          secretPath: "/",
          sequenceApprovers: [{ approvals: 1 }]
        }
      : undefined
  });

  useEffect(() => onDirtyChange(isDirty), [isDirty, onDirtyChange]);
  useEffect(() => onSubmittingChange(isSubmitting), [isSubmitting, onSubmittingChange]);

  const sequenceApproversFieldArray = useFieldArray({
    control,
    name: "sequenceApprovers"
  });

  const { currentProject } = useProject();

  const availableEnvironments = currentProject?.environments || [];
  const isAccessPolicyType = watch("policyType") === PolicyType.AccessPolicy;

  const { mutateAsync: createAccessApprovalPolicy } = useCreateAccessApprovalPolicy();
  const { mutateAsync: updateAccessApprovalPolicy } = useUpdateAccessApprovalPolicy();

  const { mutateAsync: createSecretApprovalPolicy } = useCreateSecretApprovalPolicy();
  const { mutateAsync: updateSecretApprovalPolicy } = useUpdateSecretApprovalPolicy();

  const enforcementLevel = watch("enforcementLevel");

  const formUserApprovers = watch("userApprovers");
  const formGroupApprovers = watch("groupApprovers");
  const formUserBypassers = watch("userBypassers");
  const formGroupBypassers = watch("groupBypassers");
  const formEnvironments = watch("environments");
  const bypasserCount = (formUserBypassers || []).length + (formGroupBypassers || []).length;

  const handleCreatePolicy = async ({
    environments,
    groupApprovers,
    userApprovers,
    groupBypassers,
    userBypassers,
    sequenceApprovers,
    ...data
  }: TApprovalPolicyFormSchema) => {
    if (!projectId) return;

    const bypassers = [...userBypassers, ...groupBypassers];

    if (data.policyType === PolicyType.ChangePolicy) {
      await createSecretApprovalPolicy({
        ...data,
        approvers: [...userApprovers, ...groupApprovers],
        bypassers: bypassers.length > 0 ? bypassers : undefined,
        environments: environments.map((env) => env.slug),
        projectId: currentProject?.id || ""
      });
    } else {
      await createAccessApprovalPolicy({
        ...data,
        approvers: sequenceApprovers?.flatMap((approvers, index) =>
          approvers.user
            .map((el) => ({ ...el, sequence: index + 1 }) as TApprovalPolicyApproverInput)
            .concat(approvers.group.map((el) => ({ ...el, sequence: index + 1 })))
        ),
        approvalsRequired: sequenceApprovers?.map((el, index) => ({
          stepNumber: index + 1,
          numberOfApprovals: el.approvals
        })),
        bypassers: bypassers.length > 0 ? bypassers : undefined,
        environments: environments.map((env) => env.slug),
        projectSlug
      });
    }
    createNotification({
      type: "success",
      text: t("approvals-page.policy.created")
    });
    onToggle(false);
  };

  const handleUpdatePolicy = async ({
    environments,
    userApprovers,
    groupApprovers,
    userBypassers,
    groupBypassers,
    sequenceApprovers,
    ...data
  }: TApprovalPolicyFormSchema) => {
    if (!projectId || !projectSlug) return;
    if (!editValues?.id) return;

    const bypassers = [...userBypassers, ...groupBypassers];

    if (data.policyType === PolicyType.ChangePolicy) {
      await updateSecretApprovalPolicy({
        id: editValues?.id,
        ...data,
        approvers: [...userApprovers, ...groupApprovers],
        bypassers: bypassers.length > 0 ? bypassers : undefined,
        projectId: currentProject?.id || "",
        environments: environments.map((env) => env.slug)
      });
    } else {
      await updateAccessApprovalPolicy({
        id: editValues?.id,
        ...data,
        approvers: sequenceApprovers?.flatMap((approvers, index) =>
          approvers.user
            .map((el) => ({ ...el, sequence: index + 1 }) as TApprovalPolicyApproverInput)
            .concat(approvers.group.map((el) => ({ ...el, sequence: index + 1 })))
        ),
        approvalsRequired: sequenceApprovers?.map((el, index) => ({
          stepNumber: index + 1,
          numberOfApprovals: el.approvals
        })),
        bypassers: bypassers.length > 0 ? bypassers : undefined,
        environments: environments.map((env) => env.slug),
        projectSlug
      });
    }
    createNotification({
      type: "success",
      text: t("approvals-page.policy.updated")
    });
    onToggle(false);
  };

  const handleFormSubmit = async (data: TApprovalPolicyFormSchema) => {
    try {
      if (isEditMode) {
        await handleUpdatePolicy(data);
      } else {
        await handleCreatePolicy(data);
      }
    } catch (error) {
      const serverResponse = axios.isAxiosError(error) ? error.response?.data : undefined;
      const message = serverResponse?.message;

      if (
        typeof message === "string" &&
        message.startsWith("A policy for secret path") &&
        message.includes("already exists in environment")
      ) {
        setError("secretPath", { type: "server", message }, { shouldFocus: true });
        return;
      }

      if (serverResponse?.error === ApiErrorTypes.BadRequestError) onRequestError(error);
    }
  };

  const memberOptions = useMemo<ApproverOptionData[]>(
    () =>
      members.map((member) => ({
        id: member.user.id,
        type: ApproverType.User,
        name: getMemberLabel(member),
        memberEmail: member.user.username,
        isOrgMembershipActive: member.user.isOrgMembershipActive
      })),
    [members]
  );

  const groupOptions = useMemo(
    () =>
      groups?.map(({ group }) => ({
        id: group.id,
        type: ApproverType.Group,
        name: group.name
      })),
    [groups]
  );

  const approverOptions = useMemo<ApproverOptionData[]>(
    () => [...memberOptions, ...(groupOptions ?? [])],
    [memberOptions, groupOptions]
  );

  const memberById = useMemo(
    () => new Map(members.map((member) => [member.user.id, member] as const)),
    [members]
  );

  const groupById = useMemo(
    () => new Map(groups.map(({ group }) => [group.id, group] as const)),
    [groups]
  );

  // policies only return ids for groups (and for change policy approvers), so labels have to be
  // resolved against the loaded project members and groups
  const resolveApproverOption = useCallback(
    (option: ApproverOptionData): ApproverOptionData => {
      if (!option.id) return option;

      if (option.type === ApproverType.Group) {
        const group = groupById.get(option.id);
        return group ? { ...option, name: group.name } : option;
      }

      const member = memberById.get(option.id);
      return member
        ? {
            ...option,
            name: getMemberLabel(member),
            memberEmail: member.user.username,
            isOrgMembershipActive: member.user.isOrgMembershipActive
          }
        : option;
    },
    [memberById, groupById]
  );

  const splitSelectedApprovers = (selected: readonly ApproverOptionData[]) => ({
    users: selected
      .filter((option) => option.type === ApproverType.User)
      .map((option) => ({
        type: ApproverType.User as const,
        id: option.id,
        username: option.username,
        name: option.name,
        isOrgMembershipActive: option.isOrgMembershipActive
      })),
    groups: selected
      .filter((option) => option.type === ApproverType.Group)
      .filter(hasOptionId)
      .map((option) => ({
        type: ApproverType.Group as const,
        id: option.id,
        name: option.name
      }))
  });

  const bypasserMemberOptions = useMemo(
    () =>
      members.map((member) => ({
        id: member.user.id,
        type: BypasserType.User,
        name: getMemberLabel(member),
        memberEmail: member.user.username,
        isOrgMembershipActive: member.user.isOrgMembershipActive
      })),
    [members]
  );

  const bypasserGroupOptions = useMemo(
    () =>
      groups?.map(({ group }) => ({
        id: group.id,
        type: BypasserType.Group,
        name: group.name
      })),
    [groups]
  );

  const bypasserOptions = useMemo<ApproverOptionData[]>(
    () => [...bypasserMemberOptions, ...(bypasserGroupOptions ?? [])],
    [bypasserMemberOptions, bypasserGroupOptions]
  );

  const splitSelectedBypassers = (selected: readonly ApproverOptionData[]) => ({
    users: selected
      .filter((option) => option.type === BypasserType.User)
      .map((option) => ({
        type: BypasserType.User as const,
        id: option.id,
        username: option.username,
        name: option.name,
        isOrgMembershipActive: option.isOrgMembershipActive
      })),
    groups: selected
      .filter((option) => option.type === BypasserType.Group)
      .filter(hasOptionId)
      .map((option) => ({
        type: BypasserType.Group as const,
        id: option.id,
        name: option.name
      }))
  });

  const selectedPolicyApprovers: ApproverOptionData[] = [
    ...(formUserApprovers ?? []),
    ...(formGroupApprovers ?? [])
  ].map(resolveApproverOption);
  const updatePolicyApprovers = (newValue: readonly ApproverOptionData[]) => {
    const { users, groups: selectedGroups } = splitSelectedApprovers(newValue);
    setValue("userApprovers", users, { shouldDirty: true, shouldValidate: true });
    setValue("groupApprovers", selectedGroups, {
      shouldDirty: true,
      shouldValidate: true
    });
  };

  const selectedPolicyBypassers: ApproverOptionData[] = [
    ...(formUserBypassers ?? []),
    ...(formGroupBypassers ?? [])
  ].map(resolveApproverOption);
  const updatePolicyBypassers = (newValue: readonly ApproverOptionData[]) => {
    const { users, groups: selectedGroups } = splitSelectedBypassers(newValue);
    setValue("userBypassers", users, { shouldDirty: true, shouldValidate: true });
    setValue("groupBypassers", selectedGroups, {
      shouldDirty: true,
      shouldValidate: true
    });
  };

  const handleDragStart = (_: React.DragEvent, index: number) => {
    setDraggedItem(index);
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    setDragOverItem(index);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();

    if (draggedItem === null || dragOverItem === null || draggedItem === dragOverItem) {
      setDraggedItem(null);
      setDragOverItem(null);
      return;
    }

    sequenceApproversFieldArray.move(draggedItem, dragOverItem);

    setDraggedItem(null);
    setDragOverItem(null);
  };

  const handleDragEnd = () => {
    setDraggedItem(null);
    setDragOverItem(null);
  };

  const handleReorderKeyDown = (event: React.KeyboardEvent, index: number) => {
    if (event.key === "ArrowUp" && index > 0) {
      event.preventDefault();
      sequenceApproversFieldArray.move(index, index - 1);
    }

    if (event.key === "ArrowDown" && index < sequenceApproversFieldArray.fields.length - 1) {
      event.preventDefault();
      sequenceApproversFieldArray.move(index, index + 1);
    }
  };

  const renderApproverSelect = (index: number) => {
    const selectedOptions: ApproverOptionData[] = [
      ...(watch(`sequenceApprovers.${index}.user`) ?? []),
      ...(watch(`sequenceApprovers.${index}.group`) ?? [])
    ].map(resolveApproverOption);
    const updateSelectedOptions = (newValue: readonly ApproverOptionData[]) => {
      const { users, groups: selectedGroups } = splitSelectedApprovers(newValue);
      setValue(`sequenceApprovers.${index}.user`, users, {
        shouldDirty: true,
        shouldValidate: true
      });
      setValue(`sequenceApprovers.${index}.group`, selectedGroups, {
        shouldDirty: true,
        shouldValidate: true
      });
    };

    return (
      <CreatableSelect<ApproverOptionData>
        isMulti
        aria-label={t("approvals-page.policy.approvers-step", { step: index + 1 })}
        placeholder={t("approvals-page.policy.select-approvers")}
        options={approverOptions}
        getOptionValue={getApproverOptionValue}
        getOptionLabel={(option) => getApproverOptionLabel(option, unknownApprover)}
        filterOption={filterApproverOption}
        formatOptionLabel={formatApproverOptionLabel(unknownApprover)}
        formatCreateLabel={(input) => t("approvals-page.policy.use-email", { email: input.trim() })}
        isValidNewOption={(input, value) =>
          canAddMemberEmail(input, [
            ...(value as MultiValue<ApproverOptionData>),
            ...approverOptions
          ])
        }
        isOptionDisabled={(option) =>
          option.type === ApproverType.User && option.isOrgMembershipActive === false
        }
        value={selectedOptions}
        onChange={(newValue) =>
          updateSelectedOptions([...(newValue as MultiValue<ApproverOptionData>)])
        }
        onCreateOption={(input) =>
          updateSelectedOptions([
            ...selectedOptions,
            getManualMemberOption(input, ApproverType.User)
          ])
        }
        noOptionsMessage={() => t("approvals-page.policy.exact-email")}
        isError={Boolean(
          errors.sequenceApprovers?.[index]?.user || errors.sequenceApprovers?.[index]?.group
        )}
      />
    );
  };

  const renderMinApprovals = (index: number, inputClassName: string) => (
    <Controller
      control={control}
      name={`sequenceApprovers.${index}.approvals` as const}
      defaultValue={1}
      render={({ field }) => (
        <>
          <Input
            {...field}
            type="number"
            min={1}
            className={inputClassName}
            isError={Boolean(errors.sequenceApprovers?.[index]?.approvals)}
            onChange={(val) => field.onChange(parseInt(val.target.value, 10))}
          />
          <FieldError errors={[errors.sequenceApprovers?.[index]?.approvals]} />
        </>
      )}
    />
  );

  return (
    <form
      onSubmit={handleSubmit(handleFormSubmit)}
      className="flex flex-1 flex-col gap-4 overflow-hidden"
    >
      <div className="flex thin-scrollbar flex-1 flex-col gap-4 overflow-y-auto p-4">
        {hasApproverOptionsError && (
          <Alert variant="danger">
            <CircleAlertIcon />
            <AlertTitle>{t("approvals-page.policies.approver-error-title")}</AlertTitle>
            <AlertDescription>
              <span>{t("approvals-page.policy.suggestions-desc")}</span>
              <Button
                size="xs"
                variant="danger"
                type="button"
                isPending={isRetryingApproverOptions}
                isDisabled={isRetryingApproverOptions}
                onClick={onRetryApproverOptions}
              >
                <RefreshCwIcon />
                {t("approvals-page.common.retry")}
              </Button>
            </AlertDescription>
          </Alert>
        )}
        <Controller
          control={control}
          name="policyType"
          defaultValue={PolicyType.ChangePolicy}
          render={({ field: { value, onChange }, fieldState: { error } }) => (
            <Field>
              <FieldLabel>
                {t("approvals-page.policy.type")}
                <Tooltip>
                  <TooltipTrigger asChild>
                    <InfoIcon />
                  </TooltipTrigger>
                  <TooltipContent className="max-w-sm">
                    {t("approvals-page.policy.type-tooltip")}
                  </TooltipContent>
                </Tooltip>
              </FieldLabel>
              <FieldContent>
                <Combobox
                  modal
                  isClearable={false}
                  aria-label={t("approvals-page.policy.type-aria")}
                  options={Object.values(PolicyType)}
                  value={value ?? null}
                  onValueChange={(policyType) => {
                    onChange(policyType);
                    resetField("secretPath");
                  }}
                  getOptionValue={(policyType) => policyType}
                  getOptionLabel={(policyType) =>
                    policyType === PolicyType.AccessPolicy
                      ? t("approvals-page.policies.access-policy")
                      : t("approvals-page.policies.change-policy")
                  }
                  placeholder={t("approvals-page.policy.select-type")}
                  searchPlaceholder={t("approvals-page.policy.search-types")}
                  searchAriaLabel={t("approvals-page.policy.search-types-aria")}
                  isDisabled={isEditMode}
                  isError={Boolean(error)}
                />
                <FieldError errors={[error]} />
              </FieldContent>
            </Field>
          )}
        />
        <Controller
          control={control}
          name="name"
          render={({ field, fieldState: { error } }) => (
            <Field>
              <FieldLabel>{t("approvals-page.policy.name")}</FieldLabel>
              <FieldContent>
                <Input
                  {...field}
                  value={field.value || ""}
                  placeholder={t("approvals-page.policy.name-placeholder")}
                  isError={Boolean(error)}
                  autoComplete="off"
                  name="policy-name"
                />
                <FieldError errors={[error]} />
              </FieldContent>
            </Field>
          )}
        />
        <Controller
          control={control}
          name="secretPath"
          defaultValue="/"
          render={({ field, fieldState: { error } }) => (
            <Field>
              <FieldLabel>
                {t("approvals-page.common.secret-path")}
                <Tooltip>
                  <TooltipTrigger asChild>
                    <InfoIcon />
                  </TooltipTrigger>
                  <TooltipContent className="max-w-sm">
                    {t("approvals-page.policy.path-tooltip")}
                  </TooltipContent>
                </Tooltip>
              </FieldLabel>
              <FieldContent>
                <SecretPathInput
                  name={field.name}
                  onBlur={field.onBlur}
                  value={field.value || ""}
                  onChange={field.onChange}
                  environment={formEnvironments?.[0]?.slug || ""}
                  isError={Boolean(error)}
                />
                <FieldError errors={[error]} />
              </FieldContent>
            </Field>
          )}
        />
        <Controller
          control={control}
          name="environments"
          render={({ field: { value, onChange }, fieldState: { error } }) => (
            <Field>
              <FieldLabel>{t("approvals-page.policy.environments-aria")}</FieldLabel>
              <FieldContent>
                <Combobox
                  multiple
                  modal
                  aria-label={t("approvals-page.policy.environments-aria")}
                  value={value}
                  onValueChange={onChange}
                  placeholder={t("approvals-page.policy.select-environments")}
                  searchPlaceholder={t("approvals-page.request.search-environments")}
                  searchAriaLabel={t("approvals-page.request.search-environments-aria")}
                  options={availableEnvironments}
                  getOptionValue={(option) => option.slug}
                  getOptionLabel={(option) => option.name}
                  isError={Boolean(error)}
                />
                <FieldError errors={[error]} />
              </FieldContent>
            </Field>
          )}
        />
        {isAccessPolicyType && (
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(12rem,100%),1fr))] items-start gap-3">
            <Controller
              control={control}
              name="maxTimePeriod"
              render={({ field, fieldState: { error } }) => (
                <Field className="flex-1">
                  <FieldLabel>
                    {t("approvals-page.policy.max-time")}
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <InfoIcon />
                      </TooltipTrigger>
                      <TooltipContent className="max-w-sm">
                        {t("approvals-page.policy.max-time-tooltip")}
                      </TooltipContent>
                    </Tooltip>
                  </FieldLabel>
                  <FieldContent>
                    <Input
                      {...field}
                      value={field.value || ""}
                      placeholder={t("approvals-page.policy.permanent-placeholder")}
                      isError={Boolean(error)}
                    />
                    <FieldError errors={[error]} />
                  </FieldContent>
                </Field>
              )}
            />
            <Controller
              control={control}
              name="requestExpirationTime"
              render={({ field, fieldState: { error } }) => (
                <Field className="flex-1">
                  <FieldLabel>
                    {t("approvals-page.policy.expiration")}
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <InfoIcon />
                      </TooltipTrigger>
                      <TooltipContent className="max-w-sm">
                        {t("approvals-page.policy.expiration-tooltip")}
                      </TooltipContent>
                    </Tooltip>
                  </FieldLabel>
                  <FieldContent>
                    <Input
                      {...field}
                      value={field.value || ""}
                      placeholder={t("approvals-page.policy.never-expires")}
                      isError={Boolean(error)}
                    />
                    <FieldError errors={[error]} />
                  </FieldContent>
                </Field>
              )}
            />
          </div>
        )}
        {!isAccessPolicyType && (
          <Controller
            control={control}
            name="approvals"
            defaultValue={1}
            render={({ field, fieldState: { error } }) => (
              <Field>
                <FieldLabel>{t("approvals-page.policy.min-approvals-required")}</FieldLabel>
                <FieldContent>
                  <Input
                    {...field}
                    type="number"
                    min={1}
                    isError={Boolean(error)}
                    onChange={(el) => field.onChange(parseInt(el.target.value, 10))}
                  />
                  <FieldError errors={[error]} />
                </FieldContent>
              </Field>
            )}
          />
        )}
        <div>
          <p className="text-sm font-medium text-foreground">
            {t("approvals-page.policy.approvers")}
          </p>
          <p className="text-xs text-muted">{t("approvals-page.policy.approvers-help")}</p>
        </div>
        {isAccessPolicyType ? (
          <>
            {sequenceApproversFieldArray.fields.length === 1 ? (
              <div className="flex items-start gap-3">
                <Field className="min-w-0 flex-1">
                  <FieldLabel>{t("approvals-page.policy.approvers")}</FieldLabel>
                  <FieldContent>
                    {renderApproverSelect(0)}
                    <FieldError
                      errors={[
                        errors.sequenceApprovers?.[0]?.user,
                        errors.sequenceApprovers?.[0]?.group
                      ]}
                    />
                  </FieldContent>
                </Field>
                <Field className="w-28">
                  <FieldLabel>{t("approvals-page.policy.min-approvals")}</FieldLabel>
                  <FieldContent>{renderMinApprovals(0, "h-9 w-full")}</FieldContent>
                </Field>
              </div>
            ) : (
              <ItemGroup className="max-h-[12rem] thin-scrollbar shrink-0 gap-0 overflow-y-auto rounded-lg border border-border bg-container">
                {sequenceApproversFieldArray.fields.map((el, index) => (
                  <Fragment key={el.id}>
                    {index > 0 && <ItemSeparator className="m-0" />}
                    <Item
                      onDragOver={(e) => handleDragOver(e, index)}
                      onDrop={handleDrop}
                      className={twMerge(
                        "rounded-none border-0",
                        dragOverItem === index && "bg-container-hover",
                        draggedItem === index && "opacity-50"
                      )}
                    >
                      <ItemMedia>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <IconButton
                              type="button"
                              draggable
                              aria-label={t("approvals-page.policy.reorder-step", {
                                step: index + 1
                              })}
                              variant="ghost-muted"
                              size="xs"
                              onDragStart={(e) => handleDragStart(e, index)}
                              onDragEnd={handleDragEnd}
                              onKeyDown={(event) => handleReorderKeyDown(event, index)}
                              className="cursor-move"
                            >
                              <GripVerticalIcon />
                            </IconButton>
                          </TooltipTrigger>
                          <TooltipContent>
                            {t("approvals-page.policy.reorder-tooltip")}
                          </TooltipContent>
                        </Tooltip>
                        <Badge variant="neutral">
                          {t("approvals-page.common.step", { number: index + 1 })}
                        </Badge>
                      </ItemMedia>
                      <ItemContent className="min-w-0">
                        {renderApproverSelect(index)}
                        <FieldError
                          errors={[
                            errors.sequenceApprovers?.[index]?.user,
                            errors.sequenceApprovers?.[index]?.group
                          ]}
                        />
                      </ItemContent>
                      <ItemActions>
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs text-muted">
                            {t("approvals-page.common.min")}
                          </span>
                          {renderMinApprovals(index, "h-8 w-14")}
                        </div>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <IconButton
                              aria-label={t("approvals-page.policy.remove-step")}
                              variant="ghost"
                              size="xs"
                              onClick={() => sequenceApproversFieldArray.remove(index)}
                              className="text-danger hover:text-danger"
                            >
                              <Trash2Icon />
                            </IconButton>
                          </TooltipTrigger>
                          <TooltipContent>
                            {t("approvals-page.policy.remove-step-tooltip")}
                          </TooltipContent>
                        </Tooltip>
                      </ItemActions>
                    </Item>
                  </Fragment>
                ))}
              </ItemGroup>
            )}
            <div>
              <Button
                size="xs"
                variant="outline"
                type="button"
                onClick={() =>
                  sequenceApproversFieldArray.append({
                    approvals: 1,
                    user: [],
                    group: []
                  })
                }
              >
                <PlusIcon />
                {t("approvals-page.policy.add-step")}
              </Button>
              <FieldError errors={[errors.sequenceApprovers]} />
            </div>
          </>
        ) : (
          <Field>
            <FieldLabel>{t("approvals-page.policy.approvers")}</FieldLabel>
            <FieldContent>
              <CreatableSelect<ApproverOptionData>
                isMulti
                aria-label={t("approvals-page.policy.approvers-aria")}
                placeholder={t("approvals-page.policy.select-approvers")}
                options={approverOptions}
                getOptionValue={getApproverOptionValue}
                getOptionLabel={(option) => getApproverOptionLabel(option, unknownApprover)}
                filterOption={filterApproverOption}
                formatOptionLabel={formatApproverOptionLabel(unknownApprover)}
                formatCreateLabel={(input) =>
                  t("approvals-page.policy.use-email", { email: input.trim() })
                }
                isValidNewOption={(input, value) =>
                  canAddMemberEmail(input, [
                    ...(value as MultiValue<ApproverOptionData>),
                    ...approverOptions
                  ])
                }
                isOptionDisabled={(option) =>
                  option.type === ApproverType.User && option.isOrgMembershipActive === false
                }
                value={selectedPolicyApprovers}
                onChange={(newValue) =>
                  updatePolicyApprovers([...(newValue as MultiValue<ApproverOptionData>)])
                }
                onCreateOption={(input) =>
                  updatePolicyApprovers([
                    ...selectedPolicyApprovers,
                    getManualMemberOption(input, ApproverType.User)
                  ])
                }
                noOptionsMessage={() => t("approvals-page.policy.exact-email")}
                isError={Boolean(errors.userApprovers || errors.groupApprovers)}
              />
              <FieldError errors={[errors.userApprovers, errors.groupApprovers]} />
            </FieldContent>
          </Field>
        )}
        <Controller
          control={control}
          name="allowedSelfApprovals"
          defaultValue
          render={({ field: { value, onChange } }) => (
            <Field orientation="horizontal">
              <FieldContent>
                <FieldTitle>{t("approvals-page.policy.self-approvals")}</FieldTitle>
                <FieldDescription>
                  {t("approvals-page.policy.self-approvals-desc")}
                </FieldDescription>
              </FieldContent>
              <Toggle
                id="self-approvals"
                aria-label={t("approvals-page.policy.self-approvals-aria")}
                variant="project"
                checked={value}
                onCheckedChange={onChange}
              />
            </Field>
          )}
        />
        {!isAccessPolicyType && (
          <Controller
            control={control}
            name="bypassForMachineIdentities"
            render={({ field: { value, onChange } }) => (
              <Field orientation="horizontal">
                <FieldContent>
                  <FieldTitle>{t("approvals-page.policy.bypass-machine")}</FieldTitle>
                  <FieldDescription>
                    {t("approvals-page.policy.bypass-machine-desc")}
                  </FieldDescription>
                </FieldContent>
                <Toggle
                  id="bypass-machine-identities"
                  aria-label={t("approvals-page.policy.bypass-machine-aria")}
                  variant="project"
                  checked={value}
                  onCheckedChange={onChange}
                />
              </Field>
            )}
          />
        )}
        <Controller
          control={control}
          name="enforcementLevel"
          defaultValue={EnforcementLevel.Hard}
          render={({ field: { value, onChange } }) => (
            <Field orientation="horizontal">
              <FieldContent>
                <FieldTitle>{t("approvals-page.policy.bypass")}</FieldTitle>
                <FieldDescription>{t("approvals-page.policy.bypass-desc")}</FieldDescription>
              </FieldContent>
              <Toggle
                id="bypass-approvals"
                aria-label={t("approvals-page.policy.bypass-aria")}
                variant="project"
                checked={value === EnforcementLevel.Soft}
                onCheckedChange={(v) => onChange(v ? EnforcementLevel.Soft : EnforcementLevel.Hard)}
              />
            </Field>
          )}
        />
        {enforcementLevel === EnforcementLevel.Soft && (
          <>
            <Field>
              <FieldLabel>{t("approvals-page.policy.bypassers")}</FieldLabel>
              <FieldContent>
                <CreatableSelect<ApproverOptionData>
                  isMulti
                  aria-label={t("approvals-page.policy.bypassers-aria")}
                  placeholder={t("approvals-page.policy.select-bypassers")}
                  options={bypasserOptions}
                  getOptionValue={getApproverOptionValue}
                  getOptionLabel={(option) => getApproverOptionLabel(option, unknownApprover)}
                  filterOption={filterApproverOption}
                  formatOptionLabel={formatApproverOptionLabel(unknownApprover)}
                  formatCreateLabel={(input) =>
                    t("approvals-page.policy.use-email", { email: input.trim() })
                  }
                  isValidNewOption={(input, value) =>
                    canAddMemberEmail(input, [
                      ...(value as MultiValue<ApproverOptionData>),
                      ...bypasserOptions
                    ])
                  }
                  isOptionDisabled={(option) =>
                    option.type === BypasserType.User && option.isOrgMembershipActive === false
                  }
                  value={selectedPolicyBypassers}
                  onChange={(newValue) =>
                    updatePolicyBypassers([...(newValue as MultiValue<ApproverOptionData>)])
                  }
                  onCreateOption={(input) =>
                    updatePolicyBypassers([
                      ...selectedPolicyBypassers,
                      getManualMemberOption(input, BypasserType.User)
                    ])
                  }
                  noOptionsMessage={() => t("approvals-page.policy.exact-email")}
                  isError={Boolean(errors.userBypassers || errors.groupBypassers)}
                />
                <FieldError errors={[errors.userBypassers, errors.groupBypassers]} />
              </FieldContent>
            </Field>

            {bypasserCount <= 0 && (
              <Alert variant="warning">
                <TriangleAlertIcon />
                <AlertDescription>{t("approvals-page.policy.bypass-anyone")}</AlertDescription>
              </Alert>
            )}
          </>
        )}
      </div>
      <SheetFooter className="border-t">
        <Button type="submit" variant="project" isPending={isSubmitting} isDisabled={isSubmitting}>
          {isEditMode ? t("approvals-page.policy.update") : t("approvals-page.policies.add")}
        </Button>
        <Button onClick={onRequestClose} variant="outline" type="button" isDisabled={isSubmitting}>
          {t("approvals-page.common.close")}
        </Button>
      </SheetFooter>
    </form>
  );
};

export const AccessPolicyForm = ({ isOpen, onToggle, editValues, ...props }: Props) => {
  const { t } = useTranslation();
  const isEditMode = Boolean(editValues);
  const [isDirty, setIsDirty] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const closeSheet = useCallback(() => {
    setIsDirty(false);
    setIsSubmitting(false);
    onToggle(false);
  }, [onToggle]);

  const { confirmDiscard, isDiscardDialogOpen, requestDiscard, setIsDiscardDialogOpen } =
    useDiscardChangesGuard({ isDirty, onDiscard: closeSheet });

  const handleSheetOpenChange = (open: boolean) => {
    if (!open) {
      if (!isSubmitting) requestDiscard();
      return;
    }

    onToggle(true);
  };

  return (
    <>
      <Sheet open={isOpen} onOpenChange={handleSheetOpenChange}>
        <SheetContent className="flex h-full flex-col gap-y-0 overflow-y-auto sm:max-w-xl">
          <SheetHeader className="border-b">
            <SheetTitle>
              {isEditMode ? t("approvals-page.policy.edit") : t("approvals-page.policies.add")}
            </SheetTitle>
          </SheetHeader>
          <Form
            {...props}
            onToggle={closeSheet}
            editValues={editValues}
            isEditMode={isEditMode}
            onDirtyChange={setIsDirty}
            onSubmittingChange={setIsSubmitting}
            onRequestClose={requestDiscard}
          />
        </SheetContent>
      </Sheet>
      <DiscardChangesAlertDialog
        open={isDiscardDialogOpen}
        onOpenChange={setIsDiscardDialogOpen}
        onDiscard={confirmDiscard}
        title={t("approvals-page.policy.discard-title")}
        description={t("approvals-page.policy.discard-desc")}
      />
    </>
  );
};
