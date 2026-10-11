import { useEffect, useMemo, useState } from "react";
import {
  Controller,
  useFieldArray,
  useForm,
  UseFormReturn,
  useFormState,
  useWatch
} from "react-hook-form";
import { useTranslation } from "react-i18next";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  BanIcon,
  ChevronDownIcon,
  ClockIcon,
  EyeIcon,
  FingerprintIcon,
  FolderIcon,
  HexagonIcon,
  ImportIcon,
  KeyIcon,
  KeyRoundIcon,
  type LucideIcon,
  PencilIcon,
  PlusIcon,
  RefreshCwIcon,
  RotateCcwIcon,
  TimerIcon,
  Trash2Icon,
  XIcon
} from "lucide-react";
import ms from "ms";
import { z } from "zod";

import { createNotification } from "@app/components/notifications";
import {
  Button,
  Checkbox,
  Combobox,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DurationInput,
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  IconButton,
  Label,
  Popover,
  PopoverContent,
  PopoverTrigger,
  SheetFooter,
  TextArea,
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from "@app/components/v3";
import { cn } from "@app/components/v3/utils";
import {
  ProjectPermissionActions,
  ProjectPermissionDynamicSecretActions,
  ProjectPermissionSub,
  useProject,
  useSubscription
} from "@app/context";
import {
  ProjectPermissionHoneyTokenActions,
  ProjectPermissionSecretRotationActions
} from "@app/context/ProjectPermissionContext/types";
import { useCreateAccessRequest } from "@app/hooks/api";
import { TAccessApprovalPolicy } from "@app/hooks/api/types";

import { getAccessDurationLabel, parseAccessDurationMs } from "../AccessApprovalRequest.utils";

type TResourceAction = {
  value: string;
  label: string;
  description: string;
  Icon: LucideIcon;
};

type TResourceConfig = {
  subject: ProjectPermissionSub;
  label: string;
  Icon: LucideIcon;
  // Tailwind extracts classes statically, so every tint must be a full literal string
  iconTileClassName: string;
  actions: TResourceAction[];
};

type TTranslate = (key: string, options?: Record<string, unknown>) => string;

const buildResourceConfigs = (t: TTranslate): TResourceConfig[] => [
  {
    subject: ProjectPermissionSub.Secrets,
    label: t("approvals-page.request.resource-secrets"),
    Icon: KeyIcon,
    iconTileClassName: "border-accent/10 bg-accent/15 text-accent",
    actions: [
      {
        value: ProjectPermissionActions.Read,
        label: t("approvals-page.request.action-view"),
        description: t("approvals-page.request.desc-secrets-view"),
        Icon: EyeIcon
      },
      {
        value: ProjectPermissionActions.Create,
        label: t("approvals-page.request.action-create"),
        description: t("approvals-page.request.desc-secrets-create"),
        Icon: PlusIcon
      },
      {
        value: ProjectPermissionActions.Edit,
        label: t("approvals-page.request.action-modify"),
        description: t("approvals-page.request.desc-secrets-modify"),
        Icon: PencilIcon
      },
      {
        value: ProjectPermissionActions.Delete,
        label: t("approvals-page.request.action-delete"),
        description: t("approvals-page.request.desc-secrets-delete"),
        Icon: Trash2Icon
      }
    ]
  },
  {
    subject: ProjectPermissionSub.SecretFolders,
    label: t("approvals-page.request.resource-folders"),
    Icon: FolderIcon,
    iconTileClassName: "border-folder/10 bg-folder/15 text-folder",
    actions: [
      {
        value: ProjectPermissionActions.Create,
        label: t("approvals-page.request.action-create"),
        description: t("approvals-page.request.desc-folders-create"),
        Icon: PlusIcon
      },
      {
        value: ProjectPermissionActions.Edit,
        label: t("approvals-page.request.action-modify"),
        description: t("approvals-page.request.desc-folders-modify"),
        Icon: PencilIcon
      },
      {
        value: ProjectPermissionActions.Delete,
        label: t("approvals-page.request.action-delete"),
        description: t("approvals-page.request.desc-folders-delete"),
        Icon: Trash2Icon
      }
    ]
  },
  {
    subject: ProjectPermissionSub.DynamicSecrets,
    label: t("approvals-page.request.resource-dynamic-secrets"),
    Icon: FingerprintIcon,
    iconTileClassName: "border-dynamic-secret/10 bg-dynamic-secret/15 text-dynamic-secret",
    actions: [
      {
        value: ProjectPermissionDynamicSecretActions.ReadRootCredential,
        label: t("approvals-page.request.action-view"),
        description: t("approvals-page.request.desc-dynamic-view"),
        Icon: EyeIcon
      },
      {
        value: ProjectPermissionDynamicSecretActions.CreateRootCredential,
        label: t("approvals-page.request.action-create"),
        description: t("approvals-page.request.desc-dynamic-create"),
        Icon: PlusIcon
      },
      {
        value: ProjectPermissionDynamicSecretActions.EditRootCredential,
        label: t("approvals-page.request.action-modify"),
        description: t("approvals-page.request.desc-dynamic-modify"),
        Icon: PencilIcon
      },
      {
        value: ProjectPermissionDynamicSecretActions.DeleteRootCredential,
        label: t("approvals-page.request.action-delete"),
        description: t("approvals-page.request.desc-dynamic-delete"),
        Icon: Trash2Icon
      },
      {
        value: ProjectPermissionDynamicSecretActions.Lease,
        label: t("approvals-page.request.action-lease"),
        description: t("approvals-page.request.desc-dynamic-lease"),
        Icon: TimerIcon
      }
    ]
  },
  {
    subject: ProjectPermissionSub.SecretRotation,
    label: t("approvals-page.request.resource-secret-rotation"),
    Icon: RefreshCwIcon,
    iconTileClassName: "border-secret-rotation/10 bg-secret-rotation/15 text-secret-rotation",
    actions: [
      {
        value: ProjectPermissionSecretRotationActions.Read,
        label: t("approvals-page.request.action-view"),
        description: t("approvals-page.request.desc-rotation-view"),
        Icon: EyeIcon
      },
      {
        value: ProjectPermissionSecretRotationActions.ReadGeneratedCredentials,
        label: t("approvals-page.request.action-read-credentials"),
        description: t("approvals-page.request.desc-rotation-credentials"),
        Icon: KeyRoundIcon
      },
      {
        value: ProjectPermissionSecretRotationActions.Create,
        label: t("approvals-page.request.action-create"),
        description: t("approvals-page.request.desc-rotation-create"),
        Icon: PlusIcon
      },
      {
        value: ProjectPermissionSecretRotationActions.Edit,
        label: t("approvals-page.request.action-modify"),
        description: t("approvals-page.request.desc-rotation-modify"),
        Icon: PencilIcon
      },
      {
        value: ProjectPermissionSecretRotationActions.Delete,
        label: t("approvals-page.request.action-delete"),
        description: t("approvals-page.request.desc-rotation-delete"),
        Icon: Trash2Icon
      },
      {
        value: ProjectPermissionSecretRotationActions.RotateSecrets,
        label: t("approvals-page.request.action-rotate"),
        description: t("approvals-page.request.desc-rotation-rotate"),
        Icon: RefreshCwIcon
      }
    ]
  },
  {
    subject: ProjectPermissionSub.SecretImports,
    label: t("approvals-page.request.resource-secret-imports"),
    Icon: ImportIcon,
    iconTileClassName: "border-import/10 bg-import/15 text-import",
    actions: [
      {
        value: ProjectPermissionActions.Read,
        label: t("approvals-page.request.action-view"),
        description: t("approvals-page.request.desc-imports-view"),
        Icon: EyeIcon
      },
      {
        value: ProjectPermissionActions.Create,
        label: t("approvals-page.request.action-create"),
        description: t("approvals-page.request.desc-imports-create"),
        Icon: PlusIcon
      },
      {
        value: ProjectPermissionActions.Edit,
        label: t("approvals-page.request.action-modify"),
        description: t("approvals-page.request.desc-imports-modify"),
        Icon: PencilIcon
      },
      {
        value: ProjectPermissionActions.Delete,
        label: t("approvals-page.request.action-delete"),
        description: t("approvals-page.request.desc-imports-delete"),
        Icon: Trash2Icon
      }
    ]
  },
  {
    subject: ProjectPermissionSub.HoneyTokens,
    label: t("approvals-page.request.resource-honey-tokens"),
    Icon: HexagonIcon,
    iconTileClassName: "border-warning/10 bg-warning/15 text-warning",
    actions: [
      {
        value: ProjectPermissionHoneyTokenActions.Read,
        label: t("approvals-page.request.action-view"),
        description: t("approvals-page.request.desc-honey-view"),
        Icon: EyeIcon
      },
      {
        value: ProjectPermissionHoneyTokenActions.ReadCredentials,
        label: t("approvals-page.request.action-read-credentials"),
        description: t("approvals-page.request.desc-honey-credentials"),
        Icon: KeyRoundIcon
      },
      {
        value: ProjectPermissionHoneyTokenActions.Create,
        label: t("approvals-page.request.action-create"),
        description: t("approvals-page.request.desc-honey-create"),
        Icon: PlusIcon
      },
      {
        value: ProjectPermissionHoneyTokenActions.Edit,
        label: t("approvals-page.request.action-modify"),
        description: t("approvals-page.request.desc-honey-modify"),
        Icon: PencilIcon
      },
      {
        value: ProjectPermissionHoneyTokenActions.Reset,
        label: t("approvals-page.request.action-reset"),
        description: t("approvals-page.request.desc-honey-reset"),
        Icon: RotateCcwIcon
      },
      {
        value: ProjectPermissionHoneyTokenActions.Revoke,
        label: t("approvals-page.request.action-revoke"),
        description: t("approvals-page.request.desc-honey-revoke"),
        Icon: BanIcon
      }
    ]
  }
];

const buildRequestAccessSchema = (t: TTranslate) =>
  z.object({
    environmentSlug: z.string().min(1),
    secretPath: z.string().min(1, t("approvals-page.request.select-secret-path")),
    resources: z
      .object({
        subject: z.nativeEnum(ProjectPermissionSub),
        actions: z.string().array()
      })
      .array()
      .refine((resources) => resources.some((resource) => resource.actions.length > 0), {
        message: t("approvals-page.request.select-permission")
      }),
    duration: z
      .object({
        isTemporary: z.boolean(),
        temporaryRange: z.string().optional()
      })
      .superRefine((val, ctx) => {
        if (!val.isTemporary) return;
        if (!parseAccessDurationMs(val.temporaryRange)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["temporaryRange"],
            message: t("approvals-page.request.duration-invalid")
          });
        }
      }),
    note: z.string().max(255).optional()
  });

