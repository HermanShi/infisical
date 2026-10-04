import { RefObject, useEffect, useMemo } from "react";
import { Controller, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link } from "@tanstack/react-router";
import { ChevronLeft, Info } from "lucide-react";
import { z } from "zod";

import { createNotification } from "@app/components/notifications";
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldTitle,
  FilterableSelect,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SheetClose,
  SheetFooter,
  Toggle
} from "@app/components/v3";
import { useProject } from "@app/context";
import {
  useGetSlackIntegrationChannels,
  useGetWorkflowIntegrations,
  useGetWorkspaceWorkflowIntegrationConfig,
  useUpdateProjectWorkflowIntegrationConfig
} from "@app/hooks/api";
import {
  SlackIntegrationChannel,
  WorkflowIntegrationPlatform
} from "@app/hooks/api/workflowIntegrations/types";

type TTranslate = (key: string, options?: Record<string, unknown>) => string;

const createSchema = (t: TTranslate) =>
  z.object({
    slackIntegrationId: z.string().min(1, t("settings-tabs.workflow.select-slack")),
    isSecretRequestNotificationEnabled: z.boolean(),
    secretRequestChannels: z.string().array(),
    isAccessRequestNotificationEnabled: z.boolean(),
    accessRequestChannels: z.string().array(),
    isSecretSyncErrorNotificationEnabled: z.boolean(),
    secretSyncErrorChannels: z.string().array()
  });

type TSlackConfigForm = z.infer<ReturnType<typeof createSchema>>;

type Props = {
  onClose: () => void;
  onBack?: () => void;
  menuContainer: RefObject<HTMLDivElement | null>;
};

type TChannelsFieldProps = {
  inputId: string;
  value: string[];
  onChange: (value: string[]) => void;
  error?: { message?: string };
  channels?: SlackIntegrationChannel[];
  isLoading: boolean;
  menuContainer: RefObject<HTMLDivElement | null>;
};

const ChannelsField = ({
  inputId,
  value,
  onChange,
  error,
  channels,
  isLoading,
  menuContainer
}: TChannelsFieldProps) => {
  const { t } = useTranslation();

  return (
    <Field>
      <FieldLabel htmlFor={inputId}>{t("settings-tabs.workflow.slack-channels")}</FieldLabel>
      <FilterableSelect
        isMulti
        inputId={inputId}
        options={channels}
        value={(channels ?? []).filter((channel) => value?.includes(channel.id))}
        onChange={(selected) =>
          onChange((selected as readonly SlackIntegrationChannel[]).map((channel) => channel.id))
        }
        getOptionValue={(option) => option.id}
        getOptionLabel={(option) => option.name}
        placeholder={t("settings-tabs.workflow.select-channels")}
        isLoading={isLoading}
        isError={Boolean(error)}
        menuPortalTarget={menuContainer.current}
        menuPosition="fixed"
        menuPlacement="bottom"
        closeMenuOnSelect={false}
        hideSelectedOptions={false}
      />
      <FieldError>{error?.message}</FieldError>
    </Field>
  );
};

