import { cloneElement, type ComponentProps, type ReactElement, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  ChevronDown,
  ChevronsLeftRightEllipsisIcon,
  ClipboardPasteIcon,
  FingerprintIcon,
  FolderIcon,
  HexagonIcon,
  ImportIcon,
  KeyIcon,
  ListPlusIcon,
  PlusIcon,
  RefreshCwIcon,
  UploadIcon
} from "lucide-react";

import { ProjectPermissionCan } from "@app/components/permissions";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
  IconButton,
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from "@app/components/v3";
import { ProjectPermissionSub } from "@app/context";
import { ProjectPermissionProxiedServiceActions } from "@app/context/ProjectPermissionContext/types";
import type {
  SecretsAddResourceAction,
  SecretsAddResourceMenuLevel,
  SecretsAddResourceMenuSource
} from "@app/lib/analytics";

type MenuItemTooltipProps = {
  children: ReactElement<ComponentProps<typeof DropdownMenuItem>>;
  content: ReactNode;
  isDisabled: boolean;
};

function MenuItemTooltip({ children, content, isDisabled }: MenuItemTooltipProps) {
  const trigger = isDisabled
    ? cloneElement(children, {
        isDisabled: true,
        isDisabledFocusable: true
      })
    : children;

  return (
    <Tooltip open={isDisabled ? undefined : false}>
      <TooltipTrigger asChild>{trigger}</TooltipTrigger>
      <TooltipContent side="left">{content}</TooltipContent>
    </Tooltip>
  );
}

export type AddResourceButtonsProps = {
  onMenuOpen: (
    source: SecretsAddResourceMenuSource,
    menuLevel: SecretsAddResourceMenuLevel
  ) => void;
  onActionSelect: (action: SecretsAddResourceAction, source: SecretsAddResourceMenuSource) => void;
  onAddSecret: () => void;
  onAddFolder: () => void;
  onAddDyanamicSecret: () => void;
  onAddSecretRotation: () => void;
  onAddHoneyToken: () => void;
  onAddProxiedService: () => void;
  onAddSecretImport: () => void;
  onAddSecretSync: () => void;
  onImportSecrets: () => void;
  onCopySecrets: () => void;
  canCopySecrets: boolean;
  isCopySecretsDisabled: boolean;
  copySecretsDisabledReason?: string;
  onImportFromVault: () => void;
  onImportFromDoppler: () => void;
  isDyanmicSecretAvailable: boolean;
  isSecretRotationAvailable: boolean;
  isHoneyTokenAvailable: boolean;
  isSecretImportAvailable: boolean;
  isSingleEnvSelected: boolean;
  hasVaultConnection: boolean;
  hasDopplerConnection: boolean;
  isDisabled?: boolean;
  variant?: "toolbar" | "object-type";
  canCreateSecrets: boolean;
  canCreateFolders: boolean;
  canCreateHoneyTokens: boolean;
  canCreateSecretSyncs: boolean;
};