type TRequestAccessForm = z.infer<ReturnType<typeof buildRequestAccessSchema>>;

// Self-contained so keystrokes in the Validity input only re-render this field,
// not the whole form (resource cards, selects, note) above it.
const DurationField = ({
  form,
  matchedPolicy,
  maxDurationMs
}: {
  form: UseFormReturn<TRequestAccessForm>;
  matchedPolicy?: TAccessApprovalPolicy;
  maxDurationMs: number | null;
}) => {
  const { t } = useTranslation();
  const [isPopoverOpen, setIsPopoverOpen] = useState(false);
  const duration = useWatch({ control: form.control, name: "duration" });
  const { errors } = useFormState({ control: form.control, name: "duration" });

  const handleApplyDuration = () => {
    const rangeMs = parseAccessDurationMs(form.getValues("duration.temporaryRange"));
    if (!rangeMs) {
      form.setError(
        "duration.temporaryRange",
        { type: "custom", message: t("approvals-page.request.duration-invalid") },
        { shouldFocus: true }
      );
      return;
    }
    if (maxDurationMs && matchedPolicy?.maxTimePeriod && rangeMs > maxDurationMs) {
      form.setError(
        "duration.temporaryRange",
        {
          type: "custom",
          message: t("approvals-page.request.duration-limited", {
            max: matchedPolicy.maxTimePeriod
          })
        },
        { shouldFocus: true }
      );
      return;
    }
    form.clearErrors("duration.temporaryRange");
    setIsPopoverOpen(false);
  };

  const handleExpirationChange = (isTemporary: boolean) => {
    form.clearErrors("duration.temporaryRange");
    form.setValue("duration.isTemporary", isTemporary, { shouldDirty: true });
    if (!isTemporary) setIsPopoverOpen(false);
  };

  return (
    <Field>
      <FieldLabel>{t("approvals-page.request.duration")}</FieldLabel>
      <Popover
        open={isPopoverOpen}
        onOpenChange={(nextOpen) => duration.isTemporary && setIsPopoverOpen(nextOpen)}
      >
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            className="w-full justify-between"
            isDisabled={!duration.isTemporary}
          >
            <span className="flex items-center gap-2">
              {duration.isTemporary && <ClockIcon className="size-3.5" />}
              {getAccessDurationLabel(duration.isTemporary, duration.temporaryRange, t)}
            </span>
            <ChevronDownIcon className="size-3.5" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="flex flex-col gap-4">
          <div className="text-sm text-foreground">
            {t("approvals-page.request.configure-timed")}
          </div>
          <Controller
            control={form.control}
            name="duration.temporaryRange"
            render={({ field, fieldState: { error } }) => (
              <Field>
                <FieldLabel htmlFor="temporaryRange">
                  {t("approvals-page.request.duration")}
                </FieldLabel>
                <DurationInput
                  id="temporaryRange"
                  value={field.value}
                  onValueChange={field.onChange}
                  isError={Boolean(error?.message)}
                />
                <FieldError errors={[error]} />
              </Field>
            )}
          />
          <div>
            <Button isFullWidth variant="project" onClick={handleApplyDuration}>
              {t("approvals-page.request.apply")}
            </Button>
          </div>
        </PopoverContent>
      </Popover>
      <Field orientation="horizontal" className="justify-end gap-3">
        <Label
          htmlFor="expire-access"
          className={cn(!duration.isTemporary && "text-muted opacity-70")}
        >
          {t("approvals-page.request.expire-access")}
        </Label>
        <Checkbox
          id="expire-access"
          variant="project"
          isChecked={duration.isTemporary}
          isDisabled={Boolean(maxDurationMs)}
          onCheckedChange={(isChecked) => handleExpirationChange(isChecked === true)}
        />
      </Field>
      {errors.duration?.temporaryRange && <FieldError errors={[errors.duration.temporaryRange]} />}
      {matchedPolicy?.maxTimePeriod && (
        <FieldDescription>
          {t("approvals-page.request.max-duration", { max: matchedPolicy.maxTimePeriod })}
        </FieldDescription>
      )}
    </Field>
  );
};

