import { useTranslation } from "react-i18next";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from "@app/components/v3";

import { FOLDER_ROLE_TIER_LABEL_KEYS } from "./folder-access.const";
import { TFolderAccessActor } from "./folder-access.utils";

type Props = {
  actor: TFolderAccessActor | null;
  onOpenChange: (isOpen: boolean) => void;
  onConfirm: (actor: TFolderAccessActor) => void;
  isPending: boolean;
  folderPath: string;
  environmentName: string;
};

export const RemoveFolderAccessDialog = ({
  actor,
  onOpenChange,
  onConfirm,
  isPending,
  folderPath,
  environmentName
}: Props) => {
  const { t } = useTranslation();
  const isOpen = Boolean(actor);

  const tierLabel = actor?.access ? t(FOLDER_ROLE_TIER_LABEL_KEYS[actor.access.permission]) : null;
  const actorKind = t(
    actor?.type === "identity" ? "secret-resources.folder.identity" : "secret-resources.folder.user"
  );

  return (
    <AlertDialog open={isOpen} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("secret-resources.folder.remove-title")}</AlertDialogTitle>
          <AlertDialogDescription>
            {tierLabel
              ? t("secret-resources.folder.remove-description", {
                  actorKind,
                  name: actor?.name,
                  folderPath,
                  environmentName,
                  tierLabel
                })
              : t("secret-resources.folder.remove-description-no-tier", {
                  actorKind,
                  name: actor?.name,
                  folderPath,
                  environmentName
                })}
          </AlertDialogDescription>
        </AlertDialogHeader>

        {/* <div className="overflow-hidden rounded-lg border border-danger/20 bg-danger/5">
          <div className="flex items-center gap-2 border-b border-danger/15 bg-danger/[0.07] px-3.5 py-2.5">
            <TriangleAlertIcon className="size-3.5 shrink-0 text-danger" />
            <span className="text-xs font-semibold text-foreground">
              Access affected after removal
            </span>
          </div>

          {isAuditUnavailable && (
            <Alert variant="warning" appearance="borderless" className="bg-transparent">
              <AlertDescription>
                Could not load {actor?.name}&apos;s project role permissions. Review their project
                roles before removing this access.
              </AlertDescription>
            </Alert>
          )}

          {!isAuditUnavailable && audit.isLoading && (
            <div className="space-y-2 p-3.5">
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
            </div>
          )}

          {!isAuditUnavailable && audit.data && (
            <div className="max-h-72 thin-scrollbar overflow-y-auto [&_[data-slot=table-row]]:border-danger/10 [&_[data-slot=table-row]]:hover:bg-danger/5">
              {resources.map((resource) => {
                const visibleActions = resource.actions.filter(
                  (action) => action.state !== "forbid"
                );
                return (
                  <div key={resource.subject}>
                    <p className="px-3.5 pt-2.5 pb-1.5 text-[11px] font-medium tracking-wider text-muted uppercase">
                      {resource.label}
                    </p>
                    {visibleActions.length ? (
                      <Table containerClassName="rounded-none! border-0 bg-transparent!">
                        <TableBody>
                          {visibleActions.map((action) => (
                            <PermissionAuditRow key={action.action} audit={action} />
                          ))}
                        </TableBody>
                      </Table>
                    ) : (
                      <p className="px-3.5 pb-2.5 text-xs text-muted">
                        No access from project roles.
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div> */}

        <AlertDialogFooter>
          <AlertDialogCancel>{t("secret-resources.common.cancel")}</AlertDialogCancel>
          <AlertDialogAction
            variant="danger"
            isPending={isPending}
            onClick={(e) => {
              e.preventDefault();
              if (actor) onConfirm(actor);
            }}
          >
            {t("secret-resources.folder.remove-access")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
