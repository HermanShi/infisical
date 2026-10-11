import { Dispatch, ReactNode, SetStateAction, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ArrowRightIcon,
  AsteriskIcon,
  CodeXmlIcon,
  InfoIcon,
  KeyIcon,
  MessageSquareIcon,
  TagsIcon,
  WrapTextIcon
} from "lucide-react";

import { createNotification } from "@app/components/notifications";
import { CsvDelimiter } from "@app/components/utilities/parseSecrets";
import {
  Badge,
  Button,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from "@app/components/v3";

import { TParsedEnv } from "./types";

type SecretMatrixMap = {
  key: number;
  value: number | null;
  comment: number | null;
  tags: number | null;
  metadata: number | null;
  skipMultilineEncoding: number | null;
};

type MapKey = keyof SecretMatrixMap;

const TRUTHY_VALUES = new Set(["true", "1", "yes", "y", "t"]);

// Prefer `,` since it's the most natural list separator;
// fall back to `;` only when `,` is itself the outer CSV delimiter.
const pickInnerSeparator = (primaryDelimiter: CsvDelimiter): "," | ";" =>
  primaryDelimiter === "," ? ";" : ",";

const HEADER_ALIASES: Record<MapKey, string[]> = {
  key: ["key", "name", "secret", "secret_key", "secretkey", "secret_name", "secretname"],
  value: ["value", "val", "secret_value", "secretvalue"],
  comment: ["comment", "comments", "description", "note", "notes"],
  tags: ["tag", "tags", "labels", "label"],
  metadata: ["metadata", "meta"],
  skipMultilineEncoding: [
    "skip_ml",
    "skipml",
    "skip_multiline",
    "skipmultiline",
    "skip_multiline_encoding",
    "skipmultilineencoding",
    "multiline",
    "multiline_encoding",
    "multilineencoding"
  ]
};

const buildInitialMatrixMap = (headers: string[]): SecretMatrixMap => {
  const normalized = headers.map((h) =>
    h
      .trim()
      .toLowerCase()
      .replace(/[\s-]+/g, "_")
  );
  const used = new Set<number>();
  const pick = (aliases: string[]): number | null => {
    const idx = normalized.findIndex((h, i) => !used.has(i) && aliases.includes(h));
    if (idx === -1) return null;
    used.add(idx);
    return idx;
  };

  let keyIdx = pick(HEADER_ALIASES.key);
  const value = pick(HEADER_ALIASES.value);
  const comment = pick(HEADER_ALIASES.comment);
  const tags = pick(HEADER_ALIASES.tags);
  const metadata = pick(HEADER_ALIASES.metadata);
  const skipMultilineEncoding = pick(HEADER_ALIASES.skipMultilineEncoding);

  if (keyIdx === null) {
    const firstFree = headers.findIndex((_, i) => !used.has(i));
    keyIdx = firstFree === -1 ? 0 : firstFree;
  }

  return { key: keyIdx, value, comment, tags, metadata, skipMultilineEncoding };
};

const parseTagCell = (cell: string, innerSeparator: string): string[] => [
  ...new Set(
    cell
      .split(innerSeparator)
      .map((s) => s.trim())
      .filter(Boolean)
  )
];

const parseMetadataCell = (
  cell: string,
  innerSeparator: string
): { pairs: { key: string; value: string }[]; malformed: boolean } => {
  if (!cell.trim()) return { pairs: [], malformed: false };
  const pairs: { key: string; value: string }[] = [];
  let malformed = false;
  cell.split(innerSeparator).forEach((chunk) => {
    const trimmed = chunk.trim();
    if (!trimmed) return;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) {
      malformed = true;
      return;
    }
    const key = trimmed.slice(0, eqIdx).trim();
    const value = trimmed.slice(eqIdx + 1).trim();
    if (!key) {
      malformed = true;
      return;
    }
    pairs.push({ key, value });
  });
  return { pairs, malformed };
};

const parseBooleanCell = (cell: string): boolean => TRUTHY_VALUES.has(cell.trim().toLowerCase());

const formatDelimiter = (d: CsvDelimiter): string => (d === "\t" ? "tab" : d);

