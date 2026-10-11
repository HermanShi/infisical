import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";

import { createNotification } from "@app/components/notifications";
import { ProjectPermissionCan } from "@app/components/permissions";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  CopyButton,
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
  Input,
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  TextArea
} from "@app/components/v3";
import { ProjectPermissionActions, ProjectPermissionSub, useProject } from "@app/context";
import { useUpdateProject } from "@app/hooks/api";

const buildFormSchema = (t: (key: string) => string) =>
  z.object({
    name: z
      .string()
      .min(1, t("settings.project-general.name-required"))
      .max(64, t("settings.project-general.name-too-long")),
    slug: z
      .string()
      .min(1, t("settings.project-general.name-required"))
      .max(64, t("settings.project-general.name-too-long"))
      .regex(/^[a-z0-9]+(?:[_-][a-z0-9]+)*$/, t("settings.project-general.slug-invalid")),
    description: z
      .string()
      .trim()
      .max(1024, t("settings.project-general.description-too-long"))
      .optional()
  });

type BaseFormData = z.infer<ReturnType<typeof buildFormSchema>>;

export const ProjectOverviewChangeSection = () => {
  const { t } = useTranslation();
  const { currentProject } = useProject();
  const { mutateAsync, isPending } = useUpdateProject();
  const {
    handleSubmit,
    control,
    reset,
    formState: { isDirty }
  } = useForm<BaseFormData>({ resolver: zodResolver(buildFormSchema(t)) });

  useEffect(() => {
    if (currentProject) {
      reset({
        name: currentProject.name,
        slug: currentProject.slug,
        description: currentProject.description ?? ""
      });
    }
  }, [currentProject, reset]);

  const onFormSubmit = async (data: BaseFormData) => {
    if (!currentProject?.id) return;

    await mutateAsync({
      projectId: currentProject.id,
      newProjectName: data.name,
      newProjectDescription: data.description,
      newSlug: data.slug
    });

    createNotification({
      text: t("settings.project-general.updated"),
      type: "success"
    });
    reset(data);
  };

  return (
    <form onSubmit={handleSubmit(onFormSubmit)} className="mb-6">
      <Card className="gap-0 overflow-hidden p-0">
        <CardHeader className="p-6">
          <CardTitle className="font-alliance">
            {t("settings.project-general.overview-title")}
          </CardTitle>
          <CardDescription>{t("settings.project-general.overview-description")}</CardDescription>
        </CardHeader>
        <CardContent className="max-w-md px-6 pb-6">
          <FieldGroup>
            <ProjectPermissionCan
              I={ProjectPermissionActions.Edit}
              a={ProjectPermissionSub.Project}
            >
              {(isAllowed) => (
                <Controller
                  defaultValue=""
                  render={({ field, fieldState: { error } }) => (
                    <Field data-invalid={Boolean(error)}>
                      <FieldLabel htmlFor="project-name">
                        {t("settings.project-general.project-name")}
                      </FieldLabel>
                      <Input
                        id="project-name"
                        placeholder={t("settings.project-general.project-name")}
                        {...field}
                        disabled={!isAllowed || isPending}
                        isError={Boolean(error)}
                        autoComplete="off"
                        name="project-name"
                      />
                      <FieldError>{error?.message}</FieldError>
                    </Field>
                  )}
                  control={control}
                  name="name"
                />
              )}
            </ProjectPermissionCan>

            <ProjectPermissionCan
              I={ProjectPermissionActions.Edit}
              a={ProjectPermissionSub.Project}
            >
              {(isAllowed) => (
                <Controller
                  defaultValue=""
                  render={({ field, fieldState: { error } }) => (
                    <Field data-invalid={Boolean(error)}>
                      <FieldLabel htmlFor="project-slug">
                        {t("settings.project-general.project-slug")}
                      </FieldLabel>
                      <InputGroup>
                        <InputGroupInput
                          id="project-slug"
                          placeholder="project-slug"
                          {...field}
                          disabled={!isAllowed || isPending}
                          isError={Boolean(error)}
                          autoComplete="off"
                          name="project-slug"
                        />
                        <InputGroupAddon align="inline-end">
                          <CopyButton
                            value={field.value}
                            ariaLabel={t("settings.project-general.copy-slug")}
                          />
                        </InputGroupAddon>
                      </InputGroup>
                      <FieldError>{error?.message}</FieldError>
                    </Field>
                  )}
                  control={control}
                  name="slug"
                />
              )}
            </ProjectPermissionCan>

            <Field>
              <FieldLabel htmlFor="project-id">
                {t("settings.project-general.project-id")}
              </FieldLabel>
              <InputGroup>
                <InputGroupInput
                  id="project-id"
                  value={currentProject?.id ?? ""}
                  readOnly
                  className="font-mono text-muted"
                />
                <InputGroupAddon align="inline-end">
                  <CopyButton
                    value={currentProject?.id ?? ""}
                    ariaLabel={t("settings.project-general.copy-id")}
                  />
                </InputGroupAddon>
              </InputGroup>
            </Field>

            <ProjectPermissionCan
              I={ProjectPermissionActions.Edit}
              a={ProjectPermissionSub.Project}
            >
              {(isAllowed) => (
                <Controller
                  defaultValue=""
                  render={({ field, fieldState: { error } }) => (
                    <Field data-invalid={Boolean(error)}>
                      <FieldLabel htmlFor="project-description">
                        {t("settings.project-general.project-description")}
                      </FieldLabel>
                      <TextArea
                        id="project-description"
                        placeholder={t("settings.project-general.project-description")}
                        {...field}
                        rows={3}
                        className="resize-none"
                        disabled={!isAllowed || isPending}
                        isError={Boolean(error)}
                      />
                      <FieldError>{error?.message}</FieldError>
                    </Field>
                  )}
                  control={control}
                  name="description"
                />
              )}
            </ProjectPermissionCan>
          </FieldGroup>
        </CardContent>
        <CardFooter className="min-h-8 justify-end border-t border-neutral/15 bg-neutral/5 p-4">
          <ProjectPermissionCan I={ProjectPermissionActions.Edit} a={ProjectPermissionSub.Project}>
            {(isAllowed) => (
              <Button
                variant="project"
                size="sm"
                type="submit"
                isPending={isPending}
                isDisabled={!isAllowed || !isDirty}
              >
                {t("settings.project-general.save-changes")}
              </Button>
            )}
          </ProjectPermissionCan>
        </CardFooter>
      </Card>
    </form>
  );
};
