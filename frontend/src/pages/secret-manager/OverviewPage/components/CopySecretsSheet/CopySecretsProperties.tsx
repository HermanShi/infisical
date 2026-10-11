import { useTranslation } from "react-i18next";
import { SlidersHorizontalIcon } from "lucide-react";

import {
  Button,
  Checkbox,
  Field,
  FieldContent,
  FieldDescription,
  Label,
  Popover,
  PopoverContent,
  PopoverTrigger
} from "@app/components/v3";

import type { CopySecretsAttributes } from "./copySecrets.types";

const PROPERTY_KEYS = ["value", "comment", "tags", "metadata", "skipMultilineEncoding"] as const;

export const CopySecretsProperties = ({
  attributes,
  onChange,
  isDisabled
}: {
  attributes: CopySecretsAttributes;
  onChange: (attributes: CopySecretsAttributes) => void;
  isDisabled: boolean;
}) => {
  const { t } = useTranslation();
  const includedPropertyCount = Object.values(attributes).filter(Boolean).length;
  const properties = [
    {
      key: "value" as const,
      label: t("secret-actions.copy.secret-value"),
      description: t("secret-actions.copy.secret-value-description")
    },
    {
      key: "comment" as const,
      label: t("secret-actions.copy.comment"),
      description: t("secret-actions.copy.comment-description")
    },
    {
      key: "tags" as const,
      label: t("secret-actions.copy.tags"),
      description: t("secret-actions.copy.tags-description")
    },
    {
      key: "metadata" as const,
      label: t("secret-actions.copy.metadata"),
      description: t("secret-actions.copy.metadata-description")
    },
    {
      key: "skipMultilineEncoding" as const,
      label: t("secret-actions.copy.multiline-encoding"),
      description: t("secret-actions.copy.multiline-encoding-description")
    }
  ];

  return (
    <Popover modal>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" size="sm" isDisabled={isDisabled}>
          <SlidersHorizontalIcon />{" "}
          {t("secret-actions.copy.properties", {
            included: includedPropertyCount,
            total: PROPERTY_KEYS.length
          })}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="start"
        className="flex max-w-[calc(100vw-2rem)] flex-col gap-4"
        aria-labelledby="copy-properties-heading"
      >
        <div className="flex flex-col gap-1">
          <h3 id="copy-properties-heading" className="text-sm font-medium">
            Include Properties
          </h3>
          <p className="text-xs text-muted">
            {t("secret-actions.copy.include-properties-description")}
          </p>
        </div>
        {properties.map(({ key, label, description }) => (
          <Field key={key} orientation="horizontal">
            <Checkbox
              id={`copy-property-${key}`}
              variant="project"
              isChecked={attributes[key]}
              isDisabled={isDisabled}
              aria-describedby={`copy-property-${key}-description`}
              onCheckedChange={(checked) => onChange({ ...attributes, [key]: checked === true })}
            />
            <FieldContent>
              <Label htmlFor={`copy-property-${key}`}>{label}</Label>
              <FieldDescription id={`copy-property-${key}-description`}>
                {description}
              </FieldDescription>
            </FieldContent>
          </Field>
        ))}
      </PopoverContent>
    </Popover>
  );
};
