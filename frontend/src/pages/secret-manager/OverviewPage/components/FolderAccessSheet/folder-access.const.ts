import { SecretFolderRole } from "@app/hooks/api/folderAccess";

export type TFolderRoleTier = {
  value: SecretFolderRole;
  labelKey: string;
  descriptionKey: string;
};

// ordered least to most privileged; each tier is a superset of the one above it
export const FOLDER_ROLE_TIERS: TFolderRoleTier[] = [
  {
    value: SecretFolderRole.List,
    labelKey: "secret-resources.folder.tier-list",
    descriptionKey: "secret-resources.folder.tier-list-description"
  },
  {
    value: SecretFolderRole.Read,
    labelKey: "secret-resources.folder.tier-read",
    descriptionKey: "secret-resources.folder.tier-read-description"
  },
  {
    value: SecretFolderRole.Edit,
    labelKey: "secret-resources.folder.tier-edit",
    descriptionKey: "secret-resources.folder.tier-edit-description"
  },
  {
    value: SecretFolderRole.Manage,
    labelKey: "secret-resources.folder.tier-manage",
    descriptionKey: "secret-resources.folder.tier-manage-description"
  },
  {
    value: SecretFolderRole.FullAccess,
    labelKey: "secret-resources.folder.tier-full-access",
    descriptionKey: "secret-resources.folder.tier-full-access-description"
  }
];

export const FOLDER_ROLE_TIER_LABEL_KEYS: Record<SecretFolderRole, string> =
  FOLDER_ROLE_TIERS.reduce(
    (acc, tier) => ({ ...acc, [tier.value]: tier.labelKey }),
    {} as Record<SecretFolderRole, string>
  );

// English labels for callers outside this directory. Visible copy inside this directory uses the keys above.
const FOLDER_ROLE_TIER_LABELS_EN: Record<SecretFolderRole, string> = {
  [SecretFolderRole.List]: "List",
  [SecretFolderRole.Read]: "Read",
  [SecretFolderRole.Edit]: "Edit",
  [SecretFolderRole.Manage]: "Manage",
  [SecretFolderRole.FullAccess]: "Full Access"
};

export const FOLDER_ROLE_TIER_LABELS = FOLDER_ROLE_TIER_LABELS_EN;

export const TEMPORARY_RANGE_PRESETS = ["30m", "4h", "1d"];

export const DEFAULT_TEMPORARY_RANGE = "1h";
