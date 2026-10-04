import { useMemo } from "react";
import { Controller, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";

import { createNotification } from "@app/components/notifications";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Field,
  FieldError,
  FieldLabel,
  Input
} from "@app/components/v3";
import { useProject, useProjectPermission } from "@app/context";
import { useUpdateProject } from "@app/hooks/api";
import { ProjectMembershipRole } from "@app/hooks/api/roles/types";

type TTranslate = (key: string, options?: Record<string, unknown>) => string;

const buildFormSchema = (t: TTranslate) =>
  z.object({
    pitVersionLimit: z.coerce
      .number({ invalid_type_error: t("settings-tabs.retention.invalid") })
      .min(1, { message: t("settings-tabs.retention.min") })
      .max(100, { message: t("settings-tabs.retention.max") })
  });

type TForm = z.infer<ReturnType<typeof buildFormSchema>>;

export const PointInTimeVersionLimitSection = () => {
  const { t } = useTranslation();
  const formSchema = useMemo(() => buildFormSchema(t), [t]);
  const { mutateAsync: updateProject } = useUpdateProject();

  const { currentProject, projectId } = useProject();
  const { hasProjectRole } = useProjectPermission();

  const {
    control,
    formState: { isSubmitting, isDirty },
    handleSubmit
  } = useForm<TForm>({
    resolver: zodResolver(formSchema),
    values: {
      pitVersionLimit: currentProject?.pitVersionLimit || 10
    }
  });

  if (!currentProject) return null;

  const handleVersionLimitSubmit = async ({ pitVersionLimit }: TForm) => {
    await updateProject({
      pitVersionLimit,
      projectId
    });

    createNotification({
      text: t("settings-tabs.retention.updated"),
      type: "success"
    });
  };

  const isAdmin = hasProjectRole(ProjectMembershipRole.Admin);
  return (
    <Card className="mb-6">
      <CardHeader>
        <CardTitle>{t("settings-tabs.retention.title")}</CardTitle>
        <CardDescription>{t("settings-tabs.retention.description")}</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(handleVersionLimitSubmit)} autoComplete="off">
          <Controller
            control={control}
            defaultValue={0}
            name="pitVersionLimit"
            render={({ field, fieldState: { error } }) => (
              <Field className="max-w-xs">
                <FieldLabel htmlFor="pitVersionLimit">
                  {t("settings-tabs.retention.label")}
                </FieldLabel>
                <Input
                  id="pitVersionLimit"
                  type="number"
                  min={1}
                  step={1}
                  isError={Boolean(error)}
                  disabled={!isAdmin}
                  {...field}
                />
                <FieldError>{error?.message}</FieldError>
              </Field>
            )}
          />
          <Button
            className="mt-4"
            variant="project"
            type="submit"
            isPending={isSubmitting}
            isDisabled={!isAdmin || !isDirty}
          >
            {t("settings-tabs.encryption.save")}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
};