export function AddResourceButtons({
  onMenuOpen,
  onActionSelect,
  onAddSecret,
  onAddFolder,
  onAddDyanamicSecret,
  onAddSecretRotation,
  onAddHoneyToken,
  onAddProxiedService,
  onAddSecretImport,
  onAddSecretSync,
  onImportSecrets,
  onCopySecrets,
  canCopySecrets,
  isCopySecretsDisabled,
  copySecretsDisabledReason,
  onImportFromVault,
  onImportFromDoppler,
  isDyanmicSecretAvailable,
  isSecretRotationAvailable,
  isHoneyTokenAvailable,
  isSecretImportAvailable,
  isSingleEnvSelected,
  hasVaultConnection,
  hasDopplerConnection,
  isDisabled,
  variant = "toolbar",
  canCreateSecrets,
  canCreateFolders,
  canCreateHoneyTokens,
  canCreateSecretSyncs
}: AddResourceButtonsProps) {
  const { t } = useTranslation();
  const selectAction = (action: SecretsAddResourceAction, callback: () => void) => () => {
    onActionSelect(action, variant);
    callback();
  };

  return (
    <DropdownMenu onOpenChange={(isOpen) => isOpen && onMenuOpen(variant, "root")}>
      <DropdownMenuTrigger asChild>
        {variant === "object-type" ? (
          <IconButton
            aria-label={
              isDisabled
                ? t("secret-actions.add-menu.draft-in-progress")
                : t("secret-actions.add-menu.add-another")
            }
            className="mx-auto border-0 [&>svg]:!size-4"
            isDisabled={isDisabled}
            size="2xs"
            variant="ghost-muted"
          >
            {isDisabled ? <KeyIcon className="text-secret" /> : <PlusIcon />}
          </IconButton>
        ) : (
          <Button variant="project">
            <ChevronDown />
            {t("secret-actions.add-menu.add-new")}
          </Button>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align={variant === "object-type" ? "start" : "end"}>
        <DropdownMenuLabel>{t("secret-actions.add-menu.basic")}</DropdownMenuLabel>
        {variant === "toolbar" && (
          <MenuItemTooltip
            isDisabled={!canCreateSecrets}
            content={t("secret-actions.add-menu.access-restricted")}
          >
            <DropdownMenuItem
              onClick={selectAction("secret", onAddSecret)}
              isDisabled={!canCreateSecrets}
            >
              <KeyIcon className="text-secret" />
              {t("secret-actions.add-menu.add-secret")}
            </DropdownMenuItem>
          </MenuItemTooltip>
        )}
        <MenuItemTooltip
          isDisabled={!canCreateSecrets}
          content={t("secret-actions.add-menu.access-restricted")}
        >
          <DropdownMenuItem
            onClick={selectAction("upload-secrets", onImportSecrets)}
            isDisabled={!canCreateSecrets}
          >
            <UploadIcon className="text-accent" />
            {t("secret-actions.import.upload-secrets")}
          </DropdownMenuItem>
        </MenuItemTooltip>
        <MenuItemTooltip
          isDisabled={!canCreateFolders}
          content={t("secret-actions.add-menu.access-restricted")}
        >
          <DropdownMenuItem
            onClick={selectAction("folder", onAddFolder)}
            isDisabled={!canCreateFolders}
          >
            <FolderIcon className="text-folder" />
            {t("secret-actions.add-menu.add-folder")}
          </DropdownMenuItem>
        </MenuItemTooltip>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>{t("secret-actions.add-menu.advanced")}</DropdownMenuLabel>
        <MenuItemTooltip
          isDisabled={!isDyanmicSecretAvailable}
          content={t("secret-actions.add-menu.access-restricted")}
        >
          <DropdownMenuItem
            onClick={selectAction("dynamic-secret", onAddDyanamicSecret)}
            isDisabled={!isDyanmicSecretAvailable}
          >
            <FingerprintIcon className="text-dynamic-secret" />
            {t("secret-actions.add-menu.dynamic-secret")}
          </DropdownMenuItem>
        </MenuItemTooltip>
        <MenuItemTooltip
          isDisabled={!isSecretRotationAvailable}
          content={t("secret-actions.add-menu.access-restricted")}
        >
          <DropdownMenuItem
            onClick={selectAction("secret-rotation", onAddSecretRotation)}
            isDisabled={!isSecretRotationAvailable}
          >
            <RefreshCwIcon className="text-secret-rotation" />
            {t("secret-actions.add-menu.secret-rotation")}
          </DropdownMenuItem>
        </MenuItemTooltip>
        <MenuItemTooltip
          isDisabled={!isHoneyTokenAvailable || !canCreateHoneyTokens}
          content={t("secret-actions.add-menu.access-restricted")}
        >
          <DropdownMenuItem
            onClick={selectAction("honey-token", onAddHoneyToken)}
            isDisabled={!isHoneyTokenAvailable || !canCreateHoneyTokens}
          >
            <HexagonIcon className="text-warning" />
            {t("secret-actions.add-menu.honey-token")}
          </DropdownMenuItem>
        </MenuItemTooltip>
        <ProjectPermissionCan
          I={ProjectPermissionProxiedServiceActions.Create}
          a={ProjectPermissionSub.ProxiedServices}
        >
          {(isAllowed) => (
            <MenuItemTooltip
              isDisabled={!isSingleEnvSelected || !isAllowed}
              content={
                !isAllowed
                  ? t("secret-actions.add-menu.access-restricted")
                  : t("secret-actions.add-menu.select-proxied")
              }
            >
              <DropdownMenuItem
                onClick={selectAction("proxied-service", onAddProxiedService)}
                isDisabled={!isSingleEnvSelected || !isAllowed}
              >
                <ChevronsLeftRightEllipsisIcon className="text-proxied-service" />
                {t("secret-actions.add-menu.proxied-service")}
              </DropdownMenuItem>
            </MenuItemTooltip>
          )}
        </ProjectPermissionCan>
        <DropdownMenuSub onOpenChange={(isOpen) => isOpen && onMenuOpen(variant, "more")}>
          <DropdownMenuSubTrigger>
            <ListPlusIcon />
            {t("secret-actions.create.add-more")}
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            <MenuItemTooltip
              isDisabled={!isSecretImportAvailable || !isSingleEnvSelected}
              content={
                !isSecretImportAvailable
                  ? t("secret-actions.add-menu.access-restricted")
                  : t("secret-actions.add-menu.select-import")
              }
            >
              <DropdownMenuItem
                onSelect={selectAction("secret-import", onAddSecretImport)}
                isDisabled={!isSecretImportAvailable || !isSingleEnvSelected}
              >
                <ImportIcon className="text-import" />
                {t("secret-actions.add-menu.secret-import")}
              </DropdownMenuItem>
            </MenuItemTooltip>
            <MenuItemTooltip
              isDisabled={isCopySecretsDisabled || !canCopySecrets}
              content={
                !canCopySecrets
                  ? t("secret-actions.add-menu.access-restricted")
                  : (copySecretsDisabledReason ?? t("secret-actions.add-menu.copy-unavailable"))
              }
            >
              <DropdownMenuItem
                onSelect={selectAction("copy-secrets", onCopySecrets)}
                isDisabled={isCopySecretsDisabled || !canCopySecrets}
              >
                <ClipboardPasteIcon className="text-accent" />
                {t("secret-actions.copy.title")}
              </DropdownMenuItem>
            </MenuItemTooltip>
            <MenuItemTooltip
              isDisabled={!canCreateSecretSyncs || !isSingleEnvSelected}
              content={
                !canCreateSecretSyncs
                  ? t("secret-actions.add-menu.access-restricted")
                  : t("secret-actions.add-menu.select-sync")
              }
            >
              <DropdownMenuItem
                onSelect={selectAction("secret-sync", onAddSecretSync)}
                isDisabled={!canCreateSecretSyncs || !isSingleEnvSelected}
              >
                <RefreshCwIcon className="text-accent" />
                {t("secret-actions.add-menu.secret-sync")}
              </DropdownMenuItem>
            </MenuItemTooltip>
            {(hasVaultConnection || hasDopplerConnection) && <DropdownMenuSeparator />}
            {hasVaultConnection && (
              <MenuItemTooltip
                isDisabled={!canCreateSecrets || !isSingleEnvSelected}
                content={
                  isSingleEnvSelected
                    ? t("secret-actions.add-menu.access-restricted")
                    : t("secret-actions.add-menu.select-vault")
                }
              >
                <DropdownMenuItem
                  onSelect={selectAction("import-from-vault", onImportFromVault)}
                  isDisabled={!canCreateSecrets || !isSingleEnvSelected}
                >
                  <div className="flex w-4.5 justify-center rounded-full bg-foreground/75">
                    <img
                      src="/images/integrations/Vault.png"
                      alt="HashiCorp Vault"
                      className="mt-0.5 h-4 w-4"
                    />
                  </div>
                  {t("secret-actions.add-menu.from-vault")}
                </DropdownMenuItem>
              </MenuItemTooltip>
            )}
            {hasDopplerConnection && (
              <MenuItemTooltip
                isDisabled={!canCreateSecrets || !isSingleEnvSelected}
                content={
                  isSingleEnvSelected
                    ? t("secret-actions.add-menu.access-restricted")
                    : t("secret-actions.add-menu.select-doppler")
                }
              >
                <DropdownMenuItem
                  onSelect={selectAction("import-from-doppler", onImportFromDoppler)}
                  isDisabled={!canCreateSecrets || !isSingleEnvSelected}
                >
                  <div className="flex w-4.5 justify-center rounded-full bg-foreground/75">
                    <img
                      src="/images/integrations/Doppler.png"
                      alt="Doppler"
                      className="mt-0.5 h-4 w-4"
                    />
                  </div>
                  {t("secret-actions.add-menu.from-doppler")}
                </DropdownMenuItem>
              </MenuItemTooltip>
            )}
          </DropdownMenuSubContent>
        </DropdownMenuSub>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