const MatrixImportModalTableRow = ({
  importSecretMatrixMap,
  setImportSecretMatrixMap,
  headers,
  mapKey,
  label,
  icon,
  hint
}: {
  importSecretMatrixMap: SecretMatrixMap;
  setImportSecretMatrixMap: Dispatch<SetStateAction<SecretMatrixMap>>;
  headers: string[];
  mapKey: MapKey;
  label: string;
  icon: ReactNode;
  hint?: ReactNode;
}) => {
  const { t } = useTranslation();
  return (
    <tr>
      <td className="w-full py-2">
        <Select
          value={importSecretMatrixMap[mapKey]?.toString() || (null as unknown as string)}
          onValueChange={(v) =>
            setImportSecretMatrixMap((ism) => ({
              ...ism,
              [mapKey]: v ? parseInt(v, 10) : null
            }))
          }
        >
          <SelectTrigger className="w-full">
            <SelectValue placeholder={t("secret-actions.import.select-option")} />
          </SelectTrigger>
          <SelectContent position="popper" className="max-w-none">
            {mapKey !== "key" && (
              <SelectItem value={null as unknown as string}>
                {t("secret-actions.import.none")}
              </SelectItem>
            )}
            {headers.map((header, col) => (
              <SelectItem value={col.toString()} key={`${mapKey}-${header}`}>
                {header}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </td>
      <td className="pr-5 pl-5 whitespace-nowrap">
        <div className="flex items-center justify-center">
          <ArrowRightIcon className="size-5 text-accent" />
        </div>
      </td>
      <td className="whitespace-nowrap">
        <div className="flex h-full items-center justify-center gap-1.5">
          <Badge className="flex-1 justify-center" variant="neutral">
            {icon}
            {label}
          </Badge>
          {hint && (
            <Tooltip delayDuration={300}>
              <TooltipTrigger asChild>
                <span className="flex size-4 shrink-0 items-center justify-center text-muted">
                  <InfoIcon className="size-3.5" />
                </span>
              </TooltipTrigger>
              <TooltipContent className="max-w-xs">{hint}</TooltipContent>
            </Tooltip>
          )}
        </div>
      </td>
    </tr>
  );
};

type ContentProps = {
  headers: string[];
  matrix: string[][];
  delimiter: CsvDelimiter;
  onParsedSecrets: (env: TParsedEnv) => void;
  onClose: () => void;
};

export const CsvColumnMapContent = ({
  headers,
  matrix,
  delimiter,
  onParsedSecrets,
  onClose
}: ContentProps) => {
  const { t } = useTranslation();
  const [importSecretMatrixMap, setImportSecretMatrixMap] = useState<SecretMatrixMap>(() =>
    buildInitialMatrixMap(headers)
  );

  const innerSeparator = pickInnerSeparator(delimiter);

  const matrixRows: {
    mapKey: MapKey;
    label: string;
    icon: ReactNode;
    hint?: ReactNode;
  }[] = [
    { mapKey: "key", label: t("secret-actions.import.secret-key"), icon: <KeyIcon /> },
    { mapKey: "value", label: t("secret-actions.import.secret-value"), icon: <AsteriskIcon /> },
    { mapKey: "comment", label: t("secret-actions.import.comment"), icon: <MessageSquareIcon /> },
    {
      mapKey: "tags",
      label: t("secret-actions.import.tags"),
      icon: <TagsIcon />,
      hint: (
        <div className="flex flex-col gap-1.5">
          <p>{t("secret-actions.import.tags-separator")}</p>
          <p>
            {t("secret-actions.import.detected-delimiter", {
              delimiter:
                formatDelimiter(delimiter) === "tab"
                  ? t("secret-actions.import.tab")
                  : formatDelimiter(delimiter),
              separator: innerSeparator,
              example: `prod${innerSeparator}api`
            })}
          </p>
          <p>{t("secret-actions.import.tags-created")}</p>
        </div>
      )
    },
    {
      mapKey: "metadata",
      label: t("secret-actions.import.metadata"),
      icon: <CodeXmlIcon />,
      hint: (
        <div className="flex flex-col gap-1.5">
          <p>{t("secret-actions.import.metadata-pairs")}</p>
          <p>
            {t("secret-actions.import.detected-delimiter", {
              delimiter:
                formatDelimiter(delimiter) === "tab"
                  ? t("secret-actions.import.tab")
                  : formatDelimiter(delimiter),
              separator: innerSeparator,
              example: `owner=team-a${innerSeparator}tier=p0`
            })}
          </p>
        </div>
      )
    },
    {
      mapKey: "skipMultilineEncoding",
      label: t("secret-actions.import.multiline"),
      icon: <WrapTextIcon />,
      hint: <>{t("secret-actions.import.multiline-hint")}</>
    }
  ];

  const handleImport = () => {
    if (!matrix.length) {
      createNotification({
        text: t("secret-actions.import.invalid-matrix"),
        type: "error"
      });
      return;
    }

    const env: TParsedEnv = {};
    let malformedMetadataRows = 0;

    matrix.forEach((row) => {
      const key = row[importSecretMatrixMap.key];
      if (!key) return;

      const entry: TParsedEnv[string] = {
        value: importSecretMatrixMap.value !== null ? row[importSecretMatrixMap.value] || "" : "",
        comments:
          importSecretMatrixMap.comment !== null ? [row[importSecretMatrixMap.comment] || ""] : []
      };

      if (importSecretMatrixMap.tags !== null) {
        const tagSlugs = parseTagCell(row[importSecretMatrixMap.tags] || "", innerSeparator);
        if (tagSlugs.length) entry.tagSlugs = tagSlugs;
      }

      if (importSecretMatrixMap.metadata !== null) {
        const { pairs, malformed } = parseMetadataCell(
          row[importSecretMatrixMap.metadata] || "",
          innerSeparator
        );
        if (malformed) malformedMetadataRows += 1;
        if (pairs.length) entry.secretMetadata = pairs;
      }

      if (importSecretMatrixMap.skipMultilineEncoding !== null) {
        const raw = row[importSecretMatrixMap.skipMultilineEncoding];
        if (raw?.trim()) entry.skipMultilineEncoding = parseBooleanCell(raw);
      }

      env[key] = entry;
    });

    if (malformedMetadataRows > 0) {
      createNotification({
        type: "warning",
        text: t(
          malformedMetadataRows > 1
            ? "secret-actions.import.malformed-other"
            : "secret-actions.import.malformed-one",
          { count: malformedMetadataRows, separator: innerSeparator }
        )
      });
    }

    setImportSecretMatrixMap(buildInitialMatrixMap(headers));
    onClose();
    onParsedSecrets(env);
  };

  return (
    <>
      <SheetHeader>
        <SheetTitle>{t("secret-actions.import.column-mapping")}</SheetTitle>
        <SheetDescription>{t("secret-actions.import.column-mapping-description")}</SheetDescription>
      </SheetHeader>
      <div className="w-full flex-1 overflow-y-auto p-4">
        <table className="w-full table-auto">
          <thead>
            <tr className="text-left">
              <th>
                <Label>{t("secret-actions.import.import-column")}</Label>
              </th>
              <th />
              <th className="whitespace-nowrap">
                <Label>{t("secret-actions.import.resulting-import")}</Label>
              </th>
            </tr>
          </thead>
          <tbody>
            {matrixRows.map((row) => (
              <MatrixImportModalTableRow
                key={row.mapKey}
                importSecretMatrixMap={importSecretMatrixMap}
                setImportSecretMatrixMap={setImportSecretMatrixMap}
                headers={headers}
                mapKey={row.mapKey}
                label={row.label}
                icon={row.icon}
                hint={row.hint}
              />
            ))}
          </tbody>
        </table>
      </div>
      <SheetFooter className="border-t">
        <Button variant="outline" onClick={onClose}>
          {t("secret-actions.import.back")}
        </Button>
        <Button variant="project" onClick={handleImport}>
          {t("secret-actions.import.confirm-mapping")}
        </Button>
      </SheetFooter>
    </>
  );
};
