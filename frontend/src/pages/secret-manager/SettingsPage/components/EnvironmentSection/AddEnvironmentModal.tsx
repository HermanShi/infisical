import { useMemo } from "react";
import { Controller, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { zodResolver } from "@hookform/resolvers/zod";
import slugify from "@sindresorhus/slugify";
import { z } from "zod";

import { createNotification } from "@app/components/notifications";
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  Input
} from "@app/components/v3";
import { useProject } from "@app/context";
import { useCreateWsEnvironment } from "@app/hooks/api";
import { ProjectEnv } from "@app/hooks/api/projects/types";

type Props = {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  onComplete?: (environment: ProjectEnv) => void;
};

type TTranslate = (key: string, options?: Record<string, unknown>) => string;

const buildSchema = (t: TTranslate) =>
  z.object({
    environmentName: z.string().min(1, { message: t("settings-tabs.env.name-min") }),
    environmentSlug: z
      .string()
      .trim()
      .min(1, {
        message: t("settings-tabs.env.slug-min", { field: t("settings-tabs.env.slug"), min: 1 })
      })
      .max(64, {
        message: t("settings-tabs.env.slug-max-many", {
          field: t("settings-tabs.env.slug"),
          max: 64
        })
      })
      .refine((v) => slugify(v, { lowercase: true }) === v, {
        message: t("settings-tabs.env.slug-charset", { field: t("settings-tabs.env.slug") })
      })
  });

export type FormData = z.infer<ReturnType<typeof buildSchema>>;

export const AddEnvironmentModal = ({ isOpen, onOpenChange, onComplete }: Props) => {
  const { t } = useTranslation();
  const schema = useMemo(() => buildSchema(t), [t]);
  const { currentProject } = useProject();
  const { mutateAsync, isPending } = useCreateWsEnvironment();
  const {
    control,
    handleSubmit,
    setValue,
    getValues,
    reset,
    formState: { dirtyFields }
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      environmentName: "",
      environmentSlug: ""
    }
  });

  const onFormSubmit = async ({ environmentName, environmentSlug }: FormData) => {
    if (!currentProject?.id) return;

    const env = await mutateAsync({
      projectId: currentProject.id,
      name: environmentName,
      slug: environmentSlug
    });

    createNotification({
      text: t("settings-tabs.env.created"),
      type: "success"
    });

    if (onComplete) onComplete(env);
    onOpenChange(false);
    reset();
  };

  const handleEnvironmentNameChange = () => {
    if (dirtyFields.environmentSlug) return;

    const value = getValues("environmentName");
    setValue("environmentSlug", slugify(value, { lowercase: true }));
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        onOpenChange(open);
        if (!open) reset();
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("settings-tabs.env.create-title")}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(onFormSubmit)} className="flex flex-col gap-6">
          <Controller
            control={control}
            name="environmentName"
            render={({ field: { onChange, ...field }, fieldState: { error } }) => (
              <Field>
                <FieldLabel htmlFor="environmentName">{t("settings-tabs.env.name")}</FieldLabel>
                <Input
                  id="environmentName"
                  isError={Boolean(error)}
                  {...field}
                  onChange={(e) => {
                    onChange(e);
                    handleEnvironmentNameChange();
                  }}
                />
                <FieldError>{error?.message}</FieldError>
              </Field>
            )}
          />
          <Controller
            control={control}
            name="environmentSlug"
            render={({ field, fieldState: { error } }) => (
              <Field>
                <FieldLabel htmlFor="environmentSlug">{t("settings-tabs.env.slug")}</FieldLabel>
                <Input id="environmentSlug" isError={Boolean(error)} {...field} />
                <FieldError>{error?.message}</FieldError>
                <FieldDescription>{t("settings-tabs.env.slug-help")}</FieldDescription>
              </Field>
            )}
          />
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="ghost" type="button">
                {t("settings-tabs.env.cancel")}
              </Button>
            </DialogClose>
            <Button type="submit" variant="project" isPending={isPending} isDisabled={isPending}>
              {t("settings-tabs.env.create")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
