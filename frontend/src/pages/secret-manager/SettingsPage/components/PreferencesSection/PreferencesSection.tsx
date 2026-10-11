import { useState } from "react";
import { useTranslation } from "react-i18next";

import { createNotification } from "@app/components/notifications";
import { ProjectPermissionCan } from "@app/components/permissions";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldTitle,
  Toggle
} from "@app/components/v3";
import { ProjectPermissionActions, ProjectPermissionSub, useProject } from "@app/context";
import { useUpdateProject } from "@app/hooks/api";

type ToggleKey = "autoCapitalization" | "enforceEncryptedMetadata" | "secretSharing";

export const PreferencesSection = () => {
  const { t } = useTranslation();
  const { currentProject } = useProject();
  const { mutateAsync } = useUpdateProject();
  const [pending, setPending] = useState<Record<ToggleKey, boolean>>({
    autoCapitalization: false,
    enforceEncryptedMetadata: false,
    secretSharing: false
  });

  const isPending = (key: ToggleKey) => pending[key];

  const runToggle = async (
    key: ToggleKey,
    state: boolean,
    successLabel: string,
    mutation: () => Promise<unknown>
  ) => {
    if (!currentProject?.id || pending[key]) return;
    setPending((prev) => ({ ...prev, [key]: true }));
    try {
      await mutation();
      createNotification({
        text: t(
          state ? "settings-tabs.preferences.enabled" : "settings-tabs.preferences.disabled",
          { label: successLabel }
        ),
        type: "success"
      });
    } finally {
      setPending((prev) => ({ ...prev, [key]: false }));
    }
  };

  const handleToggleAutoCapitalization = (state: boolean) =>
    runToggle("autoCapitalization", state, t("settings-tabs.preferences.auto-capitalization"), () =>
      mutateAsync({ projectId: currentProject!.id, autoCapitalization: state })
    );

  const handleToggleEnforceEncryptedMetadata = (state: boolean) =>
    runToggle(
      "enforceEncryptedMetadata",
      state,
      t("settings-tabs.preferences.encrypted-metadata"),
      () =>
        mutateAsync({
          projectId: currentProject!.id,
          enforceEncryptedSecretManagerSecretMetadata: state
        })
    );

  const handleToggleSecretSharing = (state: boolean) =>
    runToggle("secretSharing", state, t("settings-tabs.preferences.secret-sharing"), () =>
      mutateAsync({ projectId: currentProject!.id, secretSharing: state })
    );

  return (
    <Card className="mb-6">
      <CardHeader>
        <CardTitle>{t("settings-tabs.preferences.title")}</CardTitle>
        <CardDescription>{t("settings-tabs.preferences.description")}</CardDescription>
      </CardHeader>
      <CardContent>
        <FieldGroup>
          <Field orientation="horizontal">
            <FieldContent>
              <FieldTitle>{t("settings.project.enforce-capitalization")}</FieldTitle>
              <FieldDescription>
                {t("settings.project.enforce-capitalization-description")}
              </FieldDescription>
            </FieldContent>
            <ProjectPermissionCan
              I={ProjectPermissionActions.Edit}
              a={ProjectPermissionSub.Settings}
            >
              {(isAllowed) => (
                <Toggle
                  id="autoCapitalization"
                  variant="project"
                  checked={currentProject?.autoCapitalization ?? false}
                  disabled={!isAllowed || isPending("autoCapitalization")}
                  onCheckedChange={handleToggleAutoCapitalization}
                />
              )}
            </ProjectPermissionCan>
          </Field>
          <Field orientation="horizontal">
            <FieldContent>
              <FieldTitle>{t("settings-tabs.preferences.encrypted-title")}</FieldTitle>
              <FieldDescription>{t("settings-tabs.preferences.encrypted-desc")}</FieldDescription>
            </FieldContent>
            <ProjectPermissionCan
              I={ProjectPermissionActions.Edit}
              a={ProjectPermissionSub.Settings}
            >
              {(isAllowed) => (
                <Toggle
                  id="enforceEncryptedMetadata"
                  variant="project"
                  checked={currentProject?.enforceEncryptedSecretManagerSecretMetadata ?? false}
                  disabled={!isAllowed || isPending("enforceEncryptedMetadata")}
                  onCheckedChange={handleToggleEnforceEncryptedMetadata}
                />
              )}
            </ProjectPermissionCan>
          </Field>
          <Field orientation="horizontal">
            <FieldContent>
              <FieldTitle>{t("settings-tabs.preferences.sharing-title")}</FieldTitle>
              <FieldDescription>{t("settings-tabs.preferences.sharing-desc")}</FieldDescription>
            </FieldContent>
            <ProjectPermissionCan
              I={ProjectPermissionActions.Edit}
              a={ProjectPermissionSub.Settings}
            >
              {(isAllowed) => (
                <Toggle
                  id="secretSharing"
                  variant="project"
                  checked={currentProject?.secretSharing ?? true}
                  disabled={!isAllowed || isPending("secretSharing")}
                  onCheckedChange={handleToggleSecretSharing}
                />
              )}
            </ProjectPermissionCan>
          </Field>
        </FieldGroup>
      </CardContent>
    </Card>
  );
};
