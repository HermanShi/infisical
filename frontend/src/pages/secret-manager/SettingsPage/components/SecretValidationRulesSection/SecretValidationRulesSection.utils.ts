import {
  DatabaseIcon,
  EqualNotIcon,
  HashIcon,
  KeyRoundIcon,
  LayersIcon,
  LucideIcon,
  RulerIcon,
  TerminalIcon,
  TextCursorInputIcon,
  TextIcon
} from "lucide-react";
import { z } from "zod";

import {
  DynamicSecretRuleProvider,
  MAX_PREVENT_DUPLICATE_SECRET_VALUE_VERSIONS,
  SecretRotationRuleProvider,
  SecretValidationRuleType,
  TConstraints,
  TValueConstraints
} from "@app/hooks/api/secretValidationRules";

export { DynamicSecretRuleProvider, SecretRotationRuleProvider };

// The editor works in a list of constraints; the API groups them by target. `RuleType` is the local
// alias the form and the cards were built against.
export const RuleType = SecretValidationRuleType;
export type RuleType = SecretValidationRuleType;

export enum ConstraintType {
  MinLength = "min-length",
  MaxLength = "max-length",
  RegexPattern = "regex-pattern",
  RequiredPrefix = "required-prefix",
  RequiredSuffix = "required-suffix",
  PreventValueReuse = "prevent-value-reuse"
}

export enum ConstraintTarget {
  SecretKey = "key",
  SecretValue = "value",
  GeneratedPassword = "password"
}

type TTranslate = (key: string, options?: Record<string, unknown>) => string;

export type TConstraintOption = {
  type: ConstraintType;
  label: string;
  description: string;
  cardDescription?: string;
  placeholder: string | number;
  icon: LucideIcon;
  allowedTargets?: ConstraintTarget[];
};

export const getConstraintOptions = (t: TTranslate): TConstraintOption[] => [
  {
    type: ConstraintType.MinLength,
    label: t("settings-tabs.rules.min-length"),
    description: t("settings-tabs.rules.min-length-desc"),
    placeholder: 8,
    icon: RulerIcon
  },
  {
    type: ConstraintType.MaxLength,
    label: t("settings-tabs.rules.max-length"),
    description: t("settings-tabs.rules.max-length-desc"),
    placeholder: 256,
    icon: RulerIcon
  },
  {
    type: ConstraintType.RegexPattern,
    label: t("settings-tabs.rules.regex"),
    description: t("settings-tabs.rules.regex-desc"),
    placeholder: "^[A-Z_]+$",
    icon: HashIcon
  },
  {
    type: ConstraintType.RequiredPrefix,
    label: t("settings-tabs.rules.prefix"),
    description: t("settings-tabs.rules.prefix-desc"),
    placeholder: "PREFIX-",
    icon: TextCursorInputIcon
  },
  {
    type: ConstraintType.RequiredSuffix,
    label: t("settings-tabs.rules.suffix"),
    description: t("settings-tabs.rules.suffix-desc"),
    placeholder: "-SUFFIX",
    icon: TextIcon
  },
  {
    type: ConstraintType.PreventValueReuse,
    label: t("settings-tabs.rules.reuse"),
    description: t("settings-tabs.rules.reuse-desc"),
    cardDescription: t("settings-tabs.rules.reuse-card"),
    placeholder: 10,
    icon: EqualNotIcon,
    allowedTargets: [ConstraintTarget.SecretValue]
  }
];

export const getConstraintValueLabels = (t: TTranslate): Record<ConstraintType, string> => ({
  [ConstraintType.MinLength]: t("settings-tabs.rules.characters"),
  [ConstraintType.MaxLength]: t("settings-tabs.rules.characters"),
  [ConstraintType.RegexPattern]: t("settings-tabs.rules.pattern"),
  [ConstraintType.RequiredPrefix]: t("settings-tabs.rules.text"),
  [ConstraintType.RequiredSuffix]: t("settings-tabs.rules.text"),
  [ConstraintType.PreventValueReuse]: t("settings-tabs.rules.versions-to-check")
});