export const RequestAccessForm = ({
  policies,
  onClose,
  onSuccess,
  onDirtyChange,
  selectedActions = [],
  secretPath: initialSecretPath,
  environment
}: {
  policies: TAccessApprovalPolicy[];
  selectedActions?: ProjectPermissionActions[];
  secretPath?: string;
  environment?: string;
  onClose?: () => void;
  onSuccess?: () => void;
  onDirtyChange?: (isDirty: boolean) => void;
}) => {
  const { t } = useTranslation();
  const { currentProject } = useProject();
  const { subscription } = useSubscription();
  const requestAccess = useCreateAccessRequest();
  const resourceConfigs = useMemo(() => buildResourceConfigs(t), [t]);
  const requestAccessSchema = useMemo(() => buildRequestAccessSchema(t), [t]);

  const form = useForm<TRequestAccessForm>({
    resolver: zodResolver(requestAccessSchema),
    defaultValues: {
      environmentSlug: environment || currentProject.environments?.[0]?.slug,
      secretPath: initialSecretPath ?? "",
      resources: [{ subject: ProjectPermissionSub.Secrets, actions: selectedActions }],
      duration: { isTemporary: false, temporaryRange: "1h" },
      note: ""
    }
  });

  useEffect(() => {
    onDirtyChange?.(form.formState.isDirty);
  }, [form.formState.isDirty, onDirtyChange]);

  const {
    fields: resourceFields,
    append: appendResource,
    remove: removeResource
  } = useFieldArray({ control: form.control, name: "resources" });

  const selectedEnvironment = form.watch("environmentSlug");
  const secretPath = form.watch("secretPath");
  const resources = form.watch("resources");

  const selectablePaths = useMemo(
    () =>
      policies
        .filter((policy) => policy.environments.some((env) => env.slug === selectedEnvironment))
        .map((policy) => policy.secretPath),
    [policies, selectedEnvironment]
  );

  const matchedPolicy = useMemo(
    () =>
      policies.find(
        (policy) =>
          policy.environments.some((env) => env.slug === selectedEnvironment) &&
          policy.secretPath === secretPath
      ),
    [policies, selectedEnvironment, secretPath]
  );

  const maxDurationMs = matchedPolicy?.maxTimePeriod ? ms(matchedPolicy.maxTimePeriod) : null;

  // policies with a max time period forbid permanent access and cap the range
  useEffect(() => {
    if (!maxDurationMs || !matchedPolicy?.maxTimePeriod) return;
    const { isTemporary, temporaryRange } = form.getValues("duration");
    const rangeMs = parseAccessDurationMs(temporaryRange);
    if (isTemporary && rangeMs && rangeMs <= maxDurationMs) return;
    form.setValue(
      "duration",
      { isTemporary: true, temporaryRange: matchedPolicy.maxTimePeriod },
      { shouldValidate: true }
    );
  }, [matchedPolicy]);

  const addedSubjects = new Set(resources.map((resource) => resource.subject));
  const availableResources = resourceConfigs.filter(
    (config) =>
      !addedSubjects.has(config.subject) &&
      (config.subject !== ProjectPermissionSub.HoneyTokens || subscription?.honeyTokens)
  );

  // The "select at least one permission" refine reports on the resources array itself,
  // which per-field revalidation never reaches, so it's cleared manually in toggleAction.
  const resourcesFieldError = form.formState.errors.resources;
  const resourcesError = resourcesFieldError?.root ?? resourcesFieldError;

  const toggleAction = (index: number, actionValue: string) => {
    const current = form.getValues(`resources.${index}.actions`);
    const next = current.includes(actionValue)
      ? current.filter((value) => value !== actionValue)
      : [...current, actionValue];
    form.setValue(`resources.${index}.actions`, next, { shouldDirty: true });
    if (form.getValues("resources").some((resource) => resource.actions.length > 0)) {
      form.clearErrors("resources");
    }
  };

  const handleRequestAccess = async (data: TRequestAccessForm) => {
    if (!currentProject) {
      createNotification({
        type: "error",
        text: t("approvals-page.request.no-workspace"),
        title: t("approvals-page.common.error")
      });
      return;
    }

    const { isTemporary, temporaryRange } = data.duration;

    if (
      matchedPolicy?.maxTimePeriod &&
      (!isTemporary || !temporaryRange || ms(temporaryRange) > ms(matchedPolicy.maxTimePeriod))
    ) {
      createNotification({
        type: "error",
        text: t("approvals-page.request.duration-limited", { max: matchedPolicy.maxTimePeriod }),
        title: t("approvals-page.common.error")
      });
      return;
    }

    const conditions = {
      environment: data.environmentSlug,
      secretPath: { $glob: data.secretPath }
    };
    const permissions = data.resources.flatMap(({ subject, actions }) =>
      actions.map((action) => ({ action, subject: [subject], conditions }))
    );

    await requestAccess.mutateAsync({
      projectSlug: currentProject.slug,
      isTemporary,
      ...(isTemporary && temporaryRange && { temporaryRange }),
      permissions,
      note: data.note || undefined
    });

    createNotification({
      type: "success",
      text: t("approvals-page.request.requested")
    });
    form.reset();
    onSuccess?.();
  };

  return (
    <form
      onSubmit={form.handleSubmit(handleRequestAccess)}
      className="flex flex-1 flex-col gap-4 overflow-hidden"
    >
      <div className="flex thin-scrollbar flex-1 flex-col gap-4 overflow-y-auto p-4">
        <div className="grid grid-cols-2 gap-3">
          <Controller
            control={form.control}
            name="environmentSlug"
            render={({ field }) => (
              <Field>
                <FieldLabel htmlFor="environmentSlug">
                  {t("approvals-page.common.environment")}
                </FieldLabel>
                <Combobox
                  modal
                  options={currentProject?.environments ?? []}
                  value={
                    currentProject?.environments?.find(({ slug }) => slug === field.value) ?? null
                  }
                  onValueChange={(environmentOption) => {
                    if (environmentOption?.slug === field.value) return;
                    field.onChange(environmentOption?.slug ?? "");
                    // clear alongside the env change so both land in one render
                    form.setValue("secretPath", "", {
                      shouldValidate: form.formState.isSubmitted
                    });
                  }}
                  getOptionValue={(environmentOption) => environmentOption.slug}
                  getOptionLabel={(environmentOption) => environmentOption.name}
                  id="environmentSlug"
                  placeholder={t("approvals-page.request.select-environment")}
                  searchPlaceholder={t("approvals-page.request.search-environments")}
                  searchAriaLabel={t("approvals-page.request.search-environments-aria")}
                />
              </Field>
            )}
          />
          <Controller
            control={form.control}
            name="secretPath"
            render={({ field, fieldState: { error } }) => {
              const secretPathField = (
                <Field>
                  <FieldLabel htmlFor="secretPath">
                    {t("approvals-page.common.secret-path")}
                  </FieldLabel>
                  <Combobox
                    modal
                    options={selectablePaths}
                    value={selectablePaths.find((path) => path === field.value) ?? null}
                    onValueChange={field.onChange}
                    getOptionValue={(path) => path}
                    getOptionLabel={(path) => path}
                    id="secretPath"
                    isDisabled={!selectablePaths.length}
                    isError={Boolean(error)}
                    placeholder={t("approvals-page.request.select-secret-path-placeholder")}
                    searchPlaceholder={t("approvals-page.request.search-secret-paths")}
                    searchAriaLabel={t("approvals-page.request.search-secret-paths-aria")}
                  />
                  <FieldError errors={[error]} />
                </Field>
              );

              if (selectablePaths.length) return secretPathField;

              return (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div className="w-full">{secretPathField}</div>
                  </TooltipTrigger>
                  <TooltipContent>{t("approvals-page.request.no-policies")}</TooltipContent>
                </Tooltip>
              );
            }}
          />
        </div>
        <Field>
          <FieldLabel>{t("approvals-page.request.resources")}</FieldLabel>
          {resourceFields.map((resourceField, index) => {
            const config = resourceConfigs.find((c) => c.subject === resourceField.subject);
            if (!config) return null;
            const selectedValues = resources[index]?.actions ?? [];

            return (
              <div
                key={resourceField.id}
                className="overflow-hidden rounded-lg border border-border bg-card"
              >
                <div className="flex items-center gap-2.5 border-b border-border px-3 py-2.5">
                  <div
                    className={cn(
                      "flex size-7 items-center justify-center rounded-md border",
                      config.iconTileClassName
                    )}
                  >
                    <config.Icon className="size-4" />
                  </div>
                  <span className="text-sm font-medium text-foreground">{config.label}</span>
                  <IconButton
                    size="xs"
                    variant="ghost-muted"
                    className="ml-auto"
                    aria-label={t("approvals-page.request.remove-resource", { name: config.label })}
                    onClick={() => removeResource(index)}
                  >
                    <XIcon />
                  </IconButton>
                </div>
                <div className="flex flex-wrap gap-2 p-3">
                  {config.actions.map((action) => {
                    const isSelected = selectedValues.includes(action.value);

                    return (
                      <Tooltip key={action.value}>
                        <TooltipTrigger asChild>
                          <Button
                            size="xs"
                            variant={isSelected ? "project" : "outline"}
                            aria-pressed={isSelected}
                            onClick={() => toggleAction(index, action.value)}
                            className={cn(
                              "rounded-md",
                              !isSelected && "text-muted hover:text-foreground"
                            )}
                          >
                            <action.Icon />
                            {action.label}
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>{action.description}</TooltipContent>
                      </Tooltip>
                    );
                  })}
                </div>
              </div>
            );
          })}
          {availableResources.length > 0 && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  isFullWidth
                  className="border-dashed text-label hover:text-foreground"
                >
                  <PlusIcon />
                  {t("approvals-page.request.add-resource")}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="start"
                className="w-(--radix-dropdown-menu-trigger-width)"
              >
                {availableResources.map((config) => (
                  <DropdownMenuItem
                    key={config.subject}
                    onSelect={() => appendResource({ subject: config.subject, actions: [] })}
                  >
                    <div
                      className={cn(
                        "flex size-6 items-center justify-center rounded-sm border",
                        config.iconTileClassName
                      )}
                    >
                      <config.Icon className="size-3.5" />
                    </div>
                    {config.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          <FieldError errors={[resourcesError]} />
        </Field>
        <DurationField form={form} matchedPolicy={matchedPolicy} maxDurationMs={maxDurationMs} />
        <Controller
          control={form.control}
          name="note"
          render={({ field }) => (
            <Field>
              <FieldLabel htmlFor="note">{t("approvals-page.common.note")}</FieldLabel>
              <TextArea
                id="note"
                {...field}
                maxLength={255}
                placeholder={t("approvals-page.request.note-placeholder")}
              />
            </Field>
          )}
        />
      </div>
      <SheetFooter className="border-t">
        <Button
          type="submit"
          variant="project"
          isPending={form.formState.isSubmitting || requestAccess.isPending}
        >
          {t("approvals-page.access.request-access")}
        </Button>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
      </SheetFooter>
    </form>
  );
};
