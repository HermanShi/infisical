import { useState } from "react";
import { useTranslation } from "react-i18next";
import { BotIcon, ChevronDownIcon, ClockIcon, ShieldIcon, TriangleAlertIcon } from "lucide-react";

import {
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuTrigger,
  Input,
  Popover,
  PopoverAnchor,
  PopoverContent,
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from "@app/components/v3";
import { SecretFolderRole } from "@app/hooks/api/folderAccess";

import {
  DEFAULT_TEMPORARY_RANGE,
  FOLDER_ROLE_TIER_LABEL_KEYS,
  TEMPORARY_RANGE_PRESETS
} from "./folder-access.const";
import {
  formatExpirationTime,
  formatExpiryFull,
  isValidTemporaryRange,
  TFolderAccessActor
} from "./folder-access.utils";
import { TierDropdown } from "./TierDropdown";

const ActorIdentity = ({ actor }: { actor: TFolderAccessActor }) => {
  const { t } = useTranslation();

  return (
    <>
      <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-neutral/10 text-xs font-semibold text-accent">
        {actor.type === "identity" ? <BotIcon className="size-4" /> : actor.initials}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-1.5">
          <p className="truncate text-sm font-medium text-foreground">{actor.name}</p>
          {actor.isProjectAdmin && (
            <Badge variant="neutral" iconPosition="left" className="min-h-0 shrink-0 py-0">
              <ShieldIcon />
              {t("secret-resources.folder.admin")}
            </Badge>
          )}
        </div>
        <p className="truncate text-xs text-muted">{actor.subtitle}</p>
      </div>
    </>
  );
};

type Props = {
  actor: TFolderAccessActor;
  isDisabled?: boolean;
  onSetTier: (tier: SecretFolderRole) => void;
  onSetTemporaryRange: (range: string) => void;
  onMakePermanent: () => void;
  onRemove: () => void;
};

export const FolderAccessRow = ({
  actor,
  isDisabled,
  onSetTier,
  onSetTemporaryRange,
  onMakePermanent,
  onRemove
}: Props) => {
  const { t } = useTranslation();
  const [isTemporaryOpen, setIsTemporaryOpen] = useState(false);
  const [range, setRange] = useState(actor.access?.temporaryRange || DEFAULT_TEMPORARY_RANGE);

  const { access } = actor;
  const firstName = actor.name.split(" ")[0];
  const isRangeValid = isValidTemporaryRange(range);
  const roleNames = actor.roles.map((role) => role.name).join(", ");

  const remainingTime =
    access?.isTemporary && access?.temporaryAccessEndTime
      ? formatExpirationTime(access.temporaryAccessEndTime, Date.now(), undefined, t)
      : null;

  const openTemporary = () => {
    setRange(access?.temporaryRange || DEFAULT_TEMPORARY_RANGE);
    setIsTemporaryOpen(true);
  };

  // admins already have full access everywhere and cannot be granted folder access, so the row is
  // shown for completeness with no controls at all
  if (actor.isProjectAdmin) {
    return (
      <div className="flex items-center gap-3 border-b border-border py-3">
        <ActorIdentity actor={actor} />
        <p className="shrink-0 text-sm text-muted">{t("secret-resources.folder.admin-full")}</p>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3 border-b border-border py-3">
      <ActorIdentity actor={actor} />

      {Boolean(remainingTime && remainingTime?.expiresAt) && (
        <Tooltip>
          <TooltipTrigger>
            <Badge variant={remainingTime?.isExpired ? "danger" : "neutral"} className="shrink-0">
              <ClockIcon />
              {remainingTime?.isExpired
                ? t("secret-resources.folder.access-expired")
                : t("secret-resources.folder.expires-in", { time: remainingTime?.value })}
            </Badge>
          </TooltipTrigger>
          <TooltipContent>
            {t("secret-resources.folder.expires-on", {
              state: remainingTime?.isExpired
                ? t("secret-resources.folder.state-expired")
                : t("secret-resources.folder.state-expires"),
              datetime: formatExpiryFull(remainingTime?.expiresAt || new Date())
            })}
          </TooltipContent>
        </Tooltip>
      )}

      {access && actor.roles.length > 0 && (
        <Tooltip>
          <TooltipTrigger>
            <Badge variant="warning" className="shrink-0">
              {t("secret-resources.folder.overrides-role")}
            </Badge>
          </TooltipTrigger>
          <TooltipContent>
            {t("secret-resources.folder.overrides-role-tooltip", { name: actor.name })}
          </TooltipContent>
        </Tooltip>
      )}

      <Popover open={isTemporaryOpen} onOpenChange={setIsTemporaryOpen}>
        <PopoverAnchor asChild>
          <div className="shrink-0">
            <DropdownMenu>
              {access ? (
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-28 justify-between"
                    isDisabled={isDisabled}
                  >
                    {t(FOLDER_ROLE_TIER_LABEL_KEYS[access.permission])}
                    <ChevronDownIcon />
                  </Button>
                </DropdownMenuTrigger>
              ) : (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <DropdownMenuTrigger asChild>
                      <Button variant="outline" size="sm" isDisabled={isDisabled}>
                        <TriangleAlertIcon className="text-warning" />
                        {t("secret-resources.folder.from-project-role")}
                        <ChevronDownIcon />
                      </Button>
                    </DropdownMenuTrigger>
                  </TooltipTrigger>
                  <TooltipContent side="left" className="flex max-w-64 flex-col gap-0.5">
                    <span className="font-medium">
                      {t("secret-resources.folder.project-roles")}
                    </span>
                    <span className="opacity-70">
                      {roleNames || t("secret-resources.folder.no-project-role")}
                    </span>
                  </TooltipContent>
                </Tooltip>
              )}
              <TierDropdown
                activeTier={access?.permission ?? null}
                headerNote={
                  access
                    ? undefined
                    : t("secret-resources.folder.set-override", { name: firstName })
                }
                temporaryLabel={
                  remainingTime && remainingTime?.expiresAt ? (
                    <div className="flex flex-col gap-1">
                      <p>{t("secret-resources.folder.edit-temporary")}</p>
                      <p className="text-xs text-foreground opacity-50">
                        {remainingTime.isExpired
                          ? t("secret-resources.folder.expired")
                          : t("secret-resources.folder.expires-in-label", {
                              time: remainingTime.value
                            })}
                      </p>
                    </div>
                  ) : (
                    t("secret-resources.folder.add-temporary")
                  )
                }
                onSelectTier={onSetTier}
                onEditTemporaryAccess={openTemporary}
                onRemove={access ? onRemove : undefined}
                removeLabel={t("secret-resources.folder.remove-menu")}
              />
            </DropdownMenu>
          </div>
        </PopoverAnchor>

        <PopoverContent
          align="end"
          className="w-72 space-y-3 p-4"
          onFocusOutside={(e) => e.preventDefault()}
        >
          <div className="space-y-1">
            <p className="text-sm font-medium text-foreground">
              {t("secret-resources.folder.temporary-access")}
            </p>
            <p className="text-xs text-muted">
              {t("secret-resources.folder.temporary-description")}
            </p>
          </div>
          <Input
            value={range}
            onChange={(e) => setRange(e.target.value)}
            placeholder={DEFAULT_TEMPORARY_RANGE}
          />
          <div className="flex gap-1.5">
            {TEMPORARY_RANGE_PRESETS.map((preset) => (
              <Button key={preset} variant="outline" size="xs" onClick={() => setRange(preset)}>
                {preset}
              </Button>
            ))}
          </div>
          {!isRangeValid && (
            <p className="text-xs text-danger">{t("secret-resources.folder.duration-invalid")}</p>
          )}
          <div className="flex justify-between gap-2">
            {remainingTime && remainingTime.expiresAt ? (
              <Button
                variant="ghost"
                size="sm"
                className="text-danger"
                onClick={() => {
                  onMakePermanent();
                  setIsTemporaryOpen(false);
                }}
              >
                {t("secret-resources.folder.remove-expiration")}
              </Button>
            ) : (
              <span />
            )}
            <Button
              variant="project"
              size="sm"
              isDisabled={!isRangeValid}
              onClick={() => {
                onSetTemporaryRange(range);
                setIsTemporaryOpen(false);
              }}
            >
              {t("secret-resources.common.apply")}
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
};
