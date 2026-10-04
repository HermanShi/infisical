import { useMemo } from "react";
import { Controller, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { TriangleAlertIcon } from "lucide-react";
import ms from "ms";
import { z } from "zod";

import { TtlFormLabel } from "@app/components/features";
import { createNotification } from "@app/components/notifications";
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  Input,
  TextArea
} from "@app/components/v3";
import { useUpdateAccessRequest } from "@app/hooks/api/accessApproval/mutation";
import { accessApprovalKeys } from "@app/hooks/api/accessApproval/queries";
import { TAccessApprovalRequest } from "@app/hooks/api/accessApproval/types";

type ContentProps = {
  accessRequest: TAccessApprovalRequest;
  onComplete: (request: TAccessApprovalRequest) => void;
  projectSlug: string;
};

type TTranslate = (key: string, options?: Record<string, unknown>) => string;

const buildEditSchema = (t: TTranslate) =>
  z.object({
    temporaryRange: z
      .string()
      .nonempty(t("approvals-page.edit.required"))
      .transform((val, ctx) => {
        const parsedMs = ms(val);

        if (typeof parsedMs !== "number" || parsedMs <= 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: t("approvals-page.edit.duration-invalid")
          });
          return z.NEVER;
        }
        return val;
      }),
    editNote: z.string().nonempty(t("approvals-page.edit.required"))
  });

type FormData = z.infer<ReturnType<typeof buildEditSchema>>;

const Content = ({ accessRequest, onComplete, projectSlug }: ContentProps) => {
  const { t } = useTranslation();
  const editSchema = useMemo(() => buildEditSchema(t), [t]);
  const update = useUpdateAccessRequest();
  const queryClient = useQueryClient();
  const {
    handleSubmit,
    control,
    formState: { isSubmitting }
  } = useForm({
    resolver: zodResolver(editSchema),
    defaultValues: {
      temporaryRange: accessRequest.temporaryRange ?? "1h",
      editNote: ""
    }
  });

  const onSubmit = async (form: FormData) => {
    const request = await update.mutateAsync({
      requestId: accessRequest.id,
      projectSlug,
      ...form
    });
    await queryClient.refetchQueries({
      queryKey: accessApprovalKeys.getAccessApprovalRequestsAllForProject(projectSlug)
    });

    createNotification({
      type: "success",
      text: t("approvals-page.edit.updated")
    });
    onComplete(request);
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      <Alert variant="warning">
        <TriangleAlertIcon />
        <AlertTitle>{t("approvals-page.edit.restart-title")}</AlertTitle>
        <AlertDescription>{t("approvals-page.edit.restart-desc")}</AlertDescription>
      </Alert>
      <Controller
        control={control}
        defaultValue="1h"
        name="temporaryRange"
        render={({ field, fieldState: { error } }) => (
          <Field>
            <FieldLabel htmlFor="temporaryRange">
              <TtlFormLabel label={t("approvals-page.edit.access-duration")} />
            </FieldLabel>
            <Input id="temporaryRange" {...field} isError={Boolean(error?.message)} />
            {!error && (
              <FieldDescription>
                {t("approvals-page.edit.less-than", {
                  duration: accessRequest.isTemporary
                    ? accessRequest.temporaryRange
                    : t("approvals-page.common.permanent")
                })}
              </FieldDescription>
            )}
            <FieldError errors={[error]} />
          </Field>
        )}
      />
      <Controller
        control={control}
        name="editNote"
        render={({ field, fieldState: { error } }) => (
          <Field>
            <FieldLabel htmlFor="editNote">{t("approvals-page.edit.reason")}</FieldLabel>
            <TextArea
              id="editNote"
              className="resize-none!"
              rows={4}
              {...field}
              isError={Boolean(error?.message)}
              placeholder={t("approvals-page.edit.reason-placeholder")}
            />
            <FieldError errors={[error]} />
          </Field>
        )}
      />
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="outline">{t("approvals-page.common.cancel")}</Button>
        </DialogClose>
        <Button type="submit" variant="project" isPending={isSubmitting} isDisabled={isSubmitting}>
          {t("approvals-page.edit.update-request")}
        </Button>
      </DialogFooter>
    </form>
  );
};

type Props = {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  accessRequest?: TAccessApprovalRequest;
  onComplete: (request: TAccessApprovalRequest) => void;
  projectSlug: string;
};

export const EditAccessRequestModal = ({
  isOpen,
  onOpenChange,
  accessRequest,
  onComplete,
  projectSlug
}: Props) => {
  const { t } = useTranslation();
  if (!accessRequest) return null;

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("approvals-page.edit.title")}</DialogTitle>
          <DialogDescription>{t("approvals-page.edit.description")}</DialogDescription>
        </DialogHeader>
        <Content
          projectSlug={projectSlug}
          accessRequest={accessRequest}
          onComplete={(request) => {
            onComplete(request);
            onOpenChange(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
};