export const getConstraintTypeLabels = (t: TTranslate): Record<ConstraintType, string> => ({
  [ConstraintType.MinLength]: t("settings-tabs.rules.min-length"),
  [ConstraintType.MaxLength]: t("settings-tabs.rules.max-length"),
  [ConstraintType.RegexPattern]: t("settings-tabs.rules.regex"),
  [ConstraintType.RequiredPrefix]: t("settings-tabs.rules.prefix"),
  [ConstraintType.RequiredSuffix]: t("settings-tabs.rules.suffix"),
  [ConstraintType.PreventValueReuse]: t("settings-tabs.rules.reuse")
});

export const getRuleTypeLabels = (t: TTranslate): Record<RuleType, string> => ({
  [RuleType.StaticSecrets]: t("settings-tabs.rules.type-static"),
  [RuleType.DynamicSecrets]: t("settings-tabs.rules.type-dynamic"),
  [RuleType.SecretRotations]: t("settings-tabs.rules.type-rotations")
});

export type TProviderOption<T extends string> = {
  value: T;
  label: string;
  icon: LucideIcon;
};

export const getDynamicSecretProviderOptions = (
  t: TTranslate
): TProviderOption<DynamicSecretRuleProvider>[] => [
  {
    value: DynamicSecretRuleProvider.SqlDatabase,
    label: t("settings-tabs.rules.provider-sql"),
    icon: DatabaseIcon
  },
  { value: DynamicSecretRuleProvider.Milvus, label: "Milvus", icon: LayersIcon }
];

export const getSecretRotationProviderOptions = (
  t: TTranslate
): TProviderOption<SecretRotationRuleProvider>[] => [
  {
    value: SecretRotationRuleProvider.PostgresCredentials,
    label: t("settings-tabs.rules.provider-postgres"),
    icon: DatabaseIcon
  },
  {
    value: SecretRotationRuleProvider.MySqlCredentials,
    label: t("settings-tabs.rules.provider-mysql"),
    icon: DatabaseIcon
  },
  {
    value: SecretRotationRuleProvider.MsSqlCredentials,
    label: t("settings-tabs.rules.provider-mssql"),
    icon: DatabaseIcon
  },
  {
    value: SecretRotationRuleProvider.OracleDBCredentials,
    label: t("settings-tabs.rules.provider-oracle"),
    icon: DatabaseIcon
  },
  {
    value: SecretRotationRuleProvider.UnixLinuxLocalAccount,
    label: t("settings-tabs.rules.provider-unix"),
    icon: TerminalIcon
  },
  {
    value: SecretRotationRuleProvider.LdapPassword,
    label: t("settings-tabs.rules.provider-ldap"),
    icon: KeyRoundIcon
  }
];

// Reuse prevention is intentionally static-secret-only. For dynamic secrets each
// lease is independent so reuse has no meaning; for rotations we drive uniqueness
// through password generation (length/regex) rather than failing a rotation at
// issue time because the generator happened to land on a value already in use.
export const DYNAMIC_SECRET_RULE_DISALLOWED_CONSTRAINTS: ConstraintType[] = [
  ConstraintType.PreventValueReuse
];
export const SECRET_ROTATION_RULE_DISALLOWED_CONSTRAINTS: ConstraintType[] = [
  ConstraintType.PreventValueReuse
];

export const MAX_PREVENT_VALUE_REUSE_VERSIONS = MAX_PREVENT_DUPLICATE_SECRET_VALUE_VERSIONS;
export const DEFAULT_PREVENT_VALUE_REUSE_VERSIONS = 10;

