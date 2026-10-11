/* eslint-disable jsx-a11y/label-has-associated-control */
import { useMemo, useState } from "react";
import { Controller, FormProvider, useFieldArray, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  CopyIcon,
  EllipsisVerticalIcon,
  InfoIcon,
  PencilIcon,
  PlusIcon,
  TrashIcon,
  TriangleAlertIcon
} from "lucide-react";

import { createNotification } from "@app/components/notifications";
import { GlobPatternTooltip, ProjectPermissionCan } from "@app/components/permissions";
import {
  Alert,
  AlertDescription,
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertTitle,
  Badge,
  Button,
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  FilterableSelect,
  IconButton,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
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
  Toggle,
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from "@app/components/v3";
import { useProject, useProjectPermission } from "@app/context";
import {
  ProjectPermissionSecretValidationRuleActions,
  ProjectPermissionSub
} from "@app/context/ProjectPermissionContext/types";
import {
  SecretValidationRuleType,
  useCreateSecretValidationRule,
  useDeleteSecretValidationRule,
  useListSecretValidationRules,
  useUpdateSecretValidationRule
} from "@app/hooks/api/secretValidationRules";

import { ConstraintCard } from "./ConstraintCard";
import {
  buildRuleFormSchema,
  ConstraintTarget,
  ConstraintType,
  DEFAULT_PREVENT_VALUE_REUSE_VERSIONS,
  DYNAMIC_SECRET_RULE_DISALLOWED_CONSTRAINTS,
  DynamicSecretRuleProvider,
  flattenConstraints,
  getConstraintOptions,
  getDynamicSecretProviderOptions,
  getRuleTypeLabels,
  getSecretRotationProviderOptions,
  groupConstraintsByTarget,
  RuleType,
  SECRET_ROTATION_RULE_DISALLOWED_CONSTRAINTS,
  SecretRotationRuleProvider,
  TProviderOption,
  TRuleForm
} from "./SecretValidationRulesSection.utils";

const ProviderMultiSelect = <T extends string>({
  label,
  options,
  control,
  error
}: {
  label: string;
  options: TProviderOption<T>[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  control: any;
  error?: string;
}) => {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-1">
      <label className="text-xs font-medium text-muted">{label}</label>
      <Controller
        control={control}
        name="enforcement.providers"
        render={({ field }) => {
          const selected = options.filter((opt) =>
            (field.value as T[] | undefined)?.includes(opt.value)
          );
          return (
            <FilterableSelect
              isMulti
              placeholder={t("settings-tabs.rules.select-providers")}
              value={selected}
              onChange={(next) => {
                const arr = (next as TProviderOption<T>[] | null) ?? [];
                field.onChange(arr.map((o) => o.value));
              }}
              options={options}
              getOptionValue={(o) => (o as TProviderOption<T>).value}
              getOptionLabel={(o) => (o as TProviderOption<T>).label}
              isError={Boolean(error)}
            />
          );
        }}
      />
      {error && <p className="mt-1 text-xs text-danger">{error}</p>}
    </div>
  );
};

const RuleFormContent = ({
  defaultValues,
  isEditing,
  initialIsActive = true,
  environments,
  onClose,
  onSubmit
}: {
  defaultValues?: Partial<TRuleForm>;
  isEditing: boolean;
  initialIsActive?: boolean;
  environments: { slug: string; name: string }[];
  onClose: () => void;
  onSubmit: (data: TRuleForm, isActive?: boolean) => void;
}) => {
  const [isActive, setIsActive] = useState(initialIsActive);

  const { t } = useTranslation();
  const ruleFormSchema = useMemo(() => buildRuleFormSchema(t), [t]);
  const constraintOptions = useMemo(() => getConstraintOptions(t), [t]);
  const ruleTypeLabels = useMemo(() => getRuleTypeLabels(t), [t]);
  const dynamicProviderOptions = useMemo(() => getDynamicSecretProviderOptions(t), [t]);
  const rotationProviderOptions = useMemo(() => getSecretRotationProviderOptions(t), [t]);
  const form = useForm<TRuleForm>({
    resolver: zodResolver(ruleFormSchema),
    defaultValues: defaultValues || {
      name: "",
      description: "",
      environment: null,
      folderPath: "/**",
      enforcement: {
        type: RuleType.StaticSecrets,
        constraints: []
      }
    }
  });

  const {
    handleSubmit,
    control,
    formState: { errors }
  } = form;

  const { fields, append, remove, replace } = useFieldArray({
    control,
    name: "enforcement.constraints"
  });

  const watchedConstraints = form.watch("enforcement.constraints");
  const watchedRuleType = form.watch("enforcement.type");
  const isGeneratedCredentialRule =
    watchedRuleType === RuleType.DynamicSecrets || watchedRuleType === RuleType.SecretRotations;
  const disallowedConstraintTypes = (() => {
    if (watchedRuleType === RuleType.DynamicSecrets)
      return DYNAMIC_SECRET_RULE_DISALLOWED_CONSTRAINTS;
    if (watchedRuleType === RuleType.SecretRotations)
      return SECRET_ROTATION_RULE_DISALLOWED_CONSTRAINTS;
    return [] as ConstraintType[];
  })();
  const usedConstraintPairs = new Set(watchedConstraints?.map((c) => `${c.type}:${c.appliesTo}`));
  // Regex generation uses RandExp on the produced string and cannot honor
  // separate min/max length constraints — the regex pattern dictates the
  // output length. Warn when both are configured.
  const hasRegexLengthConflict = (() => {
    const hasRegex = watchedConstraints?.some((c) => c.type === ConstraintType.RegexPattern);
    const hasLength = watchedConstraints?.some(
      (c) => c.type === ConstraintType.MinLength || c.type === ConstraintType.MaxLength
    );
    return Boolean(hasRegex && hasLength);
  })();

  // Oracle 12c and older limits passwords to 30 characters. Show a heads-up
  // when OracleDB is selected and a constraint actually exceeds that limit:
  // min/max length > 30, or any regex (whose output length can't be checked
  // statically).
  const ORACLE_12C_MAX_PASSWORD_LENGTH = 30;
  const watchedEnforcement = form.watch("enforcement");
  const showOracleLengthWarning = (() => {
    if (watchedEnforcement.type !== RuleType.SecretRotations) return false;
    if (!watchedEnforcement.providers.includes(SecretRotationRuleProvider.OracleDBCredentials))
      return false;
    return watchedConstraints?.some((c) => {
      if (c.type === ConstraintType.RegexPattern) return true;
      if (c.type === ConstraintType.MinLength || c.type === ConstraintType.MaxLength) {
        return Number(c.value) > ORACLE_12C_MAX_PASSWORD_LENGTH;
      }
      return false;
    });
  })();
  const availableConstraintOptions = constraintOptions.filter((opt) => {
    if (disallowedConstraintTypes.includes(opt.type)) return false;
    const targets = isGeneratedCredentialRule
      ? [ConstraintTarget.GeneratedPassword]
      : opt.allowedTargets || [ConstraintTarget.SecretKey, ConstraintTarget.SecretValue];
    return targets.some((target) => !usedConstraintPairs.has(`${opt.type}:${target}`));
  });

  return (
    <FormProvider {...form}>
      <form
        onSubmit={handleSubmit((data) => onSubmit(data, isEditing ? isActive : undefined))}
        className="flex h-full flex-col"
      >
        {isEditing && (
          <div className="flex items-center justify-between border-b border-border px-6 py-3">
            <span className="text-xs text-muted">
              {t(isActive ? "settings-tabs.rules.enabled" : "settings-tabs.rules.disabled")}
            </span>
            <Toggle checked={isActive} onCheckedChange={setIsActive} variant="project" />
          </div>
        )}
        <div
          className={`flex-1 space-y-6 p-6 transition-opacity ${!isActive ? "pointer-events-none opacity-40" : ""}`}
        >
          {/* Name & Description */}
          <div className="space-y-4">
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-muted">
                {t("settings-tabs.rules.name")}
              </label>
              <Controller
                control={control}
                name="name"
                render={({ field }) => (
                  <Input
                    {...field}
                    placeholder={t("settings-tabs.rules.name-placeholder")}
                    isError={Boolean(errors.name)}
                    autoComplete="off"
                    name="validation-rule-name"
                  />
                )}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-muted">
                {t("settings-tabs.rules.description-label")}
              </label>
              <Controller
                control={control}
                name="description"
                render={({ field }) => (
                  <Input
                    {...field}
                    value={field.value ?? ""}
                    placeholder={t("settings-tabs.rules.description-placeholder")}
                  />
                )}
              />
            </div>
          </div>

          {/* Rule Type */}
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-muted">
              {t("settings-tabs.rules.rule-type")}
            </label>
            <Controller
              control={control}
              name="enforcement.type"
              render={({ field: { value, onChange } }) => (
                <Select
                  value={value}
                  onValueChange={(next) => {
                    onChange(next);
                    replace([]);
                    if (next !== RuleType.StaticSecrets) {
                      form.setValue("enforcement.providers" as never, [] as never, {
                        shouldDirty: true,
                        shouldValidate: false
                      });
                    }
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    {(Object.values(RuleType) as RuleType[]).map((ruleType) => (
                      <SelectItem key={ruleType} value={ruleType}>
                        {ruleTypeLabels[ruleType]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </div>

          {/* Providers */}
          {watchedRuleType === RuleType.DynamicSecrets && (
            <ProviderMultiSelect<DynamicSecretRuleProvider>
              label={t("settings-tabs.rules.dynamic-providers")}
              options={dynamicProviderOptions}
              control={control}
              error={
                // discriminated form types: providers only exists on this arm
                (errors.enforcement as { providers?: { message?: string } } | undefined)?.providers
                  ?.message
              }
            />
          )}
          {watchedRuleType === RuleType.SecretRotations && (
            <ProviderMultiSelect<SecretRotationRuleProvider>
              label={t("settings-tabs.rules.rotation-providers")}
              options={rotationProviderOptions}
              control={control}
              error={
                (errors.enforcement as { providers?: { message?: string } } | undefined)?.providers
                  ?.message
              }
            />
          )}

          {/* Scope */}
          <div>
            <h4 className="mb-3 text-sm font-medium text-foreground">
              {t("settings-tabs.rules.scope")}
            </h4>
            <div className="space-y-4">
              <div className="flex flex-col gap-1">
                <label className="text-xs font-medium text-muted">
                  {t("settings-tabs.rules.environment")}
                </label>
                <Controller
                  control={control}
                  name="environment"
                  render={({ field: { value, onChange } }) => (
                    <Select
                      value={value ?? "all"}
                      onValueChange={(val) => onChange(val === "all" ? null : val)}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder={t("settings-tabs.rules.all-environments")} />
                      </SelectTrigger>
                      <SelectContent position="popper">
                        <SelectItem value="all">
                          {t("settings-tabs.rules.all-environments")}
                        </SelectItem>
                        {environments.map((env) => (
                          <SelectItem key={env.slug} value={env.slug}>
                            {env.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-medium text-muted">
                  <div className="flex items-center gap-2">
                    <p>{t("settings-tabs.rules.folder-path")}</p>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <InfoIcon className="size-4 text-muted" />
                      </TooltipTrigger>
                      <TooltipContent className="max-w-xs text-wrap">
                        <GlobPatternTooltip />
                      </TooltipContent>
                    </Tooltip>
                  </div>
                </label>
                <Controller
                  control={control}
                  name="folderPath"
                  render={({ field, fieldState: { error } }) => (
                    <div>
                      <Input {...field} placeholder="/**" isError={Boolean(error)} />
                      {error?.message && (
                        <p className="mt-1 text-xs text-danger">{error.message}</p>
                      )}
                    </div>
                  )}
                />
              </div>
            </div>
          </div>

          {hasRegexLengthConflict && (
            <Alert variant="warning">
              <TriangleAlertIcon />
              <AlertTitle>{t("settings-tabs.rules.regex-precedence-title")}</AlertTitle>
              <AlertDescription>{t("settings-tabs.rules.regex-precedence-desc")}</AlertDescription>
            </Alert>
          )}

          {showOracleLengthWarning && (
            <Alert variant="warning">
              <TriangleAlertIcon />
              <AlertTitle>{t("settings-tabs.rules.oracle-title")}</AlertTitle>
              <AlertDescription>{t("settings-tabs.rules.oracle-desc")}</AlertDescription>
            </Alert>
          )}

          {/* Constraints */}
          <div>
            <div className="mb-3 flex items-center justify-between">
              <h4 className="text-sm font-medium text-foreground">
                {t("settings-tabs.rules.constraints")}
              </h4>
              {availableConstraintOptions.length > 0 && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button type="button" variant="outline" size="xs">
                      <PlusIcon className="size-4" />
                      {t("settings-tabs.rules.add-constraint")}
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    {availableConstraintOptions.map((opt) => {
                      const targets = isGeneratedCredentialRule
                        ? [ConstraintTarget.GeneratedPassword]
                        : opt.allowedTargets || [
                            ConstraintTarget.SecretValue,
                            ConstraintTarget.SecretKey
                          ];
                      const defaultTarget =
                        targets.find(
                          (target) => !usedConstraintPairs.has(`${opt.type}:${target}`)
                        ) ?? targets[0];

                      return (
                        <DropdownMenuItem
                          key={opt.type}
                          onClick={() =>
                            append({
                              type: opt.type,
                              appliesTo: defaultTarget,
                              ...(opt.type === ConstraintType.PreventValueReuse
                                ? {
                                    value: String(DEFAULT_PREVENT_VALUE_REUSE_VERSIONS),
                                    checkPreviousVersions: true,
                                    checkOtherSecretsInScope: false
                                  }
                                : { value: "" })
                            })
                          }
                        >
                          <opt.icon className="mr-2 size-4" />
                          <div>
                            <div className="text-sm">{opt.label}</div>
                            <div className="text-xs text-muted">{opt.description}</div>
                          </div>
                        </DropdownMenuItem>
                      );
                    })}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>

            {fields.length === 0 && (
              <div className="rounded-md border border-dashed border-border py-8 text-center">
                <p className="text-sm text-muted">{t("settings-tabs.rules.no-constraints")}</p>
                {(errors.enforcement?.constraints?.root?.message ||
                  errors.enforcement?.constraints?.message) && (
                  <p className="mt-1 text-xs text-danger">
                    {errors.enforcement?.constraints?.root?.message ||
                      errors.enforcement?.constraints?.message}
                  </p>
                )}
              </div>
            )}

            <div className="space-y-3">
              {fields.map((field, idx) => (
                <ConstraintCard key={field.id} index={idx} onRemove={() => remove(idx)} />
              ))}
            </div>

            {fields.length > 0 &&
              (errors.enforcement?.constraints?.root?.message ||
                errors.enforcement?.constraints?.message) && (
                <p className="mt-1 text-xs text-danger">
                  {errors.enforcement?.constraints?.root?.message ||
                    errors.enforcement?.constraints?.message}
                </p>
              )}
          </div>
        </div>

        {/* Footer */}
        <SheetFooter className="border-t">
          <Button variant="project" type="submit">
            {t(isEditing ? "settings-tabs.rules.save-changes" : "settings-tabs.rules.create-rule")}
          </Button>
          <Button type="button" variant="ghost" onClick={onClose}>
            {t("settings-tabs.encryption.cancel")}
          </Button>
        </SheetFooter>
      </form>
    </FormProvider>
  );
};

type SheetState =
  | { open: false }
  | { open: true; mode: "create" }
  | { open: true; mode: "edit"; ruleId: string };

export const SecretValidationRulesSection = () => {
  const { t } = useTranslation();
  const ruleTypeLabels = useMemo(() => getRuleTypeLabels(t), [t]);
  const { currentProject } = useProject();
  const { permission } = useProjectPermission();

  const canReadRules = permission.can(
    ProjectPermissionSecretValidationRuleActions.Read,
    ProjectPermissionSub.SecretValidationRules
  );

  const [sheetState, setSheetState] = useState<SheetState>({ open: false });
  const [deleteRuleId, setDeleteRuleId] = useState<string | null>(null);
  const [deleteConfirmation, setDeleteConfirmation] = useState("");

  const { data: rules = [], isLoading } = useListSecretValidationRules(
    { projectId: currentProject.id },
    { enabled: canReadRules }
  );

  const createRule = useCreateSecretValidationRule();
  const updateRule = useUpdateSecretValidationRule();
  const deleteRule = useDeleteSecretValidationRule();

  const ruleToDelete = rules.find((rule) => rule.id === deleteRuleId);

  const handleDelete = async () => {
    if (!ruleToDelete) return;
    await deleteRule
      .mutateAsync({
        projectId: currentProject.id,
        ruleId: ruleToDelete.id,
        type: ruleToDelete.type
      })
      .finally(() => setDeleteRuleId(null));
  };

  const handleClose = () => setSheetState({ open: false });

  const handleSubmit = async (data: TRuleForm, isActive?: boolean) => {
    // The editor keeps constraints in a list; the API groups them by what they apply to.
    const { type } = data.enforcement;
    const grouped = groupConstraintsByTarget(data.enforcement.constraints);
    const isStaticRule = type === RuleType.StaticSecrets;

    const generatedConfig = {
      providers: "providers" in data.enforcement ? data.enforcement.providers : [],
      passwordConstraints: grouped[ConstraintTarget.GeneratedPassword] ?? {}
    };

    const scope = {
      projectId: currentProject.id,
      type,
      name: data.name,
      description: data.description,
      secretPath: data.folderPath
    };

    if (sheetState.open && sheetState.mode === "edit") {
      await updateRule.mutateAsync({
        ...scope,
        ruleId: sheetState.ruleId,
        isActive,
        environment: data.environment,
        // A target with no constraints left is sent as null, so removing its last card clears it on
        // the rule rather than reading as "leave it alone".
        ...(isStaticRule
          ? {
              keyConstraints: grouped[ConstraintTarget.SecretKey] ?? null,
              valueConstraints: grouped[ConstraintTarget.SecretValue] ?? null
            }
          : generatedConfig)
      });
      createNotification({ text: t("settings-tabs.rules.updated"), type: "success" });
    } else {
      await createRule.mutateAsync({
        ...scope,
        environment: data.environment ?? undefined,
        ...(isStaticRule
          ? {
              keyConstraints: grouped[ConstraintTarget.SecretKey],
              valueConstraints: grouped[ConstraintTarget.SecretValue]
            }
          : generatedConfig)
      });
      createNotification({ text: t("settings-tabs.rules.created"), type: "success" });
    }
    handleClose();
  };

  const editingRule =
    sheetState.open && sheetState.mode === "edit"
      ? rules.find((r) => r.id === sheetState.ruleId)
      : undefined;

  const editingDefaults: Partial<TRuleForm> | undefined = editingRule
    ? ({
        name: editingRule.name,
        description: editingRule.description ?? undefined,
        environment: editingRule.environment?.slug ?? null,
        folderPath: editingRule.secretPath,
        enforcement: {
          type: editingRule.type,
          constraints:
            editingRule.type === SecretValidationRuleType.StaticSecrets
              ? [
                  ...flattenConstraints(editingRule.keyConstraints, ConstraintTarget.SecretKey),
                  ...flattenConstraints(editingRule.valueConstraints, ConstraintTarget.SecretValue)
                ]
              : flattenConstraints(
                  editingRule.passwordConstraints,
                  ConstraintTarget.GeneratedPassword
                ),
          ...("providers" in editingRule && { providers: editingRule.providers })
        }
      } as Partial<TRuleForm>)
    : undefined;

  const isEditing = sheetState.open && sheetState.mode === "edit";

  if (!canReadRules) return null;

  return (
    <Card className="mb-6">
      <CardHeader>
        <CardTitle>{t("settings-tabs.rules.title")}</CardTitle>
        <CardDescription>{t("settings-tabs.rules.description")}</CardDescription>
        <CardAction>
          <ProjectPermissionCan
            I={ProjectPermissionSecretValidationRuleActions.Create}
            a={ProjectPermissionSub.SecretValidationRules}
          >
            {(isAllowed) => (
              <Tooltip>
                <TooltipTrigger asChild>
                  <span>
                    <Button
                      isDisabled={!isAllowed}
                      variant="project"
                      size="sm"
                      onClick={() => setSheetState({ open: true, mode: "create" })}
                    >
                      <PlusIcon className="size-4" />
                      {t("settings-tabs.rules.create-rule")}
                    </Button>
                  </span>
                </TooltipTrigger>
                <TooltipContent side="top" hidden={isAllowed}>
                  <p>{t("settings-tabs.rules.access-restricted")}</p>
                </TooltipContent>
              </Tooltip>
            )}
          </ProjectPermissionCan>
        </CardAction>
      </CardHeader>
      <CardContent>
        {isLoading && (
          <div className="flex items-center justify-center py-12">
            <p className="text-sm text-muted">{t("settings-tabs.rules.loading")}</p>
          </div>
        )}
        {!isLoading && rules.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyTitle>{t("settings-tabs.rules.empty-title")}</EmptyTitle>
              <EmptyDescription>{t("settings-tabs.rules.empty-desc")}</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <ProjectPermissionCan
                I={ProjectPermissionSecretValidationRuleActions.Create}
                a={ProjectPermissionSub.SecretValidationRules}
              >
                {(isAllowed) => (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span>
                        <Button
                          variant="outline"
                          size="xs"
                          isDisabled={!isAllowed}
                          onClick={() => setSheetState({ open: true, mode: "create" })}
                        >
                          <PlusIcon className="size-4" />
                          {t("settings-tabs.rules.create-rule")}
                        </Button>
                      </span>
                    </TooltipTrigger>
                    <TooltipContent side="top" hidden={isAllowed}>
                      <p>{t("settings-tabs.rules.access-restricted")}</p>
                    </TooltipContent>
                  </Tooltip>
                )}
              </ProjectPermissionCan>
            </EmptyContent>
          </Empty>
        ) : (
          !isLoading && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("settings-tabs.rules.name")}</TableHead>
                  <TableHead>{t("settings-tabs.rules.col-type")}</TableHead>
                  <TableHead>{t("settings-tabs.rules.col-scope")}</TableHead>
                  <TableHead>{t("settings-tabs.rules.col-status")}</TableHead>
                  <TableHead variant="action" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {rules.map((rule) => (
                  <TableRow key={rule.id}>
                    <TableCell className="py-3">
                      <div className="flex items-center">
                        <span className="text-sm font-medium text-foreground">{rule.name}</span>
                        {rule.description && (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <InfoIcon className="ml-1.5 size-3.5 text-muted" />
                            </TooltipTrigger>
                            <TooltipContent>{rule.description}</TooltipContent>
                          </Tooltip>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="py-3">
                      <Badge variant="neutral">{ruleTypeLabels[rule.type]}</Badge>
                    </TableCell>
                    <TableCell className="py-3">
                      <div className="flex items-center gap-1.5">
                        <Badge variant="neutral">
                          {rule.environment?.name ?? t("settings-tabs.rules.all-environments")}
                        </Badge>
                        <Badge variant="neutral">{rule.secretPath}</Badge>
                      </div>
                    </TableCell>
                    <TableCell className="py-3">
                      <Badge variant={rule.isActive ? "success" : "neutral"}>
                        {t(
                          rule.isActive
                            ? "settings-tabs.rules.active"
                            : "settings-tabs.rules.inactive"
                        )}
                      </Badge>
                    </TableCell>
                    <TableCell variant="action" className="py-3">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <IconButton
                            aria-label={t("settings-tabs.rules.actions")}
                            variant="ghost"
                            size="xs"
                          >
                            <EllipsisVerticalIcon className="size-4" />
                          </IconButton>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            onClick={() => {
                              navigator.clipboard.writeText(rule.id);
                              createNotification({
                                text: t("settings-tabs.rules.copied"),
                                type: "success"
                              });
                            }}
                          >
                            <CopyIcon className="mr-2 size-4" />
                            {t("settings-tabs.rules.copy-id")}
                          </DropdownMenuItem>
                          <ProjectPermissionCan
                            I={ProjectPermissionSecretValidationRuleActions.Edit}
                            a={ProjectPermissionSub.SecretValidationRules}
                          >
                            {(isAllowed) => (
                              <DropdownMenuItem
                                isDisabled={!isAllowed}
                                onClick={() =>
                                  setSheetState({ open: true, mode: "edit", ruleId: rule.id })
                                }
                              >
                                <PencilIcon className="mr-2 size-4" />
                                {t("settings-tabs.rules.edit")}
                              </DropdownMenuItem>
                            )}
                          </ProjectPermissionCan>
                          <ProjectPermissionCan
                            I={ProjectPermissionSecretValidationRuleActions.Delete}
                            a={ProjectPermissionSub.SecretValidationRules}
                          >
                            {(isAllowed) => (
                              <DropdownMenuItem
                                variant="danger"
                                isDisabled={!isAllowed}
                                onClick={() => setDeleteRuleId(rule.id)}
                              >
                                <TrashIcon className="mr-2 size-4" />
                                {t("settings-tabs.rules.delete")}
                              </DropdownMenuItem>
                            )}
                          </ProjectPermissionCan>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )
        )}
      </CardContent>

      <AlertDialog
        open={deleteRuleId !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteRuleId(null);
            setDeleteConfirmation("");
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("settings-tabs.rules.delete-title")}</AlertDialogTitle>
            <AlertDialogDescription>{t("settings-tabs.rules.delete-desc")}</AlertDialogDescription>
          </AlertDialogHeader>
          <div className="w-full pb-4">
            <p className="mb-2 text-sm text-muted">
              {t("settings-tabs.rules.delete-confirm", { name: ruleToDelete?.name ?? "" })}
            </p>
            <Input
              value={deleteConfirmation}
              onChange={(e) => setDeleteConfirmation(e.target.value)}
              placeholder={ruleToDelete?.name}
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("settings-tabs.encryption.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              variant="danger"
              onClick={handleDelete}
              disabled={deleteConfirmation !== ruleToDelete?.name}
            >
              {t("settings-tabs.rules.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Sheet open={sheetState.open} onOpenChange={(open) => !open && handleClose()}>
        <SheetContent className="flex h-full flex-col gap-y-0 overflow-y-auto sm:max-w-lg">
          <SheetHeader className="border-b">
            <SheetTitle>
              {t(isEditing ? "settings-tabs.rules.edit-rule" : "settings-tabs.rules.create-rule")}
            </SheetTitle>
            <SheetDescription>
              {t(
                isEditing
                  ? "settings-tabs.rules.edit-rule-desc"
                  : "settings-tabs.rules.create-rule-desc"
              )}
            </SheetDescription>
          </SheetHeader>
          {sheetState.open && (
            <RuleFormContent
              key={isEditing ? editingRule?.id : "create"}
              defaultValues={editingDefaults}
              isEditing={isEditing}
              initialIsActive={editingRule?.isActive ?? true}
              environments={currentProject.environments}
              onClose={handleClose}
              onSubmit={handleSubmit}
            />
          )}
        </SheetContent>
      </Sheet>
    </Card>
  );
};
