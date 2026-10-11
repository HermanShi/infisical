import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { Trans, useTranslation } from "react-i18next";
import { subject } from "@casl/ability";
import { zodResolver } from "@hookform/resolvers/zod";
import { LockIcon, TriangleAlertIcon } from "lucide-react";
import { z } from "zod";

import { createNotification } from "@app/components/notifications";
import {
  Button,
  DialogClose,
  DialogFooter,
  Field,
  FieldContent,
  FieldError,
  FieldLabel,
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from "@app/components/v3";
import { ProjectPermissionSub, useProject, useProjectPermission } from "@app/context";
import { ProjectPermissionSecretActions } from "@app/context/ProjectPermissionContext/types";
import { useToggle } from "@app/hooks";
import { useUpdateSecretV3 } from "@app/hooks/api";
import { SecretType, SecretV3RawSanitized } from "@app/hooks/api/types";
import { hasSecretReadValueOrDescribePermission } from "@app/lib/fn/permission";

enum SecretActionType {
  Created = "created",
  Modified = "modified",
  Deleted = "deleted"
}

type Props = {
  secretKey: string;
  secretPath: string;
  environments: { name: string; slug: string }[];
  getSecretByKey: (slug: string, key: string) => SecretV3RawSanitized | undefined;
};

const buildFormSchema = (message: string) =>
  z.object({
    key: z.string().trim().min(1, { message })
  });

type TFormSchema = z.infer<ReturnType<typeof buildFormSchema>>;

function SecretRenameForm({ environments, getSecretByKey, secretKey, secretPath }: Props) {
  const { t } = useTranslation();
  const { currentProject, projectId } = useProject();
  const { permission } = useProjectPermission();

  const secrets = environments.map((env) => getSecretByKey(env.slug, secretKey));

  const isReadOnly = environments.some((env) => {
    const environment = env.slug;
    const secretDetails = getSecretByKey(environment, secretKey);
    const secretPermissionSubject = subject(ProjectPermissionSub.Secrets, {
      environment,
      secretPath,
      secretName: secretKey,
      secretTags: (secretDetails?.tags || []).map((i) => i.slug)
    });
    const isSecretInEnvReadOnly =
      hasSecretReadValueOrDescribePermission(
        permission,
        ProjectPermissionSecretActions.DescribeSecret,
        secretPermissionSubject
      ) && permission.cannot(ProjectPermissionSecretActions.Edit, secretPermissionSubject);
    if (isSecretInEnvReadOnly) {
      return true;
    }
    return false;
  });

  const isOverriden = secrets.some(
    (secret) =>
      secret?.overrideAction === SecretActionType.Created ||
      secret?.overrideAction === SecretActionType.Modified
  );

  const [isSecNameCopied, setIsSecNameCopied] = useToggle(false);

  const { mutateAsync: updateSecretV3 } = useUpdateSecretV3();

  const {
    handleSubmit,
    control,
    watch,
    formState: { isDirty, isSubmitting }
  } = useForm<TFormSchema>({
    defaultValues: { key: secretKey },
    values: { key: secretKey },
    resolver: zodResolver(buildFormSchema(t("secret-row.secret-key-required")))
  });

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (isSecNameCopied) {
      timer = setTimeout(() => setIsSecNameCopied.off(), 2000);
    }
    return () => clearTimeout(timer);
  }, [isSecNameCopied]);

  const handleFormSubmit = async (data: TFormSchema) => {
    if (!data.key) {
      createNotification({
        type: "error",
        text: t("secret-row.name-empty")
      });
      return;
    }

    const promises = secrets
      .filter((secret) => !!secret)
      .map((secret) => {
        if (!secret) return null;

        return updateSecretV3({
          environment: secret?.env,
          projectId,
          secretPath,
          secretKey: secret.key,
          type: SecretType.Shared,
          newSecretName: data.key
        });
      });

    await Promise.all(promises)
      .then(() => {
        createNotification({
          type: "success",
          text: t("secret-row.renamed")
        });
      })
      .catch(() => {
        createNotification({
          type: "error",
          text: t("secret-row.rename-failed")
        });
      });
  };

  const currentSecretValue = watch("key");

  return (
    <form className="flex flex-col gap-6" onSubmit={handleSubmit(handleFormSubmit)}>
      <Controller
        name="key"
        control={control}
        render={({ field, fieldState: { error } }) => (
          <Field data-invalid={Boolean(error)}>
            <FieldLabel htmlFor="secret-name">{t("secret-row.name")}</FieldLabel>
            <FieldContent>
              <InputGroup>
                <InputGroupInput
                  id="secret-name"
                  autoComplete="off"
                  {...field}
                  readOnly={isReadOnly || secrets.filter(Boolean).length === 0}
                  disabled={isOverriden}
                  aria-invalid={Boolean(error)}
                  onChange={(event) => {
                    const value = currentProject?.autoCapitalization
                      ? event.currentTarget.value.toUpperCase()
                      : event.currentTarget.value;
                    field.onChange(value);
                  }}
                />
                {(isReadOnly || isOverriden) && (
                  <InputGroupAddon align="inline-end">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button type="button" aria-label={t("secret-row.why-read-only")}>
                          <LockIcon />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent>{t("secret-row.read-only")}</TooltipContent>
                    </Tooltip>
                  </InputGroupAddon>
                )}
                {!isReadOnly &&
                  !isOverriden &&
                  currentSecretValue?.trim()?.includes(" ") &&
                  currentSecretValue?.trim() !== secretKey && (
                    <InputGroupAddon align="inline-end">
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button type="button" aria-label={t("secret-row.about-whitespace")}>
                            <TriangleAlertIcon className="text-warning" />
                          </button>
                        </TooltipTrigger>
                        <TooltipContent className="max-w-72">
                          <Trans
                            i18nKey="secret-row.whitespace-warning"
                            values={{ encoded: encodeURIComponent(secretKey.trim()) }}
                            components={{
                              1: <code className="rounded-sm bg-container px-1 py-0.5" />
                            }}
                          />
                        </TooltipContent>
                      </Tooltip>
                    </InputGroupAddon>
                  )}
              </InputGroup>
              <FieldError>{error?.message}</FieldError>
            </FieldContent>
          </Field>
        )}
      />
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="ghost">{t("secret-row.cancel")}</Button>
        </DialogClose>
        <Button
          type="submit"
          isDisabled={isSubmitting || !isDirty}
          isPending={isSubmitting}
          variant="project"
        >
          {t("secret-row.update-name")}
        </Button>
      </DialogFooter>
    </form>
  );
}

export default SecretRenameForm;
