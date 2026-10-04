import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { CheckIcon, LoaderCircleIcon, Trash2Icon, TriangleAlertIcon } from "lucide-react";

import { createNotification } from "@app/components/notifications";
import {
  Alert,
  AlertDescription,
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
  AlertTitle,
  Button,
  Field,
  FieldContent,
  FieldLabel,
  Input
} from "@app/components/v3";
import { useProject } from "@app/context";
import {
  useDeleteAccessApprovalPolicy,
  useDeleteSecretApprovalPolicy,
  useGetAccessRequestsCount,
  useGetSecretApprovalRequestCount
} from "@app/hooks/api";
import { PolicyType } from "@app/hooks/api/policies/enums";

type Props = {
  policyId: string;
  policyType: PolicyType;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
};

export const RemoveApprovalPolicyModal = ({
  policyId,
  policyType,
  isOpen,
  onOpenChange
}: Props) => {
  const { t } = useTranslation();
  const deleteSecretApprovalPolicy = useDeleteSecretApprovalPolicy();
  const deleteAccessApprovalPolicy = useDeleteAccessApprovalPolicy();

  const { currentProject } = useProject();

  const [inputData, setInputData] = useState("");
  const isConfirmed = inputData === "remove";
  const isDeleting = deleteSecretApprovalPolicy.isPending || deleteAccessApprovalPolicy.isPending;

  const deleteSecretApprovalData = useGetSecretApprovalRequestCount({
    policyId,
    projectId: currentProject.id,
    options: {
      enabled: Boolean(policyId) && policyType === PolicyType.ChangePolicy
    }
  });

  const deleteAccessApprovalData = useGetAccessRequestsCount({
    projectSlug: currentProject.slug,
    policyId,
    options: {
      enabled: Boolean(policyId) && policyType === PolicyType.AccessPolicy
    }
  });

  let openCount: number | undefined;
  let isCheckingRequests: boolean;
  if (policyType === PolicyType.ChangePolicy) {
    openCount = deleteSecretApprovalData.data?.open;
    isCheckingRequests = deleteSecretApprovalData.isPending;
  } else {
    openCount = deleteAccessApprovalData.data?.pendingCount;
    isCheckingRequests = deleteAccessApprovalData.isPending;
  }

  const hasOpenRequests = (openCount ?? 0) > 0;

  useEffect(() => {
    setInputData("");
  }, [isOpen]);

  const handleDeletePolicy = async () => {
    if (!isConfirmed || isDeleting || isCheckingRequests) return;

    if (policyType === PolicyType.ChangePolicy) {
      await deleteSecretApprovalPolicy.mutateAsync({
        projectId: currentProject.id,
        id: policyId
      });
    } else {
      await deleteAccessApprovalPolicy.mutateAsync({
        projectSlug: currentProject.slug,
        id: policyId
      });
    }
    createNotification({
      type: "success",
      text: t("approvals-page.remove.deleted")
    });
    onOpenChange(false);
  };

  let openRequestsTitle = t("approvals-page.remove.none");
  if (hasOpenRequests) {
    openRequestsTitle =
      (openCount ?? 0) > 1
        ? t("approvals-page.remove.open-many", { count: openCount })
        : t("approvals-page.remove.open-one", { count: openCount });
  }

  return (
    <AlertDialog open={isOpen} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia>
            <Trash2Icon />
          </AlertDialogMedia>
          <AlertDialogTitle>{t("approvals-page.remove.title")}</AlertDialogTitle>
          <AlertDialogDescription>{t("approvals-page.remove.description")}</AlertDialogDescription>
        </AlertDialogHeader>
        {isCheckingRequests ? (
          <div className="flex w-full items-center gap-2 p-2">
            <LoaderCircleIcon className="size-4 animate-spin text-muted" />
            <span className="text-sm text-muted">{t("approvals-page.remove.checking")}</span>
          </div>
        ) : (
          <Alert variant={hasOpenRequests ? "warning" : "success"}>
            {hasOpenRequests ? <TriangleAlertIcon /> : <CheckIcon />}
            <AlertTitle>{openRequestsTitle}</AlertTitle>
            <AlertDescription>
              {hasOpenRequests
                ? t("approvals-page.remove.will-close")
                : t("approvals-page.remove.safe")}
            </AlertDescription>
          </Alert>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleDeletePolicy();
          }}
        >
          <Field>
            <FieldLabel>
              {t("approvals-page.remove.type-prefix")} <span className="font-bold">remove</span>{" "}
              {t("approvals-page.remove.type-suffix")}
            </FieldLabel>
            <FieldContent>
              <Input
                value={inputData}
                onChange={(e) => setInputData(e.target.value)}
                placeholder={t("approvals-page.remove.placeholder")}
                autoComplete="off"
              />
            </FieldContent>
          </Field>
        </form>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("approvals-page.common.cancel")}</AlertDialogCancel>
          <Button
            variant="danger"
            onClick={handleDeletePolicy}
            isPending={isDeleting}
            isDisabled={!isConfirmed || isDeleting || isCheckingRequests}
          >
            {t("approvals-page.remove.remove")}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
