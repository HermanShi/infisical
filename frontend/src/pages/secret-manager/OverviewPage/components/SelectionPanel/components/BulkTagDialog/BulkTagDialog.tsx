import { useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { subject } from "@casl/ability";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";

import { createNotification } from "@app/components/notifications";
import {
  Button,
  CreatableSelect,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  FieldContent,
  FieldDescription,
  FieldLabel,
  Toggle
} from "@app/components/v3";
import { ProjectPermissionActions, ProjectPermissionSub, useProjectPermission } from "@app/context";
import { ProjectPermissionSecretActions } from "@app/context/ProjectPermissionContext/types";
import { useCreateWsTag, useGetWsTags, useUpdateSecretBatch } from "@app/hooks/api";
import { ProjectEnv } from "@app/hooks/api/projects/types";
import { SecretType, SecretV3RawSanitized } from "@app/hooks/api/secrets/types";
import { slugSchema } from "@app/lib/schemas";

import { BulkSelectionTable } from "../BulkSelectionTable";

const formSchema = (selectTagMessage: string) =>
  z.object({
    tags: z.array(z.object({ label: z.string(), value: z.string() })).min(1, selectTagMessage),
    isReplaceMode: z.boolean().default(false)
  });

type TFormSchema = z.infer<ReturnType<typeof formSchema>>;

type Props = {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  projectId: string;
  secretPath: string;
  secrets: Record<string, Record<string, SecretV3RawSanitized>>;
  environments: ProjectEnv[];
  visibleEnvs: ProjectEnv[];
  onComplete: () => void;
};

type ContentProps = Omit<Props, "isOpen" | "onOpenChange"> & {
  onClose: () => void;
};

const BulkTagDialogContent = ({
  projectId,
  secretPath,
  secrets,
  environments,
  visibleEnvs,
  onComplete,
  onClose
}: ContentProps) => {
  const { t } = useTranslation();
  const { permission } = useProjectPermission();
  const { mutateAsync: updateSecretBatch } = useUpdateSecretBatch();
  const { mutateAsync: createWsTag } = useCreateWsTag();

  const canReadTags = permission.can(ProjectPermissionActions.Read, ProjectPermissionSub.Tags);
  const canAddTags = permission.can(ProjectPermissionActions.Create, ProjectPermissionSub.Tags);

  const { data: projectTags, isPending: isTagsLoading } = useGetWsTags(
    canReadTags ? projectId : ""
  );

  const [isSubmitting, setIsSubmitting] = useState(false);

  const {
    handleSubmit,
    control,
    setValue,
    getValues,
    watch,
    formState: { isValid }
  } = useForm<TFormSchema>({
    defaultValues: {
      tags: [],
      isReplaceMode: false
    },
    resolver: zodResolver(formSchema(t("secret-actions.selection.select-tag")))
  });

  const isReplaceMode = watch("isReplaceMode");

  const selectedResources = useMemo(
    () =>
      Object.entries(secrets).map(([name, envRecord]) => ({
        type: "secret" as const,
        name,
        envSlugs: new Set(Object.keys(envRecord))
      })),
    [secrets]
  );

  const tagOptions = useMemo(
    () => projectTags?.map((tag) => ({ label: tag.slug, value: tag.id })),
    [projectTags]
  );

  const handleCreateTag = async (inputValue: string) => {
    const parsedSlug = slugSchema().safeParse(inputValue);
    if (!parsedSlug.success) return;

    const newTag = await createWsTag({
      projectId,
      tagSlug: parsedSlug.data,
      tagColor: ""
    });
    const currentTags = getValues("tags");
    setValue("tags", [...currentTags, { label: newTag.slug, value: newTag.id }], {
      shouldDirty: true,
      shouldValidate: true
    });
  };

  const onSubmit = async (data: TFormSchema) => {
    setIsSubmitting(true);

    try {
      const selectedTagIds = data.tags.map((tag) => tag.value);

      // Group secrets by environment
      const secretsByEnv = Object.values(secrets).reduce<Record<string, SecretV3RawSanitized[]>>(
        (acc, secretRecord) => {
          Object.entries(secretRecord).forEach(([envSlug, secret]) => {
            const canEditSecret = permission.can(
              ProjectPermissionSecretActions.Edit,
              subject(ProjectPermissionSub.Secrets, {
                environment: envSlug,
                secretPath,
                secretName: secret.key,
                secretTags: (secret.tags || []).map((tag) => tag.slug)
              })
            );
            if (!canEditSecret) return;

            if (!acc[envSlug]) acc[envSlug] = [];
            acc[envSlug].push(secret);
          });
          return acc;
        },
        {}
      );

      const envSlugs = Object.keys(secretsByEnv);

      if (envSlugs.length === 0) {
        createNotification({
          type: "info",
          text: t("secret-actions.selection.no-access-tag")
        });
        return;
      }

      let hasApprovalRequest = false;
      let hasDirectUpdate = false;

      const results = await Promise.allSettled(
        envSlugs.map(async (envSlug) => {
          const envSecrets = secretsByEnv[envSlug];

          const secretUpdates = envSecrets.map((secret) => {
            let tagIds: string[];
            if (data.isReplaceMode) {
              tagIds = selectedTagIds;
            } else {
              const existingTagIds = (secret.tags || []).map((tag) => tag.id);
              tagIds = [...new Set([...existingTagIds, ...selectedTagIds])];
            }

            return {
              secretKey: secret.key,
              type: SecretType.Shared,
              tagIds
            };
          });

          const result = await updateSecretBatch({
            projectId,
            environment: envSlug,
            secretPath,
            secrets: secretUpdates
          });

          if (result && "approval" in result) {
            hasApprovalRequest = true;
          } else {
            hasDirectUpdate = true;
          }

          return { environment: envSlug };
        })
      );

      const allSucceeded = results.every((r) => r.status === "fulfilled");
      const someSucceeded = results.some((r) => r.status === "fulfilled");

      const failedEnvs = environments
        .filter(
          (env) =>
            !results.some((r) => r.status === "fulfilled" && r.value.environment === env.slug)
        )
        .filter((env) => secretsByEnv[env.slug])
        .map((env) => env.name);

      if (allSucceeded) {
        onClose();
        onComplete();
        if (hasDirectUpdate && hasApprovalRequest) {
          createNotification({
            type: "info",
            text: t("secret-actions.selection.tags-updated-approval")
          });
        } else if (hasApprovalRequest) {
          createNotification({
            type: "info",
            text: t("secret-actions.selection.tag-approval")
          });
        } else {
          createNotification({
            type: "success",
            text: t("secret-actions.selection.tags-updated")
          });
        }
      } else if (someSucceeded) {
        createNotification({
          type: "warning",
          text: t("secret-actions.selection.tag-partial", { environments: failedEnvs.join(", ") })
        });
      } else {
        createNotification({
          type: "error",
          text: t("secret-actions.selection.tag-failed")
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const selectedSecretCount = Object.keys(secrets).length;

  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <form
      className="flex min-h-0 min-w-0 flex-1 flex-col gap-6"
      onSubmit={handleSubmit(onSubmit)}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.preventDefault();
      }}
    >
      <DialogHeader>
        <DialogTitle>{t("secret-actions.selection.bulk-tag")}</DialogTitle>
        <DialogDescription>
          {t("secret-actions.selection.apply-tags-count", {
            count: selectedSecretCount
          })}
        </DialogDescription>
      </DialogHeader>
      {selectedResources.length > 0 && (
        <BulkSelectionTable action="tag" items={selectedResources} environments={visibleEnvs} />
      )}

      <div className="flex shrink-0 flex-col gap-4">
        <Field>
          <FieldLabel>{t("secret-actions.selection.tags")}</FieldLabel>
          <FieldContent>
            <Controller
              name="tags"
              control={control}
              render={({ field }) => (
                <CreatableSelect
                  isMulti
                  noOptionsMessage={({ inputValue }) =>
                    inputValue && !slugSchema().safeParse(inputValue).success
                      ? t("secret-actions.selection.tag-slug")
                      : t("secret-actions.selection.no-tags-match")
                  }
                  isLoading={isTagsLoading}
                  placeholder={t("secret-actions.selection.select-or-create-tags")}
                  options={tagOptions}
                  value={field.value}
                  onChange={(newValue) => field.onChange(newValue)}
                  onCreateOption={handleCreateTag}
                  isValidNewOption={(inputValue) =>
                    !canAddTags
                      ? false
                      : slugSchema().safeParse(inputValue).success &&
                        !projectTags?.map((tag) => tag.slug).includes(inputValue)
                  }
                />
              )}
            />
          </FieldContent>
        </Field>
        <Field>
          <div className="flex items-center gap-3">
            <Controller
              name="isReplaceMode"
              control={control}
              render={({ field }) => (
                <Toggle
                  variant="project"
                  id="replace-tags-toggle"
                  checked={field.value}
                  onCheckedChange={field.onChange}
                />
              )}
            />
            <FieldLabel htmlFor="replace-tags-toggle" className="mb-0 cursor-pointer">
              {t("secret-actions.selection.replace-tags")}
            </FieldLabel>
          </div>
          <FieldDescription>
            {isReplaceMode
              ? t("secret-actions.selection.replace-tags-description")
              : t("secret-actions.selection.add-tags-description")}
          </FieldDescription>
        </Field>
      </div>
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="ghost" size="sm">
            {t("secret-actions.selection.cancel")}
          </Button>
        </DialogClose>
        <Button
          type="submit"
          variant="project"
          size="sm"
          isPending={isSubmitting}
          isDisabled={!isValid}
        >
          {t("secret-actions.selection.apply-tags")}
        </Button>
      </DialogFooter>
    </form>
  );
};

export const BulkTagDialog = ({ isOpen, onOpenChange, ...contentProps }: Props) => {
  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      {isOpen && (
        <DialogContent
          className="max-w-3xl [&>*]:min-w-0"
          overlayClassName="bg-black/10 supports-backdrop-filter:backdrop-blur-xs"
        >
          <BulkTagDialogContent {...contentProps} onClose={() => onOpenChange(false)} />
        </DialogContent>
      )}
    </Dialog>
  );
};
