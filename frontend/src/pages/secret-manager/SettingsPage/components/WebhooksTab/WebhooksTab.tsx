import { useTranslation } from "react-i18next";
import { format } from "date-fns";
import {
  Info,
  MoreHorizontal,
  Pencil,
  Plus,
  Send,
  ToggleLeft,
  ToggleRight,
  Trash2
} from "lucide-react";

import { createNotification, dismissNotification } from "@app/components/notifications";
import { ProjectPermissionCan } from "@app/components/permissions";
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
  Badge,
  Button,
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  IconButton,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from "@app/components/v3";
import { ProjectPermissionActions, ProjectPermissionSub, useProject } from "@app/context";
import { withProjectPermission } from "@app/hoc";
import { usePopUp } from "@app/hooks";
import {
  useCreateWebhook,
  useDeleteWebhook,
  useGetWebhooks,
  useTestWebhook,
  useUpdateWebhook
} from "@app/hooks/api";
import {
  TWebhook,
  WEBHOOK_EVENT_METADATA,
  WEBHOOK_EVENTS,
  WebhookEvent
} from "@app/hooks/api/webhooks/types";

import { AddWebhookForm, TFormSchema } from "./AddWebhookForm";
import { EditWebhookEventsModal } from "./EditWebhookEventsModal";

