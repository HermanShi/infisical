import { Controller, FormProvider, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";

import { Field, FieldError, FieldLabel, Input, SecretInput } from "@app/components/v3";
import {
  LogProvider,
  REDACTED_CREDENTIAL_VALUE,
  SPLUNK_DEFAULT_HEC_PORT
} from "@app/hooks/api/auditLogStreams/enums";
import { TSplunkProviderLogStream } from "@app/hooks/api/auditLogStreams/types/providers/splunk-provider";

import { AuditLogStreamFormFooter } from "./AuditLogStreamFormFooter";
import { auditLogStreamFiltersSchema, ProductsField } from "./AuditLogStreamProductsField";

type Props = {
  auditLogStream?: TSplunkProviderLogStream;
  onSubmit: (formData: FormData) => void;
};

const buildFormSchema = (t: (key: string) => string) =>
  z.object({
    provider: z.literal(LogProvider.Splunk),
    credentials: z.object({
      hostname: z
        .string()
        .trim()
        .min(1)
        .max(255)
        .superRefine((val, ctx) => {
          if (val.includes("://")) {
            ctx.addIssue({
              code: "custom",
              message: t("audit-logs.hostname-no-protocol")
            });
            return;
          }

          try {
            const url = new URL(`https://${val}`);
            if (url.hostname !== val) {
              ctx.addIssue({
                code: "custom",
                message: t("audit-logs.hostname-invalid-shape")
              });
            }
          } catch {
            ctx.addIssue({ code: "custom", message: t("audit-logs.hostname-invalid") });
          }
        }),
      port: z.coerce
        .number({ invalid_type_error: t("audit-logs.port-number") })
        .int(t("audit-logs.port-whole"))
        .min(1, t("audit-logs.port-range"))
        .max(65535, t("audit-logs.port-range")),
      token: z.string().uuid().trim().min(1)
    }),
    ...auditLogStreamFiltersSchema.shape
  });

type FormData = z.infer<ReturnType<typeof buildFormSchema>>;

export const SplunkProviderAuditLogStreamForm = ({ auditLogStream, onSubmit }: Props) => {
  const { t } = useTranslation();
  const isUpdate = Boolean(auditLogStream);

  const form = useForm<FormData>({
    resolver: zodResolver(buildFormSchema(t)),
    defaultValues: auditLogStream
      ? {
          ...auditLogStream,
          credentials: {
            ...auditLogStream.credentials,
            port: auditLogStream.credentials.port ?? SPLUNK_DEFAULT_HEC_PORT
          }
        }
      : {
          provider: LogProvider.Splunk,
          credentials: { port: SPLUNK_DEFAULT_HEC_PORT }
        }
  });

  const { handleSubmit, control } = form;

  return (
    <FormProvider {...form}>
      <form onSubmit={handleSubmit(onSubmit)}>
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <Controller
            name="credentials.hostname"
            control={control}
            shouldUnregister
            render={({ field, fieldState: { error } }) => (
              <Field className="mb-4">
                <FieldLabel htmlFor="hostname">{t("audit-logs.hostname")}</FieldLabel>
                <Input
                  id="hostname"
                  {...field}
                  placeholder="splunk.example.com"
                  isError={Boolean(error?.message)}
                />
                <FieldError errors={[error]} />
              </Field>
            )}
          />
          <Controller
            name="credentials.port"
            control={control}
            shouldUnregister
            render={({ field, fieldState: { error } }) => (
              <Field className="mb-4 w-28">
                <FieldLabel htmlFor="port">{t("audit-logs.port")}</FieldLabel>
                <Input id="port" type="number" {...field} isError={Boolean(error?.message)} />
                <FieldError errors={[error]} />
              </Field>
            )}
          />
        </div>
        <Controller
          name="credentials.token"
          control={control}
          shouldUnregister
          render={({ field: { value, onChange }, fieldState: { error } }) => (
            <Field className="mb-4">
              <FieldLabel htmlFor="token">{t("audit-logs.splunk-token")}</FieldLabel>
              <SecretInput
                value={value}
                onChange={(e) => onChange(e.target.value)}
                onFocus={() => {
                  // On edit the field is prefilled with the redacted sentinel; clear it on focus
                  // so the user types a fresh value instead of editing the placeholder.
                  if (
                    auditLogStream?.credentials.token === REDACTED_CREDENTIAL_VALUE &&
                    value === REDACTED_CREDENTIAL_VALUE
                  ) {
                    onChange("");
                  }
                }}
                onBlur={() => {
                  // Left untouched: restore the sentinel so submitting keeps the existing secret.
                  if (
                    auditLogStream?.credentials.token === REDACTED_CREDENTIAL_VALUE &&
                    value === ""
                  ) {
                    onChange(REDACTED_CREDENTIAL_VALUE);
                  }
                }}
              />
              <FieldError errors={[error]} />
            </Field>
          )}
        />
        <ProductsField />
        <AuditLogStreamFormFooter
          submitLabel={isUpdate ? t("audit-logs.update") : t("audit-logs.create-stream")}
        />
      </form>
    </FormProvider>
  );
};
