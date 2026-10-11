import { useEffect, useRef } from "react";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { subject } from "@casl/ability";
import { zodResolver } from "@hookform/resolvers/zod";
import { PlusIcon, TrashIcon } from "lucide-react";
import { twMerge } from "tailwind-merge";
import { z } from "zod";

import { createNotification } from "@app/components/notifications";
import {
  Button,
  Field,
  FieldContent,
  FieldError,
  FieldLabel,
  IconButton,
  Input,
  Toggle
} from "@app/components/v3";
import { useProject, useProjectPermission } from "@app/context";
import {
  ProjectPermissionSecretActions,
  ProjectPermissionSub
} from "@app/context/ProjectPermissionContext/types";
import { useUpdateSecretV3 } from "@app/hooks/api";
import { SecretType } from "@app/hooks/api/types";

const formSchema = (keyRequired: string, enforceEncryption?: boolean) =>
  z.object({
    metadata: z.array(
      z.object({
        key: z.string().min(1, keyRequired),
        value: z.string(),
        isEncrypted: enforceEncryption ? z.literal(true) : z.boolean().default(false)
      })
    )
  });

type TFormSchema = z.infer<ReturnType<typeof formSchema>>;

type Props = {
  secretMetadata?: { key: string; value: string; isEncrypted?: boolean }[];
  secretKey: string;
  environment: string;
  secretPath: string;
  onClose?: () => void;
  isBatchMode?: boolean;
  onMetadataChange?: (metadata: { key: string; value: string; isEncrypted?: boolean }[]) => void;
};

