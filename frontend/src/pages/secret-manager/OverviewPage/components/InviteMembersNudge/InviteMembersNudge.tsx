import { useEffect, useMemo, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { zodResolver } from "@hookform/resolvers/zod";
import { CircleCheckIcon, SendHorizontalIcon, XIcon } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { z } from "zod";

import { createNotification } from "@app/components/notifications";
import Telemetry from "@app/components/utilities/telemetry/Telemetry";
import {
  Button,
  Card,
  CardDescription,
  CardTitle,
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  IconButton,
  Input
} from "@app/components/v3";
import { useOrganization, useProject, useProjectPermission } from "@app/context";
import { emailListSchema, parseEmailList } from "@app/helpers/email";
import { useAddUserToWsNonE2EE, useGetProjectRoles } from "@app/hooks/api";
import { ProjectVersion } from "@app/hooks/api/projects/types";
import { UsePopUpState } from "@app/hooks/usePopUp";
import { filterByGrantConditions, getMemberAssignRoleConditions } from "@app/lib/fn/permission";

import { useFloatingBarClearance } from "./useFloatingBarClearance";

const ACTIVATION_EVENTS = {
  Viewed: "Secrets Activation Modal Viewed",
  Invited: "Secrets Activation Modal Members Invited",
  Dismissed: "Secrets Activation Modal Dismissed"
} as const;

const SUCCESS_AUTO_DISMISS_MS = 3000;

const inviteMembersNudgeFormSchema = z.object({
  emails: emailListSchema
});

export const InviteMembersNudge = ({ popUp, handlePopUpToggle, isLifted = false }: Props) => {
  const { t } = useTranslation();
  const { currentOrg } = useOrganization();
  const { currentProject } = useProject();
  const { permission: projectPermission } = useProjectPermission();

  const orgId = currentOrg?.id || "";
  const projectId = currentProject?.id || "";

  const [isSuccess, setIsSuccess] = useState(false);
  const autoDismissTimeoutRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const isMountedRef = useRef(true);
  const hasViewedRef = useRef(false);

  const isOpen = Boolean(popUp?.inviteMembers?.isOpen);
  const bottomOffset = useFloatingBarClearance(isOpen && isLifted);

  const { data: roles, isPending: isRolesPending } = useGetProjectRoles(
    isOpen ? projectId : "",
    currentProject?.type
  );

  const defaultRole = useMemo(() => {
    const assignRoleConditions = getMemberAssignRoleConditions(projectPermission);
    const assignableRoles = filterByGrantConditions(roles ?? [], {
      getKey: (role) => role.slug,
      allowed: assignRoleConditions?.roles,
      forbidden: assignRoleConditions?.forbiddenRoles
    });
    return assignableRoles.find((role) => role.slug === "member") ?? assignableRoles[0];
  }, [roles, projectPermission]);

  const {
    control,
    handleSubmit,
    reset,
    formState: { isSubmitting }
  } = useForm<TInviteMembersNudgeForm>({
    resolver: zodResolver(inviteMembersNudgeFormSchema),
    defaultValues: { emails: "" }
  });

  const { mutateAsync: addUserToProject } = useAddUserToWsNonE2EE();

  const telemetry = new Telemetry().getInstance();
  const baseEventProps = {
    orgId,
    projectId,
    projectType: currentProject?.type,
    presentation: "card",
    experiment_variant: "card",
    "$feature/secrets-activation-presentation": "card"
  };

  useEffect(() => {
    if (isOpen && !hasViewedRef.current) {
      hasViewedRef.current = true;
      telemetry.capture(ACTIVATION_EVENTS.Viewed, baseEventProps);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (autoDismissTimeoutRef.current) clearTimeout(autoDismissTimeoutRef.current);
    };
  }, []);

  const close = () => {
    if (autoDismissTimeoutRef.current) clearTimeout(autoDismissTimeoutRef.current);
    handlePopUpToggle("inviteMembers", false);
    if (!isMountedRef.current) return;
    reset();
    setIsSuccess(false);
  };

  const onDismiss = () => {
    if (isSubmitting) return;
    telemetry.capture(ACTIVATION_EVENTS.Dismissed, baseEventProps);
    close();
  };

  const onInvite = async ({ emails }: TInviteMembersNudgeForm) => {
    if (!currentProject) return;
    if (!currentOrg?.id) return;
    if (!defaultRole) return;

    if (currentProject.version === ProjectVersion.V1) {
      createNotification({
        type: "error",
        text: t("secret-actions.invite.upgrade")
      });
      return;
    }

    const usernames = parseEmailList(emails);
    if (usernames.length) {
      await addUserToProject({
        usernames,
        orgId: currentOrg.id,
        projectId: currentProject.id,
        projectType: currentProject.type,
        roleSlugs: [defaultRole.slug]
      });
    }

    telemetry.capture(ACTIVATION_EVENTS.Invited, {
      ...baseEventProps,
      invitedCount: usernames.length
    });

    createNotification({
      type: "success",
      text: t("secret-actions.invite.sent")
    });

    if (!isMountedRef.current) return;
    setIsSuccess(true);
    autoDismissTimeoutRef.current = setTimeout(close, SUCCESS_AUTO_DISMISS_MS);
  };

  const canSubmit = !isRolesPending && Boolean(defaultRole);
  const roleName = defaultRole?.name;
  const prefersReducedMotion = useReducedMotion();

  const transition = { duration: prefersReducedMotion ? 0 : 0.2, ease: "easeInOut" as const };
  const hidden = prefersReducedMotion
    ? { opacity: 0, bottom: bottomOffset }
    : { opacity: 0, y: 12, bottom: bottomOffset };
  const shown = { opacity: 1, y: 0, bottom: bottomOffset };

  let roleDescription: string | undefined;
  if (isRolesPending) {
    roleDescription = t("secret-actions.invite.loading-roles");
  } else if (roleName) {
    roleDescription = t("secret-actions.invite.join-as", { role: roleName });
  } else if (!canSubmit) {
    roleDescription = t("secret-actions.invite.cannot-assign");
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="invite-members-nudge"
          role="region"
          aria-label={t("secret-actions.invite.title")}
          data-slot="invite-members-nudge"
          data-state={isSuccess ? "success" : "idle"}
          className="fixed right-4 left-4 z-40 md:left-auto md:w-[24rem]"
          initial={hidden}
          animate={shown}
          exit={hidden}
          transition={transition}
          onKeyDown={(e) => {
            if (e.key !== "Escape" || isSubmitting) return;
            e.stopPropagation();
            if (isSuccess) close();
            else onDismiss();
          }}
        >
          <Card>
            <div data-slot="invite-members-nudge-header" className="flex items-start gap-2">
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <CardTitle>
                  {isSuccess
                    ? t("secret-actions.invite.sent-title")
                    : t("secret-actions.invite.card-title")}
                </CardTitle>
                <CardDescription>
                  {isSuccess
                    ? t("secret-actions.invite.email-coming")
                    : t("secret-actions.invite.bring-teammates")}
                </CardDescription>
              </div>
              <IconButton
                type="button"
                variant="ghost-muted"
                size="xs"
                aria-label={t("secret-actions.invite.dismiss")}
                isDisabled={isSubmitting}
                onClick={isSuccess ? close : onDismiss}
              >
                <XIcon />
              </IconButton>
            </div>
            {isSuccess ? (
              <div
                data-slot="invite-members-nudge-success"
                className="flex items-center gap-2 text-sm text-success"
              >
                <CircleCheckIcon className="size-4 shrink-0" />
                {t("secret-actions.invite.on-the-way")}
              </div>
            ) : (
              <form
                data-slot="invite-members-nudge-form"
                onSubmit={handleSubmit(onInvite)}
                className="flex flex-col gap-3"
              >
                <Controller
                  control={control}
                  name="emails"
                  render={({ field, fieldState: { error } }) => (
                    <Field>
                      <FieldLabel htmlFor="invite-members-nudge-emails">
                        {t("secret-actions.invite.emails")}
                      </FieldLabel>
                      <Input
                        id="invite-members-nudge-emails"
                        type="text"
                        autoComplete="off"
                        isError={Boolean(error)}
                        disabled={!canSubmit}
                        placeholder={t("secret-actions.invite.emails-placeholder-short")}
                        {...field}
                      />
                      <FieldDescription>{roleDescription}</FieldDescription>
                      <FieldError>{error?.message}</FieldError>
                    </Field>
                  )}
                />
                <div
                  data-slot="invite-members-nudge-actions"
                  className="flex items-center justify-end gap-2"
                >
                  <Button
                    variant="ghost"
                    size="sm"
                    type="button"
                    isDisabled={isSubmitting}
                    onClick={onDismiss}
                  >
                    {t("secret-actions.invite.not-now")}
                  </Button>
                  <Button
                    type="submit"
                    variant="project"
                    size="sm"
                    isPending={isSubmitting}
                    isDisabled={isSubmitting || !canSubmit}
                  >
                    <SendHorizontalIcon />
                    {t("secret-actions.invite.send-invites")}
                  </Button>
                </div>
              </form>
            )}
          </Card>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

type TInviteMembersNudgeForm = z.infer<typeof inviteMembersNudgeFormSchema>;

type Props = {
  popUp: UsePopUpState<["inviteMembers"]>;
  handlePopUpToggle: (popUpName: keyof UsePopUpState<["inviteMembers"]>, state?: boolean) => void;
  isLifted?: boolean;
};