export const buildConstraintSchema = (t: TTranslate) =>
  z
    .object({
      type: z.nativeEnum(ConstraintType),
      appliesTo: z.nativeEnum(ConstraintTarget),
      value: z.string(),
      // Reuse prevention holds two independently toggleable checks; every other
      // constraint is a single setting carried in `value`.
      checkPreviousVersions: z.boolean().optional(),
      checkOtherSecretsInScope: z.boolean().optional()
    })
    .refine((c) => c.type === ConstraintType.PreventValueReuse || c.value.length > 0, {
      message: t("settings-tabs.rules.value-required"),
      path: ["value"]
    })
    .superRefine((c, ctx) => {
      if (c.type === ConstraintType.PreventValueReuse) {
        if (!c.checkPreviousVersions && !c.checkOtherSecretsInScope) {
          ctx.addIssue({
            path: ["checkPreviousVersions"],
            code: z.ZodIssueCode.custom,
            message: t("settings-tabs.rules.check-required")
          });
          return;
        }

        if (!c.checkPreviousVersions) return;

        const num = Number(c.value);

        if (!c.value.length || !Number.isInteger(num)) {
          ctx.addIssue({
            path: ["value"],
            code: z.ZodIssueCode.custom,
            message: t("settings-tabs.rules.versions-required")
          });
        } else if (num < 1 || num > MAX_PREVENT_VALUE_REUSE_VERSIONS) {
          ctx.addIssue({
            path: ["value"],
            code: z.ZodIssueCode.custom,
            message: t("settings-tabs.rules.versions-range", {
              max: MAX_PREVENT_VALUE_REUSE_VERSIONS
            })
          });
        }
      } else if (c.type === ConstraintType.MinLength) {
        const num = Number(c.value);

        if (num <= 0) {
          ctx.addIssue({
            path: ["value"],
            code: z.ZodIssueCode.custom,
            message: t("settings-tabs.rules.min-length-invalid")
          });
        }
      } else if (c.type === ConstraintType.MaxLength) {
        const num = Number(c.value);

        if (num <= 0) {
          ctx.addIssue({
            path: ["value"],
            code: z.ZodIssueCode.custom,
            message: t("settings-tabs.rules.max-length-invalid")
          });
        }
      }
    });

const duplicateConstraintRefinement = (
  constraints: { type: ConstraintType; appliesTo: ConstraintTarget }[]
) => {
  const pairs = constraints.map((c) => `${c.type}:${c.appliesTo}`);
  return new Set(pairs).size === pairs.length;
};

const buildStaticSecretsInputsSchema = (t: TTranslate) =>
  z.object({
    constraints: z
      .array(buildConstraintSchema(t))
      .min(1, t("settings-tabs.rules.constraint-required"))
      .refine(duplicateConstraintRefinement, {
        message: t("settings-tabs.rules.constraint-duplicate")
      })
  });

const buildDynamicSecretsInputsSchema = (t: TTranslate) =>
  z.object({
    providers: z
      .array(z.nativeEnum(DynamicSecretRuleProvider))
      .min(1, t("settings-tabs.rules.provider-required")),
    constraints: z
      .array(buildConstraintSchema(t))
      .min(1, t("settings-tabs.rules.constraint-required"))
      .refine(duplicateConstraintRefinement, {
        message: t("settings-tabs.rules.constraint-duplicate")
      })
  });

const buildSecretRotationsInputsSchema = (t: TTranslate) =>
  z.object({
    providers: z
      .array(z.nativeEnum(SecretRotationRuleProvider))
      .min(1, t("settings-tabs.rules.provider-required")),
    constraints: z
      .array(buildConstraintSchema(t))
      .min(1, t("settings-tabs.rules.constraint-required"))
      .refine(duplicateConstraintRefinement, {
        message: t("settings-tabs.rules.constraint-duplicate")
      })
  });