export const SecretMetadataForm = ({
  secretMetadata,
  secretKey,
  environment,
  secretPath,
  onClose,
  isBatchMode,
  onMetadataChange
}: Props) => {
  const { t } = useTranslation();
  const { projectId, currentProject } = useProject();
  const { mutateAsync: updateSecretV3, isPending } = useUpdateSecretV3();
  const { permission } = useProjectPermission();

  const canEditSecret = permission.can(
    ProjectPermissionSecretActions.Edit,
    subject(ProjectPermissionSub.Secrets, {
      environment,
      secretPath,
      secretName: secretKey,
      secretTags: ["*"]
    })
  );

  const {
    handleSubmit,
    control,
    watch,
    formState: { isDirty, errors }
  } = useForm<TFormSchema>({
    defaultValues: {
      metadata:
        secretMetadata?.map((m) => ({
          key: m.key,
          value: m.value,
          isEncrypted:
            m.isEncrypted ?? currentProject?.enforceEncryptedSecretManagerSecretMetadata ?? false
        })) ?? []
    },
    resolver: zodResolver(
      formSchema(
        t("secret-row.key-required"),
        currentProject?.enforceEncryptedSecretManagerSecretMetadata
      )
    )
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: "metadata"
  });

  // In batch mode, debounce metadata changes to parent form.
  // Use JSON.stringify as the dependency because watch("metadata") returns the same
  // array reference when nested field values change (typing in key/value inputs).
  const watchedMetadata = watch("metadata");
  const serializedMetadata = JSON.stringify(watchedMetadata);
  const debounceTimer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    if (!isBatchMode) return () => {};

    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current);
    }

    debounceTimer.current = setTimeout(() => {
      onMetadataChange?.(
        watchedMetadata.map((m) => ({ key: m.key, value: m.value, isEncrypted: m.isEncrypted }))
      );
    }, 500);

    return () => {
      if (debounceTimer.current) {
        clearTimeout(debounceTimer.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isBatchMode, serializedMetadata, onMetadataChange]);

  const onSubmit = async (data: TFormSchema) => {
    const result = await updateSecretV3({
      environment,
      projectId,
      secretPath,
      secretKey,
      type: SecretType.Shared,
      secretMetadata: data.metadata.map((m) => ({
        key: m.key,
        value: m.value,
        isEncrypted: m.isEncrypted
      }))
    });

    if ("approval" in result) {
      createNotification({
        type: "info",
        text: t("secret-row.change-sent")
      });
    } else {
      createNotification({
        type: "success",
        text: t("secret-row.metadata-updated")
      });
    }
    onClose?.();
  };

  const nonEncryptedMetadata =
    Array.isArray(errors.metadata) &&
    errors.metadata.some((metadata) => metadata?.isEncrypted?.type === "invalid_literal");

  const metadataFields = (
    <>
      <div>
        <p className="text-sm font-medium">{t("secret-row.metadata")}</p>
        <p className="mt-1 text-xs text-accent">{t("secret-row.metadata-encrypted-hint")}</p>
      </div>
      <div className="flex max-h-64 thin-scrollbar flex-col gap-3 overflow-y-auto rounded-md border border-border bg-container/50 p-4">
        {fields.length === 0 && (
          <p className="text-center text-sm text-muted">{t("secret-row.no-metadata")}</p>
        )}
        {fields.map((field, index) => (
          <div key={field.id} className="flex items-start gap-3">
            <Field className="flex-1">
              {index === 0 && <FieldLabel className="text-xs">{t("secret-row.key")}</FieldLabel>}
              <FieldContent>
                <Controller
                  control={control}
                  name={`metadata.${index}.key`}
                  render={({ field: inputField, fieldState: { error } }) => (
                    <>
                      <Input
                        {...inputField}
                        placeholder={t("secret-row.enter-key")}
                        className="h-8"
                        disabled={!canEditSecret}
                      />
                      <FieldError errors={[error]} />
                    </>
                  )}
                />
              </FieldContent>
            </Field>

            <Field className="flex-1">
              {index === 0 && <FieldLabel className="text-xs">{t("secret-row.value")}</FieldLabel>}
              <FieldContent>
                <Controller
                  control={control}
                  name={`metadata.${index}.value`}
                  render={({ field: inputField, fieldState: { error } }) => (
                    <>
                      <Input
                        {...inputField}
                        placeholder={t("secret-row.enter-value")}
                        className="h-8"
                        disabled={!canEditSecret}
                      />
                      <FieldError errors={[error]} />
                    </>
                  )}
                />
              </FieldContent>
            </Field>

            <Field className="w-10">
              {index === 0 && (
                <FieldLabel className="text-xs">{t("secret-row.encrypt")}</FieldLabel>
              )}
              <Controller
                control={control}
                name={`metadata.${index}.isEncrypted`}
                render={({ field: switchField }) => (
                  <Toggle
                    className="mt-2"
                    variant="project"
                    size="default"
                    checked={switchField.value}
                    onCheckedChange={switchField.onChange}
                    disabled={!canEditSecret}
                  />
                )}
              />
            </Field>

            <IconButton
              variant="ghost"
              size="xs"
              type="button"
              className={twMerge(
                index === 0 ? "mt-6.5" : "mt-0.5",
                "transition-transform hover:text-danger"
              )}
              onClick={() => remove(index)}
              isDisabled={!canEditSecret}
            >
              <TrashIcon className="size-4" />
            </IconButton>
          </div>
        ))}
      </div>

      {nonEncryptedMetadata && (
        <FieldError
          className="text-sm"
          errors={[{ message: t("secret-row.metadata-must-encrypt") }]}
        />
      )}

      {canEditSecret && (
        <Button
          variant="ghost"
          size="xs"
          type="button"
          onClick={() =>
            append({
              key: "",
              value: "",
              isEncrypted: currentProject?.enforceEncryptedSecretManagerSecretMetadata ?? false
            })
          }
        >
          <PlusIcon className="mr-1 size-4" />
          {t("secret-row.add-entry")}
        </Button>
      )}

      {!canEditSecret && (
        <p className="text-muted-foreground text-xs">{t("secret-row.cannot-edit-metadata")}</p>
      )}
    </>
  );

  if (isBatchMode) {
    return (
      <div className="space-y-3">
        {metadataFields}
        <div className="flex justify-end">
          <Button variant="ghost" size="xs" type="button" onClick={onClose}>
            {t("secret-row.close")}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
      {metadataFields}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="xs" type="button" onClick={onClose}>
          Close
        </Button>
        {canEditSecret && (
          <Button
            variant="project"
            size="xs"
            type="submit"
            isDisabled={!isDirty || isPending}
            isPending={isPending}
          >
            {t("secret-row.save-metadata")}
          </Button>
        )}
      </div>
    </form>
  );
};
