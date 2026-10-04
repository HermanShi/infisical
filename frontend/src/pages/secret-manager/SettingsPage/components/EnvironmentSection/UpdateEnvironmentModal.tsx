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
import { useUpdateWsEnvironment } from "@app/hooks/api";
import { UsePopUpState } from "@app/hooks/usePopUp";

type Props = {
  popUp: UsePopUpState<["updateEnv"]>;
  handlePopUpClose: (popUpName: keyof UsePopUpState<["updateEnv"]>) => void;
  handlePopUpToggle: (popUpName: keyof UsePopUpState<["updateEnv"]>, state?: boolean) => void;
};

type TTranslate = (key: string, options?: Record<string, unknown>) => string;

const buildSchema = (t: TTranslate) =>
  z.object({
    name: z.string().min(1, { message: t("settings-tabs.env.name-min") }),
    slug: z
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

export const UpdateEnvironmentModal = ({ popUp, handlePopUpClose, handlePopUpToggle }: Props) => {
  const { t } = useTranslation();
  const schema = useMemo(() => buildSchema(t), [t]);
  const { currentProject } = useProject();
  const { mutateAsync, isPending } = useUpdateWsEnvironment();
  const { control, handleSubmit, reset } = useForm<FormData>({
    resolver: zodResolver(schema),
    values: popUp.updateEnv.data as FormData
  });

  const oldEnvId = (popUp?.updateEnv?.data as { id: string })?.id;

  const onFormSubmit = async ({ name, slug }: FormData) => {
    if (!currentProject?.id) return;

    await mutateAsync({
      projectId: currentProject.id,
      name,
      slug,
      id: oldEnvId
    });

    createNotification({
      text: t("settings-tabs.env.updated"),
      type: "success"
    });

    handlePopUpClose("updateEnv");
  };

  return (
    <Dialog
      open={popUp?.updateEnv?.isOpen}
      onOpenChange={(isOpen) => {
        handlePopUpToggle("updateEnv", isOpen);
        if (!isOpen) reset();
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("settings-tabs.env.update-title")}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(onFormSubmit)} className="flex flex-col gap-6">
          <Controller
            control={control}
            defaultValue=""
            name="name"
            render={({ field, fieldState: { error } }) => (
              <Field>
                <FieldLabel htmlFor="updateEnvName">{t("settings-tabs.env.name")}</FieldLabel>
                <Input
                  id="updateEnvName"
                  isError={Boolean(error)}
                  {...field}
                  autoComplete="off"
                  name="updateEnvName"
                />
                <FieldError>{error?.message}</FieldError>
              </Field>
            )}
          />
          <Controller
            control={control}
            defaultValue=""
            name="slug"
            render={({ field, fieldState: { error } }) => (
              <Field>
                <FieldLabel htmlFor="updateEnvSlug">{t("settings-tabs.env.slug")}</FieldLabel>
                <Input id="updateEnvSlug" isError={Boolean(error)} {...field} />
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
              {t("settings-tabs.env.update")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
