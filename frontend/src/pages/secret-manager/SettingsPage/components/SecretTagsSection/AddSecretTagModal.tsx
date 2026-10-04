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
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  FieldError,
  FieldLabel,
  Input
} from "@app/components/v3";
import { useProject } from "@app/context";
import { useCreateWsTag } from "@app/hooks/api";
import { UsePopUpState } from "@app/hooks/usePopUp";

const createSchema = (t: (key: string, options?: Record<string, unknown>) => string) => {
  const field = t("settings-tabs.tags.slug-field");
  return z.object({
    slug: z
      .string()
      .trim()
      .min(1, { message: t("settings-tabs.tags.slug-min", { field, min: 1 }) })
      .max(64, { message: t("settings-tabs.tags.slug-max-plural", { field, max: 64 }) })
      .refine((value) => slugify(value, { lowercase: true }) === value, {
        message: t("settings-tabs.tags.slug-chars", { field })
      })
  });
};

export type FormData = z.infer<ReturnType<typeof createSchema>>;

type Props = {
  popUp: UsePopUpState<["CreateSecretTag", "deleteTagConfirmation"]>;
  handlePopUpClose: (
    popUpName: keyof UsePopUpState<["CreateSecretTag", "deleteTagConfirmation"]>
  ) => void;
  handlePopUpToggle: (
    popUpName: keyof UsePopUpState<["CreateSecretTag", "deleteTagConfirmation"]>,
    state?: boolean
  ) => void;
};

export const AddSecretTagModal = ({ popUp, handlePopUpClose, handlePopUpToggle }: Props) => {
  const { t } = useTranslation();
  const { currentProject } = useProject();
  const createWsTag = useCreateWsTag();
  const {
    control,
    reset,
    handleSubmit,
    formState: { isSubmitting }
  } = useForm<FormData>({
    resolver: zodResolver(createSchema(t))
  });

  const onFormSubmit = async ({ slug }: FormData) => {
    if (!currentProject?.id) return;

    await createWsTag.mutateAsync({
      projectId: currentProject?.id,
      tagSlug: slug,
      tagColor: ""
    });

    handlePopUpClose("CreateSecretTag");

    createNotification({
      text: t("settings-tabs.tags.created"),
      type: "success"
    });
    reset();
  };

  return (
    <Dialog
      open={popUp?.CreateSecretTag?.isOpen}
      onOpenChange={(open) => {
        handlePopUpToggle("CreateSecretTag", open);
        if (!open) reset();
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {t("settings-tabs.tags.add-title", { project: currentProject?.name ?? "" })}
          </DialogTitle>
          <DialogDescription>{t("settings-tabs.tags.add-desc")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onFormSubmit)} className="flex flex-col gap-6">
          <Controller
            control={control}
            name="slug"
            defaultValue=""
            render={({ field, fieldState: { error } }) => (
              <Field>
                <FieldLabel htmlFor="tagSlug">{t("settings-tabs.tags.slug-field")}</FieldLabel>
                <Input
                  id="tagSlug"
                  placeholder={t("settings-tabs.tags.slug-placeholder")}
                  isError={Boolean(error)}
                  {...field}
                />
                <FieldError>{error?.message}</FieldError>
              </Field>
            )}
          />
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="ghost" type="button">
                {t("settings-tabs.tags.cancel")}
              </Button>
            </DialogClose>
            <Button
              type="submit"
              variant="project"
              isPending={isSubmitting}
              isDisabled={isSubmitting}
            >
              {t("settings-tabs.tags.create-action")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
