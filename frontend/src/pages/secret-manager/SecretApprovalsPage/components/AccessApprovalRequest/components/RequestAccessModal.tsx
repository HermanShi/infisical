import { useState } from "react";
import { useTranslation } from "react-i18next";
import { AlertTriangleIcon } from "lucide-react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle
} from "@app/components/v3";
import { ProjectPermissionActions } from "@app/context";
import { TAccessApprovalPolicy } from "@app/hooks/api/types";

import { RequestAccessForm } from "./RequestAccessForm";

export const RequestAccessModal = ({
  isOpen,
  onOpenChange,
  policies,
  ...props
}: {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  policies: TAccessApprovalPolicy[];
  selectedActions?: ProjectPermissionActions[];
  secretPath?: string;
  environment?: string;
}) => {
  const { t } = useTranslation();
  const [isDirty, setIsDirty] = useState(false);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);

  const closeSheet = () => {
    setConfirmDiscardOpen(false);
    onOpenChange(false);
  };

  const handleSheetOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && isDirty) {
      setConfirmDiscardOpen(true);
      return;
    }
    onOpenChange(nextOpen);
  };

  return (
    <>
      <Sheet open={isOpen} onOpenChange={handleSheetOpenChange}>
        <SheetContent className="flex h-full flex-col gap-y-0 overflow-y-auto sm:max-w-2xl">
          <SheetHeader className="border-b">
            <SheetTitle>{t("approvals-page.access.request-access")}</SheetTitle>
            <SheetDescription>{t("approvals-page.request-modal.description")}</SheetDescription>
          </SheetHeader>
          <RequestAccessForm
            onClose={() => handleSheetOpenChange(false)}
            onSuccess={closeSheet}
            onDirtyChange={setIsDirty}
            policies={policies}
            {...props}
          />
        </SheetContent>
      </Sheet>

      <AlertDialog open={confirmDiscardOpen} onOpenChange={setConfirmDiscardOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia>
              <AlertTriangleIcon />
            </AlertDialogMedia>
            <AlertDialogTitle>{t("approvals-page.request-modal.discard-title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("approvals-page.request-modal.discard-desc")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("approvals-page.request-modal.keep-editing")}</AlertDialogCancel>
            <AlertDialogAction variant="danger" onClick={closeSheet}>
              {t("approvals-page.request-modal.discard")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};
