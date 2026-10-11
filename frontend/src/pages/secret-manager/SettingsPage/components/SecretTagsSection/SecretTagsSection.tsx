import { useState } from "react";
import { useTranslation } from "react-i18next";
import { PlusIcon } from "lucide-react";

import { createNotification } from "@app/components/notifications";
import { PermissionDeniedBanner, ProjectPermissionCan } from "@app/components/permissions";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Button,
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input
} from "@app/components/v3";
import {
  ProjectPermissionActions,
  ProjectPermissionSub,
  useProject,
  useProjectPermission
} from "@app/context";
import { usePopUp } from "@app/hooks";
import { useDeleteWsTag } from "@app/hooks/api";
import { WsTag } from "@app/hooks/api/tags/types";

import { AddSecretTagModal } from "./AddSecretTagModal";
import { EditSecretTagModal } from "./EditSecretTagModal";
import { SecretTagsTable } from "./SecretTagsTable";

type DeleteModalData = { name: string; id: string };

export const SecretTagsSection = (): JSX.Element => {
  const { t } = useTranslation();
  const { popUp, handlePopUpToggle, handlePopUpClose, handlePopUpOpen } = usePopUp([
    "CreateSecretTag",
    "deleteTagConfirmation",
    "editSecretTag"
  ] as const);
  const { currentProject } = useProject();
  const { permission } = useProjectPermission();
  const [deleteConfirmation, setDeleteConfirmation] = useState("");

  const deleteWsTag = useDeleteWsTag();
  const deleteTagData = popUp?.deleteTagConfirmation?.data as DeleteModalData | undefined;
  const editTag = popUp?.editSecretTag?.data as WsTag | undefined;

  const onDeleteApproved = async () => {
    if (!deleteTagData?.id) return;
    await deleteWsTag.mutateAsync({
      projectId: currentProject?.id || "",
      tagID: deleteTagData.id
    });

    createNotification({
      text: t("settings-tabs.tags.deleted"),
      type: "success"
    });

    handlePopUpClose("deleteTagConfirmation");
    setDeleteConfirmation("");
  };

  return (
    <Card className="mb-6">
      <CardHeader>
        <CardTitle>{t("settings-tabs.tags.title")}</CardTitle>
        <CardDescription>{t("settings-tabs.tags.description")}</CardDescription>
        <CardAction>
          <ProjectPermissionCan I={ProjectPermissionActions.Create} a={ProjectPermissionSub.Tags}>
            {(isAllowed) => (
              <Button
                variant="project"
                size="sm"
                onClick={() => {
                  handlePopUpOpen("CreateSecretTag");
                }}
                isDisabled={!isAllowed}
              >
                <PlusIcon className="size-4" />
                {t("settings-tabs.tags.create")}
              </Button>
            )}
          </ProjectPermissionCan>
        </CardAction>
      </CardHeader>
      <CardContent>
        {permission.can(ProjectPermissionActions.Read, ProjectPermissionSub.Tags) ? (
          <SecretTagsTable handlePopUpOpen={handlePopUpOpen} />
        ) : (
          <PermissionDeniedBanner />
        )}
      </CardContent>
      <AddSecretTagModal
        popUp={popUp}
        handlePopUpClose={handlePopUpClose}
        handlePopUpToggle={handlePopUpToggle}
      />
      <EditSecretTagModal
        tag={editTag}
        isOpen={popUp.editSecretTag.isOpen}
        onOpenChange={(isOpen) => handlePopUpToggle("editSecretTag", isOpen)}
      />
      <AlertDialog
        open={popUp.deleteTagConfirmation.isOpen}
        onOpenChange={(isOpen) => {
          handlePopUpToggle("deleteTagConfirmation", isOpen);
          if (!isOpen) setDeleteConfirmation("");
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("settings-tabs.tags.delete-title")}</AlertDialogTitle>
            <AlertDialogDescription>{t("settings-tabs.tags.delete-desc")}</AlertDialogDescription>
          </AlertDialogHeader>
          <div className="w-full pb-4">
            <p className="mb-2 text-sm text-muted">
              {t("settings-tabs.tags.delete-confirm", { slug: deleteTagData?.name ?? "" })}
            </p>
            <Input
              value={deleteConfirmation}
              onChange={(e) => setDeleteConfirmation(e.target.value)}
              placeholder={deleteTagData?.name ?? ""}
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("settings-tabs.tags.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              variant="danger"
              onClick={onDeleteApproved}
              disabled={!deleteTagData?.name || deleteConfirmation !== deleteTagData.name}
            >
              {t("settings-tabs.tags.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
};
