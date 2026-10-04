import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { CircleXIcon, TriangleAlertIcon } from "lucide-react";
import { z } from "zod";

import { createNotification } from "@app/components/notifications";
import {
  AccessRestrictedDialog,
  Alert,
  AlertDescription,
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  FieldContent,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
  Spinner
} from "@app/components/v3";
import { useProject, useProjectPermission } from "@app/context";
import { usePopUp } from "@app/hooks";
import { projectKeys, useGetWorkspaceById, useMigrateProjectToV3 } from "@app/hooks/api";
import { ProjectVersion } from "@app/hooks/api/projects/types";
import { ProjectMembershipRole } from "@app/hooks/api/roles/types";

enum ProjectUpgradeStatus {
  InProgress = "IN_PROGRESS",
  // Completed -> Will be null if completed. So a completed status is not needed
  Failed = "FAILED"
}

const formSchema = z.object({
  isCLIChecked: z.literal(true),
  isOperatorChecked: z.literal(true),
  shouldCloseOpenApprovals: z.literal(true)
});

export const SecretV2MigrationSection = () => {
  const { t } = useTranslation();
  const { popUp, handlePopUpOpen, handlePopUpToggle } = usePopUp(["migrationInfo"] as const);
  const { currentProject } = useProject();
  const queryClient = useQueryClient();
  const { data: workspaceDetails, refetch } = useGetWorkspaceById(
    // if v3 no need to fetch
    currentProject?.version === ProjectVersion.V3 ? "" : currentProject?.id || "",
    {
      refetchInterval:
        currentProject?.upgradeStatus === ProjectUpgradeStatus.InProgress ? 2000 : false
    }
  );
  const { hasProjectRole } = useProjectPermission();
  const migrateProjectToV3 = useMigrateProjectToV3();
  const {
    handleSubmit,
    control,
    reset,
    formState: { isSubmitting, isValid }
  } = useForm({ resolver: zodResolver(formSchema), mode: "onChange" });
  useEffect(() => {
    if (!popUp.migrationInfo.isOpen) {
      reset();
    }
  }, [popUp.migrationInfo.isOpen]);

  const isProjectUpgraded = workspaceDetails?.version === ProjectVersion.V3;

  useEffect(() => {
    if (isProjectUpgraded && migrateProjectToV3.data) {
      createNotification({ type: "success", text: t("secret-resources.migration.completed") });
      migrateProjectToV3.reset();
      queryClient.invalidateQueries({
        queryKey: projectKeys.getAllUserProjects()
      });
    }
  }, [isProjectUpgraded, Boolean(migrateProjectToV3.data)]);

  if (isProjectUpgraded || currentProject?.version === ProjectVersion.V3) return null;

  const isUpgrading = workspaceDetails?.upgradeStatus === ProjectUpgradeStatus.InProgress;
  const didProjectUpgradeFailed = workspaceDetails?.upgradeStatus === ProjectUpgradeStatus.Failed;

  const handleMigrationSecretV2 = async () => {
    handlePopUpToggle("migrationInfo");
    await migrateProjectToV3.mutateAsync({ projectId: currentProject?.id || "" });
    refetch();
    createNotification({
      text: t("secret-resources.migration.started"),
      type: "success"
    });
  };

  const isAdmin = hasProjectRole(ProjectMembershipRole.Admin);
  return (
    <div className="flex w-full flex-col gap-3">
      {isUpgrading && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-page/80 backdrop-blur-sm">
          <Spinner size="lg" label={t("secret-resources.migration.upgrading-label")} />
          <div className="ml-4 flex flex-col gap-1 text-foreground">
            <div className="text-3xl font-medium">
              {t("secret-resources.migration.please-wait")}
            </div>
            <span>{t("secret-resources.migration.upgrading")}</span>
          </div>
        </div>
      )}
      <AccessRestrictedDialog
        title={t("secret-resources.migration.gate-title")}
        subtitle={null}
        description={
          <>
            <p>{t("secret-resources.migration.gate-body-1")}</p>
            <p>{t("secret-resources.migration.gate-body-2")}</p>
          </>
        }
        badgeIcon={<TriangleAlertIcon />}
        badgeLabel={t("secret-resources.migration.required")}
        docsUrl={null}
        showGoBack={false}
        action={
          <Button
            variant="project"
            onClick={() => handlePopUpOpen("migrationInfo")}
            isDisabled={!isAdmin || isUpgrading}
            isPending={migrateProjectToV3.isPending}
            isFullWidth
          >
            {isAdmin
              ? t("secret-resources.migration.upgrade")
              : t("secret-resources.migration.admin-required")}
          </Button>
        }
      />
      {didProjectUpgradeFailed && (
        <Alert variant="danger">
          <CircleXIcon />
          <AlertDescription>{t("secret-resources.migration.failed")}</AlertDescription>
        </Alert>
      )}
      <Dialog
        open={popUp.migrationInfo.isOpen}
        onOpenChange={(open) => handlePopUpToggle("migrationInfo", open)}
      >
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{t("secret-resources.migration.checklist-title")}</DialogTitle>
            <DialogDescription>
              {t("secret-resources.migration.checklist-description")}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit(handleMigrationSecretV2)} className="flex flex-col gap-6">
            <FieldSet>
              <FieldLegend className="sr-only">
                {t("secret-resources.migration.requirements-legend")}
              </FieldLegend>
              <FieldGroup>
                <Controller
                  control={control}
                  name="isCLIChecked"
                  defaultValue={false}
                  render={({ field: { onBlur, value, onChange }, fieldState: { error } }) => (
                    <Field orientation="horizontal" data-invalid={Boolean(error)}>
                      <Checkbox
                        id="is-cli-checked"
                        variant="project"
                        isChecked={value}
                        onCheckedChange={(checked) => onChange(checked === true)}
                        onBlur={onBlur}
                        isError={Boolean(error)}
                      />
                      <FieldContent>
                        <FieldLabel htmlFor="is-cli-checked" className="cursor-pointer" size="sm">
                          {t("secret-resources.migration.cli-version")}
                        </FieldLabel>
                        <FieldError>
                          {error && t("secret-resources.migration.confirm-requirement")}
                        </FieldError>
                      </FieldContent>
                    </Field>
                  )}
                />
                <Controller
                  control={control}
                  name="isOperatorChecked"
                  defaultValue={false}
                  render={({ field: { onBlur, value, onChange }, fieldState: { error } }) => (
                    <Field orientation="horizontal" data-invalid={Boolean(error)}>
                      <Checkbox
                        id="is-operator-checked"
                        variant="project"
                        isChecked={value}
                        onCheckedChange={(checked) => onChange(checked === true)}
                        onBlur={onBlur}
                        isError={Boolean(error)}
                      />
                      <FieldContent>
                        <FieldLabel
                          htmlFor="is-operator-checked"
                          className="cursor-pointer"
                          size="sm"
                        >
                          {t("secret-resources.migration.operator-version")}
                        </FieldLabel>
                        <FieldError>
                          {error && t("secret-resources.migration.confirm-requirement")}
                        </FieldError>
                      </FieldContent>
                    </Field>
                  )}
                />
                <Controller
                  control={control}
                  name="shouldCloseOpenApprovals"
                  defaultValue={false}
                  render={({ field: { onBlur, value, onChange }, fieldState: { error } }) => (
                    <Field orientation="horizontal" data-invalid={Boolean(error)}>
                      <Checkbox
                        id="is-approvals-checked"
                        variant="project"
                        isChecked={value}
                        onCheckedChange={(checked) => onChange(checked === true)}
                        onBlur={onBlur}
                        isError={Boolean(error)}
                      />
                      <FieldContent>
                        <FieldLabel
                          htmlFor="is-approvals-checked"
                          className="cursor-pointer"
                          size="sm"
                        >
                          {t("secret-resources.migration.close-requests")}
                        </FieldLabel>
                        <FieldError>
                          {error && t("secret-resources.migration.confirm-requirement")}
                        </FieldError>
                      </FieldContent>
                    </Field>
                  )}
                />
              </FieldGroup>
            </FieldSet>
            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                onClick={() => handlePopUpToggle("migrationInfo")}
              >
                {t("secret-resources.common.cancel")}
              </Button>
              <Button
                type="submit"
                variant="project"
                isDisabled={!isValid || isSubmitting}
                isPending={isSubmitting}
              >
                {t("secret-resources.migration.confirm")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};
