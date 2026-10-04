import { useEffect, useMemo, useRef } from "react";
import { Controller, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { components, OptionProps } from "react-select";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckIcon } from "lucide-react";
import z from "zod";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Button,
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  FilterableSelect,
  Input,
  SecretPathInput,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Sheet,
  SheetClose,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle
} from "@app/components/v3";
import {
  DEFAULT_ENABLED_EVENTS,
  WEBHOOK_EVENT_METADATA,
  WEBHOOK_EVENTS,
  WebhookEvent,
  WebhookType
} from "@app/hooks/api/webhooks/types";

type TWebhookEventOption = {
  value: WebhookEvent;
  label: string;
  description: string;
};

const EVENT_OPTIONS: TWebhookEventOption[] = WEBHOOK_EVENTS.map((event) => ({
  value: event,
  label: WEBHOOK_EVENT_METADATA[event].label,
  description: WEBHOOK_EVENT_METADATA[event].description
}));

const OptionWithDescription = (props: OptionProps<TWebhookEventOption>) => {
  const { data, children, isSelected } = props;

  return (
    <components.Option {...props}>
      <div className="flex flex-row items-center justify-between">
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{children}</p>
          <p className="truncate text-xs leading-4 text-muted">{data.description}</p>
        </div>
        {isSelected && <CheckIcon className="ml-2 size-4 shrink-0" />}
      </div>
    </components.Option>
  );
};

type TTranslate = (key: string, options?: Record<string, unknown>) => string;

const buildFormSchema = (t: TTranslate) =>
  z
    .object({
      environment: z.string().trim().describe(t("settings-tabs.webhooks.field-environment")),
      webhookUrl: z.string().url().trim().describe(t("settings-tabs.webhooks.field-url")),
      webhookSecretKey: z
        .string()
        .trim()
        .optional()
        .describe(t("settings-tabs.webhooks.field-secret-key")),
      secretPath: z.string().trim().describe(t("settings-tabs.webhooks.field-secret-path")),
      type: z
        .nativeEnum(WebhookType)
        .describe(t("settings-tabs.webhooks.field-type"))
        .default(WebhookType.GENERAL),
      enabledEvents: z
        .record(z.nativeEnum(WebhookEvent), z.boolean())
        .default(DEFAULT_ENABLED_EVENTS)
    })
    .superRefine((data, ctx) => {
      if (data.type === WebhookType.SLACK && !data.webhookUrl.includes("hooks.slack.com")) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: t("settings-tabs.webhooks.url-invalid"),
          path: ["webhookUrl"]
        });
      }
    });

export type TFormSchema = z.infer<ReturnType<typeof buildFormSchema>>;

type Props = {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  onCreateWebhook: (data: TFormSchema) => void;
  environments?: Array<{ slug: string; name: string }>;
};

