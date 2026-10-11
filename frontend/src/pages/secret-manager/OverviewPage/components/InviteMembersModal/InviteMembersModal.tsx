import { useEffect, useMemo, useRef } from "react";
import { Controller, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { zodResolver } from "@hookform/resolvers/zod";
import { InfoIcon, SendHorizontalIcon } from "lucide-react";
import { z } from "zod";

import { createNotification } from "@app/components/notifications";
import { RoleOption } from "@app/components/roles";
import Telemetry from "@app/components/utilities/telemetry/Telemetry";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  FieldError,
  FieldLabel,
  FilterableSelect,
  TextArea,
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from "@app/components/v3";
import { useOrganization, useProject, useProjectPermission } from "@app/context";
import { emailListSchema, parseEmailList } from "@app/helpers/email";
import { useAddUserToWsNonE2EE, useGetProjectRoles } from "@app/hooks/api";
import { ProjectVersion } from "@app/hooks/api/projects/types";
import { UsePopUpState } from "@app/hooks/usePopUp";
import { filterByGrantConditions, getMemberAssignRoleConditions } from "@app/lib/fn/permission";

const ACTIVATION_EVENTS = {
  Viewed: "Secrets Activation Modal Viewed",
  Invited: "Secrets Activation Modal Members Invited",
  Dismissed: "Secrets Activation Modal Dismissed"
} as const;

const DEFAULT_PROJECT_ROLE = { slug: "member", name: "Member" };

const inviteMembersFormSchema = z.object({
  emails: emailListSchema,
  projectRole: z
    .object({
      slug: z.string().min(1),
      name: z.string().min(1)
    })
    .default(DEFAULT_PROJECT_ROLE)
});

type TInviteMembersForm = z.infer<typeof inviteMembersFormSchema>;

type Props = {
  experimentVariant: "control" | null;
  popUp: UsePopUpState<["inviteMembers"]>;
  handlePopUpToggle: (popUpName: keyof UsePopUpState<["inviteMembers"]>, state?: boolean) => void;
};

export const InviteMembersModal = ({ popUp, handlePopUpToggle, experimentVariant }: Props) => {
  const { t } = useTranslation();
  const { currentOrg } = useOrganization();
  const { currentProject } = useProject();
  const { permission: projectPermission } = useProjectPermission();

  const orgId = currentOrg?.id || "";
  const projectId = currentProject?.id || "";

  const { data: roles, isPending: isProjectRolesLoading } = useGetProjectRoles(
    projectId,
    currentProject?.type
  );

  const assignRoleConditions = useMemo(
    () => getMemberAssignRoleConditions(projectPermission),
    [projectPermission]
  );

  const filteredRoles = useMemo(
    () =>
      filterByGrantConditions(roles ?? [], {
        getKey: (role) => role.slug,
        allowed: assignRoleConditions?.roles,
        forbidden: assignRoleConditions?.forbiddenRoles
      }),
    [roles, assignRoleConditions]
  );

  const {
    control,
    handleSubmit,
    reset,
    formState: { isSubmitting }
  } = useForm<TInviteMembersForm>({
    resolver: zodResolver(inviteMembersFormSchema),
    defaultValues: { emails: "", projectRole: DEFAULT_PROJECT_ROLE }
  });

  const { mutateAsync: addUserToProject } = useAddUserToWsNonE2EE();

  const telemetry = new Telemetry().getInstance();
  const baseEventProps = {
    orgId,
    projectId,
    projectType: currentProject?.type,
    presentation: "modal",
    experiment_variant: experimentVariant,
    "$feature/secrets-activation-presentation": experimentVariant
  };
  const hasViewedRef = useRef(false);

  const isOpen = popUp?.inviteMembers?.isOpen;
  useEffect(() => {
    if (isOpen && !hasViewedRef.current) {
      hasViewedRef.current = true;
      telemetry.capture(ACTIVATION_EVENTS.Viewed, baseEventProps);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const onInvite = async ({ emails, projectRole }: TInviteMembersForm) => {
    if (!currentProject) return;
    if (!currentOrg?.id) return;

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
        roleSlugs: [projectRole.slug]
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
    handlePopUpToggle("inviteMembers", false);
    reset();
  };

  return (
    <Dialog
      open={popUp?.inviteMembers?.isOpen}
      onOpenChange={(open) => {
        handlePopUpToggle("inviteMembers", open);
        if (!open) reset();
      }}
    >
      <DialogContent
        className="sm:max-w-md"
        showCloseButton={false}
        onInteractOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>{t("secret-actions.invite.title")}</DialogTitle>
          <DialogDescription>{t("secret-actions.invite.description")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onInvite)} className="flex flex-col gap-4">
          <Controller
            control={control}
            name="emails"
            render={({ field, fieldState: { error } }) => (
              <Field>
                <FieldLabel htmlFor="invite-members-emails">
                  {t("secret-actions.invite.emails")}
                </FieldLabel>
                <TextArea
                  id="invite-members-emails"
                  rows={1}
                  className="min-h-8"
                  isError={Boolean(error)}
                  placeholder={t("secret-actions.invite.emails-placeholder")}
                  {...field}
                />
                <FieldError>{error?.message}</FieldError>
              </Field>
            )}
          />
          <Controller
            control={control}
            name="projectRole"
            render={({ field: { value, onChange }, fieldState: { error } }) => (
              <Field>
                <FieldLabel
                  htmlFor="invite-members-project-role"
                  className="flex items-center gap-1.5"
                >
                  {t("secret-actions.invite.project-role")}
                  <Tooltip>
                    <TooltipTrigger tabIndex={-1} asChild>
                      <span>
                        <InfoIcon className="size-3 text-muted" />
                      </span>
                    </TooltipTrigger>
                    <TooltipContent className="max-w-md">
                      {t("secret-actions.invite.role-help")}
                    </TooltipContent>
                  </Tooltip>
                </FieldLabel>
                <FilterableSelect
                  inputId="invite-members-project-role"
                  isLoading={Boolean(projectId) && isProjectRolesLoading}
                  value={value}
                  onChange={onChange}
                  options={filteredRoles}
                  getOptionValue={(option) => option.slug}
                  getOptionLabel={(option) => option.name}
                  placeholder={t("secret-actions.invite.select-role")}
                  isError={Boolean(error)}
                  components={{ Option: RoleOption }}
                />
                <FieldError>{error?.message}</FieldError>
              </Field>
            )}
          />
          <DialogFooter>
            <Button
              variant="ghost"
              type="button"
              onClick={() => {
                telemetry.capture(ACTIVATION_EVENTS.Dismissed, baseEventProps);
                handlePopUpToggle("inviteMembers", false);
                reset();
              }}
            >
              {t("secret-actions.invite.maybe-later")}
            </Button>
            <Button
              type="submit"
              variant="project"
              isPending={isSubmitting}
              isDisabled={isSubmitting}
            >
              <SendHorizontalIcon />
              {t("secret-actions.invite.send")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
