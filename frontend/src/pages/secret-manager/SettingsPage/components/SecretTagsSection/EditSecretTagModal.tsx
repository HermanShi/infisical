import { useEffect, useMemo } from "react";
import { Controller, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { zodResolver } from "@hookform/resolvers/zod";
import slugify from "@sindresorhus/slugify";
import { z } from "zod";

import { createNotification } from "@app/components/notifications";
import {
  Button,
  ColorPicker,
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
import { useUpdateWsTag } from "@app/hooks/api";
import { WsTag } from "@app/hooks/api/tags/types";

type TTranslate = (key: string, options?: Record<string, unknown>) => string;

const createSchema = (t: TTranslate) => {
  const field = t("settings-tabs.tags.slug-field");
  return z.object({
    slug: z
      .string()
      .trim()
      .min(1, { message: t("settings-tabs.tags.slug-min", { field, min: 1 }) })
      .max(64, { message: t("settings-tabs.tags.slug-max-plural", { field, max: 64 }) })
      .refine((value) => slugify(value, { lowercase: true }) === value, {
        message: t("settings-tabs.tags.slug-chars", { field })
      }),
    color: z
      .string()
      .trim()
      .refine((value) => value === "" || /^#[0-9A-Fa-f]{6}$/.test(value), {
        message: t("settings-tabs.tags.color-invalid")
      })
  });
};

type FormData = z.infer<ReturnType<typeof createSchema>>;

type Props = {
  tag?: WsTag;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
};

export const EditSecretTagModal = ({ tag, isOpen, onOpenChange }: Props) => {
  const { t } = useTranslation();
  const schema = useMemo(() => createSchema(t), [t]);
  const { currentProject } = useProject();
  const updateWsTag = useUpdateWsTag();
  const {
    control,
    reset,
    handleSubmit,
    formState: { isSubmitting }
  } = useForm<FormData>({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (isOpen && tag) reset({ slug: tag.slug, color: tag.color ?? "" });
  }, [isOpen, reset, tag]);

  const onFormSubmit = async ({ slug, color }: FormData) => {
    if (!currentProject?.id || !tag) return;

    await updateWsTag.mutateAsync({
      projectId: currentProject.id,
      tagID: tag.id,
      tagSlug: slug,
      tagColor: color
    });

    onOpenChange(false);
    createNotification({ text: t("settings-tabs.tags.updated"), type: "success" });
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
          <DialogTitle>{t("settings-tabs.tags.edit-title")}</DialogTitle>
          <DialogDescription>{t("settings-tabs.tags.edit-desc")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onFormSubmit)} className="flex flex-col gap-6">
          <Controller
            control={control}
            name="slug"
            render={({ field, fieldState: { error } }) => (
              <Field>
                <FieldLabel htmlFor="edit-tag-slug">
                  {t("settings-tabs.tags.slug-field")}
                </FieldLabel>
                <Input
                  id="edit-tag-slug"
                  placeholder={t("settings-tabs.tags.slug-placeholder")}
                  isError={Boolean(error)}
                  {...field}
                />
                <FieldError>{error?.message}</FieldError>
              </Field>
            )}
          />
          <Controller
            control={control}
            name="color"
            render={({ field, fieldState: { error } }) => (
              <Field>
                <FieldLabel>{t("settings-tabs.tags.color")}</FieldLabel>
                <ColorPicker {...field} isError={Boolean(error)} />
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
              isDisabled={isSubmitting || !tag}
            >
              {t("settings-tabs.tags.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