export const buildRuleFormSchema = (t: TTranslate) =>
  z.object({
    name: z.string().min(1, t("settings-tabs.rules.name-required")).max(100),
    description: z.string().max(500).optional(),
    environment: z.string().nullable().default(null),
    folderPath: z.string().min(1, t("settings-tabs.rules.folder-required")).default("/**"),
    // Mirrors the API rule config shape (see backend `SecretValidationRuleSchema`).
    enforcement: z.discriminatedUnion("type", [
      z.object({
        type: z.literal(RuleType.StaticSecrets),
        ...buildStaticSecretsInputsSchema(t).shape
      }),
      z.object({
        type: z.literal(RuleType.DynamicSecrets),
        ...buildDynamicSecretsInputsSchema(t).shape
      }),
      z.object({
        type: z.literal(RuleType.SecretRotations),
        ...buildSecretRotationsInputsSchema(t).shape
      })
    ])
  });

export type TRuleForm = z.infer<ReturnType<typeof buildRuleFormSchema>>;
export type TConstraint = z.infer<ReturnType<typeof buildConstraintSchema>>;

export type TRule = TRuleForm & {
  id: string;
  isActive: boolean;
};

// Each constraint kind maps to one field on the API's constraint object. Reuse prevention spans two
// fields under a single form row, so it is handled on its own rather than by a field name.
const CONSTRAINT_FIELDS: Record<string, keyof TConstraints> = {
  [ConstraintType.MinLength]: "minLength",
  [ConstraintType.MaxLength]: "maxLength",
  [ConstraintType.RegexPattern]: "regexPattern",
  [ConstraintType.RequiredPrefix]: "requiredPrefix",
  [ConstraintType.RequiredSuffix]: "requiredSuffix"
};

const CONSTRAINT_TYPES = Object.fromEntries(
  Object.entries(CONSTRAINT_FIELDS).map(([type, field]) => [field, type as ConstraintType])
) as Record<string, ConstraintType>;

const NUMERIC_CONSTRAINTS: ConstraintType[] = [ConstraintType.MinLength, ConstraintType.MaxLength];

export const groupConstraintsByTarget = (constraints: TConstraint[]) => {
  const grouped: Partial<Record<ConstraintTarget, TValueConstraints>> = {};

  constraints.forEach(
    ({ type, appliesTo, value, checkPreviousVersions, checkOtherSecretsInScope }) => {
      const current = grouped[appliesTo] ?? {};

      if (type === ConstraintType.PreventValueReuse) {
        grouped[appliesTo] = {
          ...current,
          ...(checkPreviousVersions && { uniqueAcrossLastVersions: Number(value) }),
          ...(checkOtherSecretsInScope && { uniqueWithinScope: true })
        };
      } else {
        grouped[appliesTo] = {
          ...current,
          [CONSTRAINT_FIELDS[type]]: NUMERIC_CONSTRAINTS.includes(type) ? Number(value) : value
        };
      }
    }
  );

  return grouped;
};

export const flattenConstraints = (
  constraints: TValueConstraints | null | undefined,
  appliesTo: ConstraintTarget
): TConstraint[] => {
  const { uniqueAcrossLastVersions, uniqueWithinScope, ...fields } = constraints ?? {};

  const flattened: TConstraint[] = Object.entries(fields)
    .filter(([, value]) => value !== undefined)
    .map(([field, value]) => ({ type: CONSTRAINT_TYPES[field], appliesTo, value: String(value) }));

  // `uniqueWithinScope` is absent on rules saved before the two checks were merged.
  if (uniqueAcrossLastVersions !== undefined || uniqueWithinScope) {
    flattened.push({
      type: ConstraintType.PreventValueReuse,
      appliesTo,
      value: String(uniqueAcrossLastVersions ?? DEFAULT_PREVENT_VALUE_REUSE_VERSIONS),
      checkPreviousVersions: uniqueAcrossLastVersions !== undefined,
      checkOtherSecretsInScope: Boolean(uniqueWithinScope)
    });
  }

  return flattened;
};
