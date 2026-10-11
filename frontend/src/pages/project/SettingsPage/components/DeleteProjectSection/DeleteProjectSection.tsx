import { useTranslation } from "react-i18next";
import { useNavigate } from "@tanstack/react-router";
import { Trash2Icon } from "lucide-react";

import { createNotification } from "@app/components/notifications";
import { ProjectPermissionCan } from "@app/components/permissions";
import {
  Alert,
  AlertDescription as AlertContent,
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogConfirmationField,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Button,
  Card,
  CardAction,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Toggle,
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from "@app/components/v3";
import {
  ProjectPermissionActions,
  ProjectPermissionSub,
  useOrganization,
  useProject,
  useProjectPermission
} from "@app/context";
import { useToggle } from "@app/hooks";
import { useDeleteWorkspace, useLeaveProject, useUpdateProject } from "@app/hooks/api";
import { usePopUp } from "@app/hooks/usePopUp";

const CONFIRM_KEYWORD = "confirm";

export const DeleteProjectSection = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const { popUp, handlePopUpOpen, handlePopUpClose, handlePopUpToggle } = usePopUp([
    "deleteWorkspace",
    "leaveWorkspace"
  ] as const);

  const { currentOrg } = useOrganization();
  const { currentProject } = useProject();
  const { memberships } = useProjectPermission();
  const isDirectMember = Boolean(memberships?.some((membership) => !membership.actorGroupId));
  const [isDeleting, setIsDeleting] = useToggle();
  const [isLeaving, setIsLeaving] = useToggle();
  const deleteWorkspace = useDeleteWorkspace();
  const leaveProject = useLeaveProject();
  const { mutateAsync: updateProject, isPending: isUpdatingDeleteProtection } = useUpdateProject();
  const hasDeleteProtection = currentProject?.hasDeleteProtection ?? false;

  const handleDeleteWorkspaceSubmit = async () => {
    setIsDeleting.on();
    try {
      if (!currentProject?.id) return;

      await deleteWorkspace.mutateAsync({
        projectID: currentProject?.id
      });

      createNotification({
        text: t("settings.project-general.deleted"),
        type: "success"
      });

      navigate({
        to: "/organizations/$orgId/projects",
        params: { orgId: currentOrg.id }
      });
      handlePopUpClose("deleteWorkspace");
    } finally {
      setIsDeleting.off();
    }
  };

  const handleLeaveWorkspaceSubmit = async () => {
    try {
      if (!currentProject) return;

      setIsLeaving.on();

      await leaveProject.mutateAsync({
        projectId: currentProject.id
      });

      navigate({
        to: "/organizations/$orgId/projects",
        params: { orgId: currentOrg.id }
      });
      handlePopUpClose("leaveWorkspace");
    } finally {
      setIsLeaving.off();
    }
  };

  const handleToggleDeleteProjectProtection = async (state: boolean) => {
    if (!currentProject) return;

    await updateProject({
      projectId: currentProject.id,
      hasDeleteProtection: state
    });

    createNotification({
      text: state
        ? t("settings.project-general.protection-enabled")
        : t("settings.project-general.protection-disabled"),
      type: "success"
    });
  };

  const leaveButton = (
    <Button
      size="sm"
      isPending={isLeaving}
      isDisabled={!isDirectMember}
      variant="neutral"
      onClick={() => handlePopUpOpen("leaveWorkspace")}
    >
      {t("settings.project-general.leave-named", { name: currentProject?.name })}
    </Button>
  );

  const renderDeleteButton = (isAllowed: boolean) => {
    const isDisabled =
      !isAllowed || isDeleting || isUpdatingDeleteProtection || hasDeleteProtection;
    const deleteButton = (
      <Button
        size="sm"
        isPending={isDeleting}
        isDisabled={isDisabled}
        variant="danger"
        onClick={() => handlePopUpOpen("deleteWorkspace")}
      >
        <Trash2Icon />
        {t("settings.project-general.delete-named", { name: currentProject?.name })}
      </Button>
    );

    if (!isAllowed || (!hasDeleteProtection && !isUpdatingDeleteProtection)) return deleteButton;

    return (
      <Tooltip>
        <TooltipTrigger asChild>
          {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- focusable wrapper required so the tooltip explains why the inner button is disabled */}
          <span tabIndex={0}>{deleteButton}</span>
        </TooltipTrigger>
        <TooltipContent>
          {hasDeleteProtection
            ? t("settings.project-general.disable-protection-first")
            : t("settings.project-general.updating-protection")}
        </TooltipContent>
      </Tooltip>
    );
  };

  return (
    <>
      <Card className="mb-6 gap-0 overflow-hidden p-0">
        <CardHeader className="p-6">
          <CardTitle className="font-alliance">
            {t("settings.project-general.delete-protection")}
          </CardTitle>
          <CardDescription>
            {t("settings.project-general.delete-protection-description")}
          </CardDescription>
          <CardAction className="@xs:self-center">
            <ProjectPermissionCan
              I={ProjectPermissionActions.Edit}
              a={ProjectPermissionSub.Settings}
            >
              {(isAllowed) => (
                <Toggle
                  id="hasDeleteProtection"
                  variant="project"
                  checked={hasDeleteProtection}
                  disabled={!isAllowed || isUpdatingDeleteProtection}
                  aria-label={t("settings.project-general.toggle-delete-protection")}
                  onCheckedChange={handleToggleDeleteProjectProtection}
                />
              )}
            </ProjectPermissionCan>
          </CardAction>
        </CardHeader>
        <CardFooter className="min-h-8 border-t border-neutral/15 bg-neutral/5 p-4 pl-6">
          <p className="text-sm text-muted">
            {hasDeleteProtection
              ? t("settings.project-general.delete-protection-on")
              : t("settings.project-general.delete-protection-off")}
          </p>
        </CardFooter>
      </Card>

      <Card className="mb-6 gap-0 overflow-hidden p-0">
        <CardHeader className="p-6">
          <CardTitle className="font-alliance">
            {t("settings.project-general.leave-project")}
          </CardTitle>
          <CardDescription>
            {t("settings.project-general.leave-project-description")}
          </CardDescription>
        </CardHeader>
        <CardFooter className="min-h-8 justify-end border-t border-neutral/15 bg-neutral/5 p-4">
          {isDirectMember ? (
            leaveButton
          ) : (
            <Tooltip>
              <TooltipTrigger asChild>
                {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- focusable wrapper required so the tooltip explains why the inner button is disabled */}
                <span tabIndex={0}>{leaveButton}</span>
              </TooltipTrigger>
              <TooltipContent>{t("settings.project-general.leave-via-group")}</TooltipContent>
            </Tooltip>
          )}
        </CardFooter>
      </Card>

      <Card className="mb-6 gap-0 overflow-hidden border-danger/25 p-0">
        <CardHeader className="p-6">
          <CardTitle className="font-alliance">
            {t("settings.project-general.danger-zone")}
          </CardTitle>
          <CardDescription>{t("settings.project-general.danger-zone-description")}</CardDescription>
        </CardHeader>
        <CardFooter className="min-h-8 justify-end border-t border-danger/15 bg-danger/5 p-4">
          <ProjectPermissionCan
            I={ProjectPermissionActions.Delete}
            a={ProjectPermissionSub.Project}
          >
            {renderDeleteButton}
          </ProjectPermissionCan>
        </CardFooter>
      </Card>

      <AlertDialog
        open={popUp.deleteWorkspace.isOpen}
        confirmationValue={CONFIRM_KEYWORD}
        onOpenChange={(isOpen) => handlePopUpToggle("deleteWorkspace", isOpen)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("settings.project-general.confirm-delete")}</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <Alert variant="danger" appearance="borderless">
                <AlertContent>
                  {t("settings.project-general.confirm-delete-detail", {
                    name: currentProject?.name
                  })}
                </AlertContent>
              </Alert>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogConfirmationField
            inputProps={{
              placeholder: t("settings.project-general.type-keyword", { keyword: CONFIRM_KEYWORD })
            }}
            onConfirm={() => {
              if (!isDeleting) handleDeleteWorkspaceSubmit();
            }}
          />
          <AlertDialogFooter>
            <AlertDialogCancel isDisabled={isDeleting}>
              {t("settings.project-general.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              variant="danger"
              isPending={isDeleting}
              onClick={(event) => {
                event.preventDefault();
                handleDeleteWorkspaceSubmit();
              }}
            >
              {t("settings.project-general.delete-project")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={popUp.leaveWorkspace.isOpen}
        confirmationValue={CONFIRM_KEYWORD}
        onOpenChange={(isOpen) => handlePopUpToggle("leaveWorkspace", isOpen)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("settings.project-general.confirm-leave")}</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <Alert variant="warning" appearance="borderless">
                <AlertContent>
                  {t("settings.project-general.confirm-leave-detail", {
                    name: currentProject?.name
                  })}
                </AlertContent>
              </Alert>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogConfirmationField
            inputProps={{
              placeholder: t("settings.project-general.type-keyword", { keyword: CONFIRM_KEYWORD })
            }}
            onConfirm={() => {
              if (!isLeaving) handleLeaveWorkspaceSubmit();
            }}
          />
          <AlertDialogFooter>
            <AlertDialogCancel isDisabled={isLeaving}>
              {t("settings.project-general.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              variant="warning"
              isPending={isLeaving}
              onClick={(event) => {
                event.preventDefault();
                handleLeaveWorkspaceSubmit();
              }}
            >
              {t("settings.project-general.leave-project")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};