export const SlackIntegrationForm = ({ onClose, onBack, menuContainer }: Props) => {
  const { t } = useTranslation();
  const schema = useMemo(() => createSchema(t), [t]);
  const { currentProject } = useProject();
  const { data: slackConfig } = useGetWorkspaceWorkflowIntegrationConfig({
    projectId: currentProject?.id ?? "",
    integration: WorkflowIntegrationPlatform.SLACK
  });
  const { data: workflowIntegrations, isPending: isWorkflowIntegrationsLoading } =
    useGetWorkflowIntegrations(currentProject?.orgId);
  const { mutateAsync: updateProjectSlackConfig } = useUpdateProjectWorkflowIntegrationConfig();

  const slackIntegrations = workflowIntegrations?.filter(
    (integration) => integration.integration === WorkflowIntegrationPlatform.SLACK
  );
  const hasSlackIntegrations = !!slackIntegrations?.length;

  const {
    control,
    watch,
    handleSubmit,
    setValue,
    formState: { isDirty, isSubmitting }
  } = useForm<TSlackConfigForm>({
    resolver: zodResolver(schema),
    defaultValues: {
      slackIntegrationId: "",
      isAccessRequestNotificationEnabled: false,
      accessRequestChannels: [],
      isSecretRequestNotificationEnabled: false,
      secretRequestChannels: [],
      isSecretSyncErrorNotificationEnabled: false,
      secretSyncErrorChannels: []
    }
  });

  const handleIntegrationSave = async (data: TSlackConfigForm) => {
    if (!currentProject) {
      return;
    }

    await updateProjectSlackConfig({
      ...data,
      projectId: currentProject.id,
      integration: WorkflowIntegrationPlatform.SLACK,
      integrationId: data.slackIntegrationId,
      accessRequestChannels: data.accessRequestChannels.filter(Boolean).join(", "),
      secretRequestChannels: data.secretRequestChannels.filter(Boolean).join(", "),
      secretSyncErrorChannels: data.secretSyncErrorChannels.filter(Boolean).join(", ")
    });

    createNotification({
      type: "success",
      text: t("settings-tabs.workflow.slack-saved")
    });

    onClose();
  };

  const secretRequestNotifState = watch("isSecretRequestNotificationEnabled");
  const selectedSlackIntegrationId = watch("slackIntegrationId");
  const accessRequestNotifState = watch("isAccessRequestNotificationEnabled");
  const secretSyncErrorNotifState = watch("isSecretSyncErrorNotificationEnabled");

  const { data: slackChannels, isPending: isSlackChannelsLoading } = useGetSlackIntegrationChannels(
    selectedSlackIntegrationId || undefined
  );
  const slackChannelIdToName = Object.fromEntries(
    (slackChannels || []).map((channel) => [channel.id, channel.name])
  );
  const sortedSlackChannels = slackChannels
    ?.slice()
    .sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));

  useEffect(() => {
    if (slackConfig && slackConfig.integration === WorkflowIntegrationPlatform.SLACK) {
      setValue("slackIntegrationId", slackConfig.integrationId);
      setValue(
        "isSecretRequestNotificationEnabled",
        slackConfig.isSecretRequestNotificationEnabled
      );
      setValue(
        "isAccessRequestNotificationEnabled",
        slackConfig.isAccessRequestNotificationEnabled
      );
      setValue(
        "isSecretSyncErrorNotificationEnabled",
        slackConfig.isSecretSyncErrorNotificationEnabled
      );

      if (slackChannels) {
        setValue(
          "secretRequestChannels",
          (slackConfig.secretRequestChannels || "")
            .split(", ")
            .filter((channel) => channel in slackChannelIdToName)
        );
        setValue(
          "accessRequestChannels",
          (slackConfig.accessRequestChannels || "")
            .split(", ")
            .filter((channel) => channel in slackChannelIdToName)
        );
        setValue(
          "secretSyncErrorChannels",
          (slackConfig.secretSyncErrorChannels || "")
            .split(", ")
            .filter((channel) => channel in slackChannelIdToName)
        );
      }
    }
  }, [slackConfig, slackChannels]);

  return (
    <form
      onSubmit={handleSubmit(handleIntegrationSave)}
      className="flex min-h-0 flex-1 flex-col"
      autoComplete="off"
    >
      <div className="flex thin-scrollbar flex-1 flex-col gap-4 overflow-y-auto p-4">
        {!isWorkflowIntegrationsLoading && !hasSlackIntegrations ? (
          <Alert>
            <Info />
            <AlertTitle>{t("settings-tabs.workflow.no-slack-title")}</AlertTitle>
            <AlertDescription>
              <p>{t("settings-tabs.workflow.no-slack-desc")}</p>
              <Button asChild variant="outline" size="sm" className="mt-2">
                <Link
                  to="/organizations/$orgId/integrations"
                  params={{ orgId: currentProject.orgId }}
                  search={{ selectedTab: "workflow-integrations" }}
                >
                  {t("settings-tabs.workflow.go-org")}
                </Link>
              </Button>
            </AlertDescription>
          </Alert>
        ) : (
          <Controller
            control={control}
            name="slackIntegrationId"
            render={({ field: { value, onChange }, fieldState: { error } }) => (
              <Field>
                <FieldLabel htmlFor="slack-integration">
                  {t("settings-tabs.workflow.slack-integration")}
                </FieldLabel>
                <Select value={value} onValueChange={onChange}>
                  <SelectTrigger
                    id="slack-integration"
                    className="w-full"
                    aria-invalid={Boolean(error)}
                  >
                    <SelectValue
                      placeholder={
                        isWorkflowIntegrationsLoading
                          ? t("settings-tabs.workflow.loading")
                          : t("settings-tabs.workflow.select-integration")
                      }
                    />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    {slackIntegrations?.map((slackIntegration) => (
                      <SelectItem value={slackIntegration.id} key={slackIntegration.id}>
                        {slackIntegration.slug}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldError>{error?.message}</FieldError>
              </Field>
            )}
          />
        )}
        {!!selectedSlackIntegrationId && (
          <>
            <Controller
              control={control}
              name="isSecretRequestNotificationEnabled"
              render={({ field }) => (
                <Field orientation="horizontal" className="items-center!">
                  <FieldContent>
                    <FieldTitle>{t("settings-tabs.workflow.secret-approvals")}</FieldTitle>
                    <FieldDescription>
                      {t("settings-tabs.workflow.secret-approvals-desc")}
                    </FieldDescription>
                  </FieldContent>
                  <Toggle
                    variant="project"
                    checked={field.value}
                    onCheckedChange={field.onChange}
                    aria-label={t("settings-tabs.workflow.secret-approvals-aria")}
                  />
                </Field>
              )}
            />
            {secretRequestNotifState && (
              <Controller
                control={control}
                name="secretRequestChannels"
                render={({ field: { value, onChange }, fieldState: { error } }) => (
                  <ChannelsField
                    inputId="secret-request-channels"
                    value={value}
                    onChange={onChange}
                    error={error}
                    channels={sortedSlackChannels}
                    isLoading={isSlackChannelsLoading}
                    menuContainer={menuContainer}
                  />
                )}
              />
            )}
            <Controller
              control={control}
              name="isAccessRequestNotificationEnabled"
              render={({ field }) => (
                <Field orientation="horizontal" className="items-center!">
                  <FieldContent>
                    <FieldTitle>{t("settings-tabs.workflow.access-requests")}</FieldTitle>
                    <FieldDescription>
                      {t("settings-tabs.workflow.access-requests-desc")}
                    </FieldDescription>
                  </FieldContent>
                  <Toggle
                    variant="project"
                    checked={field.value}
                    onCheckedChange={field.onChange}
                    aria-label={t("settings-tabs.workflow.access-requests-aria")}
                  />
                </Field>
              )}
            />
            {accessRequestNotifState && (
              <Controller
                control={control}
                name="accessRequestChannels"
                render={({ field: { value, onChange }, fieldState: { error } }) => (
                  <ChannelsField
                    inputId="access-request-channels"
                    value={value}
                    onChange={onChange}
                    error={error}
                    channels={sortedSlackChannels}
                    isLoading={isSlackChannelsLoading}
                    menuContainer={menuContainer}
                  />
                )}
              />
            )}
            <Controller
              control={control}
              name="isSecretSyncErrorNotificationEnabled"
              render={({ field }) => (
                <Field orientation="horizontal" className="items-center!">
                  <FieldContent>
                    <FieldTitle>{t("settings-tabs.workflow.sync-errors")}</FieldTitle>
                    <FieldDescription>
                      {t("settings-tabs.workflow.sync-errors-desc")}
                    </FieldDescription>
                  </FieldContent>
                  <Toggle
                    variant="project"
                    checked={field.value}
                    onCheckedChange={field.onChange}
                    aria-label={t("settings-tabs.workflow.sync-errors-aria")}
                  />
                </Field>
              )}
            />
            {secretSyncErrorNotifState && (
              <Controller
                control={control}
                name="secretSyncErrorChannels"
                render={({ field: { value, onChange }, fieldState: { error } }) => (
                  <ChannelsField
                    inputId="secret-sync-error-channels"
                    value={value}
                    onChange={onChange}
                    error={error}
                    channels={sortedSlackChannels}
                    isLoading={isSlackChannelsLoading}
                    menuContainer={menuContainer}
                  />
                )}
              />
            )}
          </>
        )}
      </div>
      <SheetFooter className="justify-end border-t">
        {onBack && (
          <Button type="button" variant="ghost" className="mr-auto" onClick={onBack}>
            <ChevronLeft />
            {t("settings-tabs.workflow.back")}
          </Button>
        )}
        <SheetClose asChild>
          <Button type="button" variant="ghost">
            {t("settings-tabs.workflow.cancel")}
          </Button>
        </SheetClose>
        <Button
          type="submit"
          variant="project"
          isPending={isSubmitting}
          isDisabled={!isDirty || isSubmitting || !hasSlackIntegrations}
        >
          {t("settings-tabs.workflow.save")}
        </Button>
      </SheetFooter>
    </form>
  );
};
