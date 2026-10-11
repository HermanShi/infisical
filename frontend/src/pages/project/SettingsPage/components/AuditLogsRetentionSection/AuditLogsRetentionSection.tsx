import { Controller, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";

import { UpgradePlanModal } from "@app/components/license/UpgradePlanModal";
import { createNotification } from "@app/components/notifications";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Field,
  FieldError,
  FieldLabel,
  Input
} from "@app/components/v3";
import { useProject, useProjectPermission, useSubscription } from "@app/context";
import { usePopUp } from "@app/hooks";
import { useUpdateWorkspaceAuditLogsRetention } from "@app/hooks/api/projects/queries";
import { ProjectMembershipRole } from "@app/hooks/api/roles/types";

const formSchema = z.object({
  auditLogsRetentionDays: z.coerce.number().min(0)
});

type TForm = z.infer<typeof formSchema>;

export const AuditLogsRetentionSection = () => {
  const { t } = useTranslation();
  const { mutateAsync: updateAuditLogsRetention } = useUpdateWorkspaceAuditLogsRetention();

  const { currentProject } = useProject();
  const { hasProjectRole } = useProjectPermission();
  const { subscription } = useSubscription();
  const { popUp, handlePopUpOpen, handlePopUpToggle } = usePopUp(["upgradePlan"] as const);

  const {
    control,
    formState: { isSubmitting, isDirty },
    handleSubmit
  } = useForm<TForm>({
    resolver: zodResolver(formSchema),
    values: {
      auditLogsRetentionDays:
        currentProject?.auditLogsRetentionDays ?? subscription?.auditLogsRetentionDays ?? 0
    }
  });

  if (!currentProject) return null;

  const handleAuditLogsRetentionSubmit = async ({ auditLogsRetentionDays }: TForm) => {
    if (!subscription?.auditLogs) {
      handlePopUpOpen("upgradePlan", {
        text: t("settings.project-general.retention-unlock")
      });

      return;
    }

    if (subscription && auditLogsRetentionDays > subscription?.auditLogsRetentionDays) {
      handlePopUpOpen("upgradePlan", {
        text: t("settings.project-general.retention-higher-unlock")
      });

      return;
    }

    await updateAuditLogsRetention({
      auditLogsRetentionDays,
      projectId: currentProject.id
    });

    createNotification({
      text: t("settings.project-general.retention-updated"),
      type: "success"
    });
  };

  // render only for dedicated/self-hosted instances of Infisical
  if (
    window.location.origin.includes("https://app.infisical.com") ||
    window.location.origin.includes("https://gamma.infisical.com")
  ) {
    return null;
  }

  const isAdmin = hasProjectRole(ProjectMembershipRole.Admin);
  return (
    <>
      <form
        onSubmit={handleSubmit(handleAuditLogsRetentionSubmit)}
        autoComplete="off"
        className="mb-6"
      >
        <Card className="gap-0 overflow-hidden p-0">
          <CardHeader className="p-6">
            <CardTitle className="font-alliance">
              {t("settings.project-general.retention-title")}
            </CardTitle>
            <CardDescription>{t("settings.project-general.retention-description")}</CardDescription>
          </CardHeader>
          <CardContent className="max-w-xs px-6 pb-6">
            <Controller
              control={control}
              defaultValue={0}
              name="auditLogsRetentionDays"
              render={({ field, fieldState: { error } }) => (
                <Field className="max-w-xs" data-invalid={Boolean(error)}>
                  <FieldLabel htmlFor="audit-logs-retention-days">
                    {t("settings.project-general.number-of-days")}
                  </FieldLabel>
                  <Input
                    id="audit-logs-retention-days"
                    {...field}
                    type="number"
                    min={1}
                    step={1}
                    disabled={!isAdmin}
                    isError={Boolean(error)}
                  />
                  <FieldError>{error?.message}</FieldError>
                </Field>
              )}
            />
          </CardContent>
          <CardFooter className="min-h-8 justify-end border-t border-neutral/15 bg-neutral/5 p-4">
            <Button
              variant="project"
              size="sm"
              type="submit"
              isPending={isSubmitting}
              isDisabled={!isAdmin || !isDirty}
            >
              {t("settings.project-general.save-changes")}
            </Button>
          </CardFooter>
        </Card>
      </form>
      <UpgradePlanModal
        paywallKey="project.audit-logs-retention"
        isOpen={popUp.upgradePlan.isOpen}
        onOpenChange={(isOpen) => handlePopUpToggle("upgradePlan", isOpen)}
        text={popUp.upgradePlan?.data?.text}
      />
    </>
  );
};