export const AddWebhookForm = ({
  isOpen,
  onOpenChange,
  onCreateWebhook,
  environments = []
}: Props) => {
  const { t } = useTranslation();
  const formSchema = useMemo(() => buildFormSchema(t), [t]);
  const {
    control,
    handleSubmit,
    register,
    reset,
    watch,
    formState: { errors, isSubmitting }
  } = useForm<TFormSchema>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      type: WebhookType.GENERAL,
      enabledEvents: DEFAULT_ENABLED_EVENTS
    }
  });

  const selectedWebhookType = watch("type");
  const selectedEnvironment = watch("environment");
  const modalContainer = useRef<HTMLDivElement>(null);

  const generalFormFields = (
    <>
      <Field>
        <FieldLabel htmlFor="webhook-secret-key">
          {t("settings-tabs.webhooks.field-secret-key")}
        </FieldLabel>
        <Input
          id="webhook-secret-key"
          placeholder={t("settings-tabs.webhooks.secret-placeholder")}
          isError={Boolean(errors?.webhookSecretKey)}
          {...register("webhookSecretKey")}
        />
        <FieldError>{errors?.webhookSecretKey?.message}</FieldError>
        <FieldDescription>{t("settings-tabs.webhooks.signature-help")}</FieldDescription>
      </Field>
      <Field>
        <FieldLabel htmlFor="webhook-url">{t("settings-tabs.webhooks.field-url")}</FieldLabel>
        <Input id="webhook-url" isError={Boolean(errors?.webhookUrl)} {...register("webhookUrl")} />
        <FieldError>{errors?.webhookUrl?.message}</FieldError>
      </Field>
    </>
  );

  const slackFormFields = (
    <Field>
      <FieldLabel htmlFor="webhook-url">{t("settings-tabs.webhooks.incoming-url")}</FieldLabel>
      <Input
        id="webhook-url"
        placeholder="https://hooks.slack.com/services/..."
        isError={Boolean(errors?.webhookUrl)}
        {...register("webhookUrl")}
      />
      <FieldError>{errors?.webhookUrl?.message}</FieldError>
    </Field>
  );

  const microsoftTeamsFormFields = (
    <Field>
      <FieldLabel htmlFor="webhook-url">{t("settings-tabs.webhooks.incoming-url")}</FieldLabel>
      <Input
        id="webhook-url"
        placeholder="https://<tenant>.webhook.office.com/webhookb2/..."
        isError={Boolean(errors?.webhookUrl)}
        {...register("webhookUrl")}
      />
      <FieldError>{errors?.webhookUrl?.message}</FieldError>
    </Field>
  );

  const renderFormFields = () => {
    switch (selectedWebhookType) {
      case WebhookType.SLACK:
        return slackFormFields;
      case WebhookType.MICROSOFT_TEAMS:
        return microsoftTeamsFormFields;
      default:
        return generalFormFields;
    }
  };

  useEffect(() => {
    if (!isOpen) {
      reset({
        type: WebhookType.GENERAL,
        enabledEvents: DEFAULT_ENABLED_EVENTS,
        environment: environments?.[0]?.slug,
        secretPath: ""
      });
    }
  }, [isOpen]);

  return (
    <Sheet open={isOpen} onOpenChange={onOpenChange}>
      <SheetContent className="sm:max-w-lg">
        <div ref={modalContainer} className="flex h-full min-h-0 flex-col">
          <form onSubmit={handleSubmit(onCreateWebhook)} className="flex h-full min-h-0 flex-col">
            <SheetHeader>
              <SheetTitle>{t("settings-tabs.webhooks.create-title")}</SheetTitle>
            </SheetHeader>
            <div className="flex thin-scrollbar flex-1 flex-col gap-4 overflow-y-auto p-4">
              <Controller
                control={control}
                name="type"
                render={({ field: { onChange, value }, fieldState: { error } }) => (
                  <Field>
                    <FieldLabel htmlFor="webhook-type">
                      {t("settings-tabs.webhooks.field-type")}
                    </FieldLabel>
                    <Select value={value} onValueChange={onChange}>
                      <SelectTrigger
                        id="webhook-type"
                        className="w-full"
                        aria-invalid={Boolean(error)}
                      >
                        <SelectValue placeholder={t("settings-tabs.webhooks.select-type")} />
                      </SelectTrigger>
                      <SelectContent position="popper">
                        <SelectItem value={WebhookType.GENERAL}>
                          {t("settings-tabs.webhooks.type-general")}
                        </SelectItem>
                        <SelectItem value={WebhookType.SLACK}>Slack</SelectItem>
                        <SelectItem value={WebhookType.MICROSOFT_TEAMS}>Microsoft Teams</SelectItem>
                      </SelectContent>
                    </Select>
                    <FieldError>{error?.message}</FieldError>
                  </Field>
                )}
              />
              <Controller
                control={control}
                name="environment"
                defaultValue={environments?.[0]?.slug}
                render={({ field: { onChange, value }, fieldState: { error } }) => (
                  <Field>
                    <FieldLabel htmlFor="webhook-environment">
                      {t("settings-tabs.webhooks.field-environment")}
                    </FieldLabel>
                    <Select value={value} onValueChange={onChange}>
                      <SelectTrigger
                        id="webhook-environment"
                        className="w-full"
                        aria-invalid={Boolean(error)}
                      >
                        <SelectValue placeholder={t("settings-tabs.webhooks.select-environment")} />
                      </SelectTrigger>
                      <SelectContent position="popper">
                        {environments.map(({ name, slug }) => (
                          <SelectItem value={slug} key={slug}>
                            {name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FieldError>{error?.message}</FieldError>
                  </Field>
                )}
              />
              <Controller
                control={control}
                defaultValue=""
                name="secretPath"
                render={({ field, fieldState: { error } }) => (
                  <Field>
                    <FieldLabel htmlFor="webhook-secret-path">
                      {t("settings-tabs.webhooks.field-secret-path")}
                    </FieldLabel>
                    <SecretPathInput
                      {...field}
                      id="webhook-secret-path"
                      environment={selectedEnvironment}
                      placeholder="/"
                      isError={Boolean(error)}
                    />
                    <FieldError>{error?.message}</FieldError>
                    <FieldDescription>{t("settings-tabs.webhooks.path-help")}</FieldDescription>
                  </Field>
                )}
              />
              {renderFormFields()}
              <Accordion type="single" collapsible variant="ghost" className="w-full">
                <AccordionItem value="advanced-settings">
                  <AccordionTrigger>{t("settings-tabs.webhooks.advanced")}</AccordionTrigger>
                  <AccordionContent>
                    <Controller
                      control={control}
                      name="enabledEvents"
                      render={({ field: { value, onChange } }) => {
                        const selectedOptions = EVENT_OPTIONS.filter(
                          (option) => value?.[option.value]
                        );
                        const hasSelection = selectedOptions.length > 0;

                        const handleChange = (selected: readonly TWebhookEventOption[]) => {
                          const next = WEBHOOK_EVENTS.reduce<Record<WebhookEvent, boolean>>(
                            (acc, event) => {
                              acc[event] = false;
                              return acc;
                            },
                            {} as Record<WebhookEvent, boolean>
                          );
                          selected.forEach((option) => {
                            next[option.value] = true;
                          });
                          onChange(next);
                        };

                        return (
                          <Field>
                            <FieldLabel htmlFor="webhook-events">
                              {t("settings-tabs.webhooks.events")}
                            </FieldLabel>
                            <FilterableSelect
                              isMulti
                              inputId="webhook-events"
                              options={EVENT_OPTIONS}
                              value={selectedOptions}
                              onChange={(selected) =>
                                handleChange(selected as readonly TWebhookEventOption[])
                              }
                              getOptionValue={(option) => option.value}
                              getOptionLabel={(option) => option.label}
                              placeholder={t("settings-tabs.webhooks.select-events")}
                              menuPortalTarget={modalContainer.current}
                              menuPosition="fixed"
                              menuPlacement="bottom"
                              closeMenuOnSelect={false}
                              hideSelectedOptions={false}
                              components={{ Option: OptionWithDescription }}
                            />
                            <FieldDescription>
                              {t(
                                hasSelection
                                  ? "settings-tabs.webhooks.select-events-help"
                                  : "settings-tabs.webhooks.no-events-all"
                              )}
                            </FieldDescription>
                          </Field>
                        );
                      }}
                    />
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
            </div>
            <SheetFooter className="justify-end border-t">
              <SheetClose asChild>
                <Button type="button" variant="ghost">
                  {t("settings-tabs.webhooks.cancel")}
                </Button>
              </SheetClose>
              <Button
                type="submit"
                variant="project"
                isPending={isSubmitting}
                isDisabled={isSubmitting}
              >
                {t("settings-tabs.webhooks.create")}
              </Button>
            </SheetFooter>
          </form>
        </div>
      </SheetContent>
    </Sheet>
  );
};