export const WebhooksTab = withProjectPermission(
  () => {
    const { t } = useTranslation();

    const { currentProject } = useProject();
    const projectId = currentProject?.id || "";
    const { popUp, handlePopUpOpen, handlePopUpToggle, handlePopUpClose } = usePopUp([
      "addWebhook",
      "deleteWebhook",
      "editWebhook"
    ] as const);

    const { data: webhooks, isPending: isWebhooksLoading } = useGetWebhooks(projectId);

    // mutation
    const { mutateAsync: createWebhook } = useCreateWebhook();
    const {
      mutateAsync: testWebhook,
      variables: testWebhookVars,
      isPending: isTestWebhookSubmitting
    } = useTestWebhook();
    const {
      mutateAsync: updateWebhook,
      variables: updateWebhookVars,
      isPending: isUpdateWebhookSubmitting
    } = useUpdateWebhook();
    const { mutateAsync: deleteWebhook } = useDeleteWebhook();

    const handleWebhookCreate = async (data: TFormSchema) => {
      // eventsFilter is the allowlist of events to trigger on
      const eventsFilter = WEBHOOK_EVENTS.filter((event) => data.enabledEvents[event]).map(
        (event) => ({ eventName: event })
      );

      await createWebhook({
        ...data,
        eventsFilter,
        projectId
      });
      handlePopUpClose("addWebhook");
      createNotification({
        type: "success",
        text: t("settings-tabs.webhooks.created")
      });
    };

    const handleWebhookDisable = async (webhookId: string, isDisabled: boolean) => {
      await updateWebhook({
        webhookId,
        projectId,
        isDisabled
      });
      createNotification({
        type: "success",
        text: t("settings-tabs.webhooks.updated")
      });
    };

    const handleWebhookEventsUpdate = async (
      webhookId: string,
      settings: Record<WebhookEvent, boolean>
    ) => {
      // eventsFilter is the allowlist; every checked event goes in.
      const eventsFilter = WEBHOOK_EVENTS.filter((event) => settings[event]).map((event) => ({
        eventName: event
      }));

      await updateWebhook({
        webhookId,
        projectId,
        eventsFilter
      });
      handlePopUpClose("editWebhook");
      createNotification({
        type: "success",
        text: t("settings-tabs.webhooks.events-updated")
      });
    };

    const handleWebhookDelete = async () => {
      const webhookId = popUp?.deleteWebhook?.data as string;
      await deleteWebhook({
        webhookId,
        projectId
      });
      handlePopUpClose("deleteWebhook");
      createNotification({
        type: "success",
        text: t("settings-tabs.webhooks.deleted")
      });
    };

    const handleWebhookTest = async (webhookId: string) => {
      const toastId = createNotification({
        type: "loading",
        text: t("settings-tabs.webhooks.triggering")
      });
      try {
        await testWebhook({
          webhookId,
          projectId
        });
        createNotification({
          type: "success",
          text: t("settings-tabs.webhooks.triggered")
        });
      } finally {
        dismissNotification(toastId);
      }
    };

    return (
      <Card>
        <CardHeader>
          <CardTitle>{t("settings.webhooks.title")}</CardTitle>
          <CardDescription>{t("settings.webhooks.description")}</CardDescription>
          <CardAction>
            <ProjectPermissionCan
              I={ProjectPermissionActions.Create}
              a={ProjectPermissionSub.Webhooks}
            >
              {(isAllowed) => (
                <Button
                  variant="project"
                  size="sm"
                  onClick={() => handlePopUpOpen("addWebhook")}
                  isDisabled={!isAllowed}
                >
                  <Plus />
                  {t("settings-tabs.webhooks.add")}
                </Button>
              )}
            </ProjectPermissionCan>
          </CardAction>
        </CardHeader>
        <CardContent>
          {!isWebhooksLoading && webhooks && webhooks.length === 0 ? (
            <Empty className="border">
              <EmptyHeader>
                <EmptyTitle>{t("settings-tabs.webhooks.empty-title")}</EmptyTitle>
                <EmptyDescription>{t("settings-tabs.webhooks.empty-desc")}</EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[40%]">{t("settings-tabs.webhooks.col-url")}</TableHead>
                  <TableHead className="w-1/5">
                    {t("settings-tabs.webhooks.field-environment")}
                  </TableHead>
                  <TableHead className="w-1/5">
                    {t("settings-tabs.webhooks.field-secret-path")}
                  </TableHead>
                  <TableHead>
                    <div className="flex items-center gap-1">
                      <span>{t("settings-tabs.webhooks.col-events")}</span>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span>
                            <Info className="size-3.5 text-muted" />
                          </span>
                        </TooltipTrigger>
                        <TooltipContent>
                          {t("settings-tabs.webhooks.events-tooltip")}
                        </TooltipContent>
                      </Tooltip>
                    </div>
                  </TableHead>
                  <TableHead>{t("settings-tabs.webhooks.col-status")}</TableHead>
                  <TableHead
                    className="w-px text-right"
                    aria-label={t("settings-tabs.webhooks.col-actions")}
                  />
                </TableRow>
              </TableHeader>
              <TableBody>
                {isWebhooksLoading &&
                  Array.from({ length: 3 }).map((_, idx) => (
                    // eslint-disable-next-line react/no-array-index-key
                    <TableRow key={`webhook-skeleton-${idx}`}>
                      <TableCell colSpan={6}>
                        <Skeleton className="h-5 w-full" />
                      </TableCell>
                    </TableRow>
                  ))}
                {!isWebhooksLoading &&
                  webhooks?.map((webhook) => {
                    const {
                      id,
                      url,
                      environment,
                      secretPath,
                      lastStatus,
                      isDisabled,
                      updatedAt,
                      lastRunErrorMessage
                    } = webhook;

                    // eventsFilter is the allowlist; empty means every event is enabled.
                    const filteredSet = new Set(webhook.eventsFilter.map((e) => e.eventName));
                    const enabledEvents =
                      webhook.eventsFilter.length === 0
                        ? [...WEBHOOK_EVENTS]
                        : WEBHOOK_EVENTS.filter((event) => filteredSet.has(event));
                    const enabledEventsCount = enabledEvents.length;
                    const hasEnabledEvents = enabledEventsCount > 0;
                    const allEventsEnabled = enabledEventsCount === WEBHOOK_EVENTS.length;

                    return (
                      <TableRow key={id} className="h-12">
                        <TableCell className="max-w-0">
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <div className="min-w-0">
                                <p className="truncate">{url}</p>
                                <p className="truncate text-xs text-muted">{id}</p>
                              </div>
                            </TooltipTrigger>
                            <TooltipContent className="max-w-2xl">
                              <span className="break-all">{url}</span>
                            </TooltipContent>
                          </Tooltip>
                        </TableCell>
                        <TableCell className="max-w-0">
                          <p className="truncate">{environment.slug}</p>
                        </TableCell>
                        <TableCell className="max-w-0">
                          <p className="truncate">{secretPath}</p>
                        </TableCell>
                        <TableCell>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <span>
                                <Badge variant="neutral">
                                  {allEventsEnabled && t("settings-tabs.webhooks.all-events")}
                                  {!hasEnabledEvents && t("settings-tabs.webhooks.no-events")}
                                  {hasEnabledEvents &&
                                    !allEventsEnabled &&
                                    t(
                                      enabledEventsCount === 1
                                        ? "settings-tabs.webhooks.event-one"
                                        : "settings-tabs.webhooks.event-many",
                                      { count: enabledEventsCount }
                                    )}
                                </Badge>
                              </span>
                            </TooltipTrigger>
                            <TooltipContent>
                              {hasEnabledEvents ? (
                                <div className="text-xs">
                                  <p className="mb-1 font-medium">
                                    {t("settings-tabs.webhooks.enabled-events")}
                                  </p>
                                  <ul className="list-disc space-y-0.5 pl-4">
                                    {enabledEvents.map((event) => (
                                      <li key={event}>{WEBHOOK_EVENT_METADATA[event].label}</li>
                                    ))}
                                  </ul>
                                </div>
                              ) : (
                                t("settings-tabs.webhooks.not-triggered")
                              )}
                            </TooltipContent>
                          </Tooltip>
                        </TableCell>
                        <TableCell>
                          {/* eslint-disable-next-line no-nested-ternary */}
                          {isDisabled ? (
                            <Badge variant="neutral">{t("settings-tabs.webhooks.disabled")}</Badge>
                          ) : !lastStatus ? (
                            <span className="text-muted">-</span>
                          ) : (
                            <Badge
                              variant={lastStatus === "failed" ? "danger" : "success"}
                              className="capitalize"
                            >
                              {lastStatus}
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <span>
                                    <Info />
                                  </span>
                                </TooltipTrigger>
                                <TooltipContent>
                                  <div className="text-xs">
                                    <div>
                                      {t("settings-tabs.webhooks.updated-at", {
                                        time: format(new Date(updatedAt), "yyyy-MM-dd, hh:mm aaa")
                                      })}
                                    </div>
                                    {lastRunErrorMessage && (
                                      <div className="mt-2 text-danger">
                                        {t("settings-tabs.webhooks.error", {
                                          message: lastRunErrorMessage
                                        })}
                                      </div>
                                    )}
                                  </div>
                                </TooltipContent>
                              </Tooltip>
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center justify-end gap-2">
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <IconButton
                                  variant="ghost"
                                  size="xs"
                                  aria-label={t("settings-tabs.webhooks.actions-for", { url })}
                                >
                                  <MoreHorizontal />
                                </IconButton>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-44">
                                <ProjectPermissionCan
                                  I={ProjectPermissionActions.Edit}
                                  a={ProjectPermissionSub.Webhooks}
                                >
                                  {(isAllowed) => (
                                    <DropdownMenuItem
                                      onClick={() => handleWebhookTest(id)}
                                      isDisabled={
                                        (isTestWebhookSubmitting &&
                                          testWebhookVars?.webhookId === id) ||
                                        !isAllowed
                                      }
                                    >
                                      <Send />
                                      {t("settings-tabs.webhooks.test")}
                                    </DropdownMenuItem>
                                  )}
                                </ProjectPermissionCan>
                                <ProjectPermissionCan
                                  I={ProjectPermissionActions.Edit}
                                  a={ProjectPermissionSub.Webhooks}
                                >
                                  {(isAllowed) => (
                                    <DropdownMenuItem
                                      onClick={() => handlePopUpOpen("editWebhook", webhook)}
                                      isDisabled={!isAllowed}
                                    >
                                      <Pencil />
                                      {t("settings-tabs.webhooks.edit")}
                                    </DropdownMenuItem>
                                  )}
                                </ProjectPermissionCan>
                                <ProjectPermissionCan
                                  I={ProjectPermissionActions.Edit}
                                  a={ProjectPermissionSub.Webhooks}
                                >
                                  {(isAllowed) => (
                                    <DropdownMenuItem
                                      onClick={() => handleWebhookDisable(id, !isDisabled)}
                                      isDisabled={
                                        (isUpdateWebhookSubmitting &&
                                          updateWebhookVars?.webhookId === id) ||
                                        !isAllowed
                                      }
                                    >
                                      {isDisabled ? <ToggleRight /> : <ToggleLeft />}
                                      {t(
                                        isDisabled
                                          ? "settings-tabs.webhooks.enable"
                                          : "settings-tabs.webhooks.disable"
                                      )}
                                    </DropdownMenuItem>
                                  )}
                                </ProjectPermissionCan>
                                <ProjectPermissionCan
                                  I={ProjectPermissionActions.Delete}
                                  a={ProjectPermissionSub.Webhooks}
                                >
                                  {(isAllowed) => (
                                    <DropdownMenuItem
                                      variant="danger"
                                      onClick={() => handlePopUpOpen("deleteWebhook", id)}
                                      isDisabled={!isAllowed}
                                    >
                                      <Trash2 />
                                      {t("settings-tabs.webhooks.delete")}
                                    </DropdownMenuItem>
                                  )}
                                </ProjectPermissionCan>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
              </TableBody>
            </Table>
          )}
        </CardContent>
        <AddWebhookForm
          environments={currentProject?.environments}
          isOpen={popUp?.addWebhook?.isOpen}
          onOpenChange={(isOpen) => handlePopUpToggle("addWebhook", isOpen)}
          onCreateWebhook={handleWebhookCreate}
        />
        <AlertDialog
          open={popUp.deleteWebhook.isOpen}
          onOpenChange={(isOpen) => handlePopUpToggle("deleteWebhook", isOpen)}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogMedia>
                <Trash2 />
              </AlertDialogMedia>
              <AlertDialogTitle>{t("settings-tabs.webhooks.delete-title")}</AlertDialogTitle>
              <AlertDialogDescription>
                {t("settings-tabs.webhooks.delete-desc")}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{t("settings-tabs.webhooks.cancel")}</AlertDialogCancel>
              <AlertDialogAction variant="danger" onClick={handleWebhookDelete}>
                {t("settings-tabs.webhooks.delete")}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        <EditWebhookEventsModal
          isOpen={popUp.editWebhook.isOpen}
          onOpenChange={(isOpen) => handlePopUpToggle("editWebhook", isOpen)}
          webhook={popUp.editWebhook.data as TWebhook | undefined}
          isSubmitting={
            isUpdateWebhookSubmitting &&
            updateWebhookVars?.webhookId === (popUp.editWebhook.data as TWebhook | undefined)?.id
          }
          onSave={async (settings) => {
            const webhookId = (popUp.editWebhook.data as TWebhook | undefined)?.id;
            if (!webhookId) return;
            await handleWebhookEventsUpdate(webhookId, settings);
          }}
        />
      </Card>
    );
  },
  {
    action: ProjectPermissionActions.Read,
    subject: ProjectPermissionSub.Webhooks,
    accessRestrictedMode: "dialog"
  }
);
