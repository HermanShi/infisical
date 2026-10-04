import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import * as CollapsiblePrimitive from "@radix-ui/react-collapsible";
import {
  ChevronRightIcon,
  FolderIcon,
  FolderOpenIcon,
  KeyRoundIcon,
  SearchIcon
} from "lucide-react";

import {
  Badge,
  Checkbox,
  Input,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from "@app/components/v3";
import { cn } from "@app/components/v3/utils";

import type { CopySecretsFolder, CopySecretsSource } from "./copySecrets.types";
import {
  filterCopyPreviewSecrets,
  getRelativeCopyPath,
  isCopySecretSelectable,
  normalizeCopyPath
} from "./copySecrets.utils";

type FolderNode = {
  name: string;
  path: string;
  secrets: CopySecretsSource[];
  folders: FolderNode[];
  previewStatus?: "new";
  hasPreviewChanges: boolean;
};

type Props = {
  secrets: CopySecretsSource[];
  sourcePath: string;
  folders: CopySecretsFolder[];
  selectedIds: string[];
  selectedFolderPaths?: string[];
  isDisabled?: boolean;
  isReadOnly?: boolean;
  showChangesFilter?: boolean;
  previewFilter?: PreviewFilter;
  onPreviewFilterChange?: (filter: PreviewFilter) => void;
  idPrefix?: string;
  onSelectionChange: (selectedIds: string[], folderPaths: string[]) => void;
};

export type PreviewFilter = "all" | "changes";

type CopyTreeTranslate = (key: string, options?: Record<string, unknown>) => string;

const getRestrictionLabel = (secret: CopySecretsSource, t: CopyTreeTranslate) => {
  if (secret.isRotated) return t("secret-actions.copy.managed-rotation");
  if (secret.isHoneyToken) return t("secret-actions.copy.honey-token");
  if (secret.isValueHidden) return t("secret-actions.copy.no-value-access");
  return undefined;
};

const getRestrictionDescription = (secret: CopySecretsSource, t: CopyTreeTranslate) => {
  if (secret.isRotated) return t("secret-actions.copy.rotated-cannot-copy");
  if (secret.isHoneyToken) return t("secret-actions.copy.honey-token-cannot-copy");
  return t("secret-actions.copy.no-value-access-description");
};

const createTree = (
  secrets: CopySecretsSource[],
  folders: CopySecretsFolder[],
  sourcePath: string
): FolderNode => {
  const root: FolderNode = {
    name: normalizeCopyPath(sourcePath),
    path: normalizeCopyPath(sourcePath),
    secrets: [],
    folders: [],
    hasPreviewChanges: false
  };

  const ensureFolder = (path: string) => {
    const relativePath = getRelativeCopyPath(path, sourcePath);
    if (relativePath === null) return null;
    let node = root;
    relativePath
      .split("/")
      .filter(Boolean)
      .forEach((segment) => {
        let child = node.folders.find(({ name }) => name === segment);
        if (!child) {
          child = {
            name: segment,
            path: `${node.path === "/" ? "" : node.path}/${segment}`,
            secrets: [],
            folders: [],
            hasPreviewChanges: false
          };
          node.folders.push(child);
        }
        node = child;
      });
    return node;
  };
  folders.forEach((folder) => {
    const node = ensureFolder(folder.path);
    if (node) node.previewStatus = folder.previewStatus;
  });
  secrets.forEach((secret) => ensureFolder(secret.path)?.secrets.push(secret));

  const setPreviewChanges = (node: FolderNode): FolderNode => {
    const childFolders = node.folders.map(setPreviewChanges);
    return {
      ...node,
      folders: childFolders,
      hasPreviewChanges:
        Boolean(node.previewStatus) ||
        node.secrets.some(({ previewStatus }) => Boolean(previewStatus)) ||
        childFolders.some(({ hasPreviewChanges }) => hasPreviewChanges)
    };
  };

  return setPreviewChanges(root);
};

const getSelectableIds = (node: FolderNode): string[] => [
  ...node.secrets.filter(isCopySecretSelectable).map(({ id }) => id),
  ...node.folders.flatMap((folder) => getSelectableIds(folder))
];

const getFolderPaths = (node: FolderNode): string[] => [
  ...(node.path === "/" ? [] : [node.path]),
  ...node.folders.flatMap(getFolderPaths)
];

const getAllIds = (node: FolderNode): string[] => [
  ...node.secrets.map(({ id }) => id),
  ...node.folders.flatMap(getAllIds)
];

const getPreviewLabel = (
  status: NonNullable<CopySecretsSource["previewStatus"]>,
  t: CopyTreeTranslate
) => {
  if (status === "new") return t("secret-actions.copy.preview-new");
  if (status === "overwrite") return t("secret-actions.copy.preview-overwrite");
  return t("secret-actions.copy.preview-conflict");
};

const Folder = ({
  node,
  selectionNode,
  selectedIds,
  selectedFolderPaths,
  isDisabled,
  isReadOnly,
  isChangePreview,
  idPrefix,
  onSelectionChange,
  t
}: {
  node: FolderNode;
  selectionNode: FolderNode;
  selectedIds: Set<string>;
  selectedFolderPaths: Set<string>;
  isDisabled: boolean;
  isReadOnly: boolean;
  isChangePreview: boolean;
  idPrefix: string;
  onSelectionChange: (ids: string[], folderPaths: string[]) => void;
  t: CopyTreeTranslate;
}) => {
  const [isOpen, setIsOpen] = useState(true);
  const selectableIds = getSelectableIds(selectionNode);
  const folderPaths = getFolderPaths(selectionNode);
  const selectedFolderCount = folderPaths.filter((path) => selectedFolderPaths.has(path)).length;
  const allSelected =
    selectableIds.every((id) => selectedIds.has(id)) &&
    folderPaths.every((path) => selectedFolderPaths.has(path)) &&
    selectableIds.length + folderPaths.length > 0;
  const selectedCount = selectableIds.filter((id) => selectedIds.has(id)).length;
  const checkboxId = `${idPrefix}-folder-${encodeURIComponent(node.path)}`;

  const toggleFolder = (isChecked: boolean) => {
    const next = new Set(selectedIds);
    selectableIds.forEach((id) => (isChecked ? next.add(id) : next.delete(id)));
    const nextFolders = new Set(selectedFolderPaths);
    folderPaths.forEach((path) => (isChecked ? nextFolders.add(path) : nextFolders.delete(path)));
    onSelectionChange([...next], [...nextFolders]);
  };

  return (
    <li>
      <CollapsiblePrimitive.Root open={isOpen} onOpenChange={setIsOpen}>
        <div
          className={cn(
            "group/folder grid min-h-9 items-center gap-2 rounded-sm px-2 hover:bg-container-hover",
            isChangePreview && !node.hasPreviewChanges && "opacity-50",
            isReadOnly
              ? "grid-cols-[1rem_minmax(0,1fr)_auto]"
              : "grid-cols-[1rem_1rem_minmax(0,1fr)_auto]"
          )}
        >
          <CollapsiblePrimitive.Trigger
            type="button"
            className="rounded-xs text-muted focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={t(isOpen ? "secret-actions.copy.collapse" : "secret-actions.copy.expand", {
              name: node.name
            })}
          >
            {isOpen ? (
              <FolderOpenIcon className="size-4 text-folder" aria-hidden />
            ) : (
              <>
                <FolderIcon
                  className="size-4 text-folder group-focus-within/folder:hidden group-hover/folder:hidden"
                  aria-hidden
                />
                <ChevronRightIcon className="hidden size-4 group-focus-within/folder:block group-hover/folder:block" />
              </>
            )}
          </CollapsiblePrimitive.Trigger>
          {!isReadOnly && (
            <Checkbox
              id={checkboxId}
              variant="project"
              isChecked={allSelected || selectedCount > 0 || selectedFolderCount > 0}
              isIndeterminate={!allSelected && (selectedCount > 0 || selectedFolderCount > 0)}
              isDisabled={isDisabled || selectableIds.length + folderPaths.length === 0}
              onCheckedChange={(checked) => toggleFolder(checked === true)}
            />
          )}
          {isReadOnly ? (
            <span className="min-w-0 flex-1 truncate font-mono text-xs text-foreground">
              {node.name}
            </span>
          ) : (
            <label
              htmlFor={checkboxId}
              className="min-w-0 flex-1 cursor-pointer truncate font-mono text-xs text-foreground"
            >
              {node.name}
            </label>
          )}
          <span className="text-xs text-muted">
            {node.previewStatus ? (
              <Badge variant="outline">{t("secret-actions.copy.new-folder")}</Badge>
            ) : (
              t("secret-actions.copy.folder-secret-count", {
                count: isReadOnly ? getAllIds(node).length : selectableIds.length
              })
            )}
          </span>
        </div>
        <CollapsiblePrimitive.Content>
          <ul className="ml-4 border-l border-border pl-2">
            {[...node.secrets]
              .sort((left, right) => left.name.localeCompare(right.name))
              .map((secret) => {
                const secretId = `${idPrefix}-secret-${secret.id}`;
                const isSelectable = isCopySecretSelectable(secret);
                const restrictionLabel = getRestrictionLabel(secret, t);
                return (
                  <li
                    key={secret.id}
                    className={cn(
                      "grid min-h-9 items-center gap-2 rounded-sm px-2 hover:bg-container-hover",
                      isChangePreview && !secret.previewStatus && "opacity-50",
                      isReadOnly
                        ? "grid-cols-[1rem_minmax(0,1fr)_auto]"
                        : "grid-cols-[1rem_1rem_minmax(0,1fr)_auto]"
                    )}
                  >
                    <KeyRoundIcon className="size-4 text-secret" aria-hidden />
                    {!isReadOnly && (
                      <Checkbox
                        id={secretId}
                        variant="project"
                        isChecked={selectedIds.has(secret.id)}
                        isDisabled={isDisabled || !isSelectable}
                        onCheckedChange={(checked) => {
                          const next = new Set(selectedIds);
                          if (checked === true) next.add(secret.id);
                          else next.delete(secret.id);
                          onSelectionChange([...next], [...selectedFolderPaths]);
                        }}
                      />
                    )}
                    {isReadOnly ? (
                      <span className="min-w-0 flex-1 truncate font-mono text-xs text-foreground">
                        {secret.name}
                      </span>
                    ) : (
                      <label
                        htmlFor={secretId}
                        className={cn(
                          "min-w-0 flex-1 truncate font-mono text-xs",
                          !isSelectable
                            ? "cursor-not-allowed text-muted"
                            : "cursor-pointer text-foreground"
                        )}
                      >
                        {secret.name}
                      </label>
                    )}
                    {restrictionLabel && !isReadOnly && (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button
                            type="button"
                            className="rounded-sm focus-visible:ring-2 focus-visible:ring-ring"
                            aria-label={t("secret-actions.copy.named-status", {
                              name: secret.name,
                              status: restrictionLabel
                            })}
                          >
                            <Badge variant="neutral">{restrictionLabel}</Badge>
                          </button>
                        </TooltipTrigger>
                        <TooltipContent className="max-w-72">
                          {getRestrictionDescription(secret, t)}
                        </TooltipContent>
                      </Tooltip>
                    )}
                    {secret.previewStatus && (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button
                            type="button"
                            className="rounded-sm focus-visible:ring-2 focus-visible:ring-ring"
                            aria-label={t("secret-actions.copy.named-status", {
                              name: secret.name,
                              status: getPreviewLabel(secret.previewStatus, t)
                            })}
                          >
                            <Badge variant={secret.previewStatus === "new" ? "outline" : "warning"}>
                              {getPreviewLabel(secret.previewStatus, t)}
                            </Badge>
                          </button>
                        </TooltipTrigger>
                        <TooltipContent className="max-w-72">
                          {secret.previewStatus === "conflict" &&
                            t("secret-actions.copy.conflict-tooltip")}
                          {secret.previewStatus === "overwrite" &&
                            t("secret-actions.copy.overwrite-tooltip")}
                          {secret.previewStatus === "new" && t("secret-actions.copy.new-tooltip")}
                          {secret.isValueHidden &&
                            ` ${t("secret-actions.copy.hidden-value-suffix")}`}
                        </TooltipContent>
                      </Tooltip>
                    )}
                  </li>
                );
              })}
            {[...node.folders]
              .sort((left, right) => left.name.localeCompare(right.name))
              .map((folder) => (
                <Folder
                  key={folder.path}
                  node={folder}
                  selectionNode={
                    selectionNode.folders.find(({ path }) => path === folder.path) ?? folder
                  }
                  selectedIds={selectedIds}
                  selectedFolderPaths={selectedFolderPaths}
                  isDisabled={isDisabled}
                  isReadOnly={isReadOnly}
                  isChangePreview={isChangePreview}
                  idPrefix={idPrefix}
                  onSelectionChange={onSelectionChange}
                  t={t}
                />
              ))}
          </ul>
        </CollapsiblePrimitive.Content>
      </CollapsiblePrimitive.Root>
    </li>
  );
};

export const CopySecretsSecretTree = ({
  secrets,
  sourcePath,
  folders,
  selectedIds,
  selectedFolderPaths = [],
  isDisabled = false,
  isReadOnly = false,
  showChangesFilter = false,
  previewFilter: controlledPreviewFilter,
  onPreviewFilterChange,
  idPrefix = "copy-secrets",
  onSelectionChange
}: Props) => {
  const { t } = useTranslation();
  const [search, setSearch] = useState("");
  const [internalPreviewFilter, setInternalPreviewFilter] = useState<PreviewFilter>("changes");
  const previewFilter = controlledPreviewFilter ?? internalPreviewFilter;
  const scopedSecrets = useMemo(
    () => filterCopyPreviewSecrets({ secrets, rootPath: sourcePath }),
    [secrets, sourcePath]
  );
  const changedSecrets = useMemo(
    () =>
      filterCopyPreviewSecrets({
        secrets: scopedSecrets,
        rootPath: sourcePath,
        changesOnly: true
      }),
    [scopedSecrets, sourcePath]
  );
  const previewSecrets = useMemo(
    () => (showChangesFilter && previewFilter === "changes" ? changedSecrets : scopedSecrets),
    [changedSecrets, previewFilter, scopedSecrets, showChangesFilter]
  );
  const filteredSecrets = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    if (!query) return previewSecrets;
    return previewSecrets.filter(
      ({ name, path }) =>
        name.toLocaleLowerCase().includes(query) || path.toLocaleLowerCase().includes(query)
    );
  }, [previewSecrets, search]);
  const scopedFolders = folders.filter(
    ({ path }) => getRelativeCopyPath(path, sourcePath) !== null
  );
  const previewFolders = scopedFolders.filter(
    (folder) => !showChangesFilter || previewFilter === "all" || folder.previewStatus
  );
  const filteredFolders = previewFolders.filter(
    ({ path }) =>
      !search.trim() || path.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())
  );
  const tree = createTree(filteredSecrets, filteredFolders, sourcePath);
  const selectionTree = createTree(scopedSecrets, scopedFolders, sourcePath);
  const selectionCountLabel = t("secret-actions.copy.selection-summary", {
    secrets: t(
      selectedIds.length === 1
        ? "secret-actions.copy.secret-one"
        : "secret-actions.copy.secret-other",
      {
        count: selectedIds.length
      }
    ),
    folders: t(
      selectedFolderPaths.length === 1
        ? "secret-actions.copy.folder-one"
        : "secret-actions.copy.folder-other",
      { count: selectedFolderPaths.length }
    )
  });
  let countLabel = selectionCountLabel;
  if (isReadOnly) {
    let countKey = "secret-actions.copy.change-count";
    if (previewFilter !== "changes") {
      countKey =
        previewSecrets.length === 1
          ? "secret-actions.copy.item-one"
          : "secret-actions.copy.item-other";
    }
    countLabel = t(countKey, { count: previewSecrets.length });
  }

  let emptyMessage =
    scopedSecrets.length || scopedFolders.length
      ? t("secret-actions.copy.no-filter-match")
      : t("secret-actions.copy.no-accessible");
  if (showChangesFilter && previewFilter === "changes" && !previewSecrets.length) {
    emptyMessage = t("secret-actions.copy.no-changes");
  }

  const searchInput = (
    <div className="relative min-w-0 flex-1">
      <SearchIcon
        className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
        aria-hidden
      />
      <Input
        aria-label={t("secret-actions.copy.filter-aria")}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.preventDefault();
        }}
        placeholder={t("secret-actions.copy.filter-placeholder")}
        className="pl-9"
      />
    </div>
  );

  const renderTree = () =>
    filteredSecrets.length || filteredFolders.length ? (
      <ul
        aria-label={t("secret-actions.copy.secrets-under", { path: normalizeCopyPath(sourcePath) })}
      >
        <Folder
          node={tree}
          selectionNode={selectionTree}
          selectedIds={new Set(selectedIds)}
          selectedFolderPaths={new Set(selectedFolderPaths)}
          isDisabled={isDisabled}
          isReadOnly={isReadOnly}
          isChangePreview={showChangesFilter}
          idPrefix={idPrefix}
          onSelectionChange={onSelectionChange}
          t={t}
        />
      </ul>
    ) : (
      <div className="flex min-h-48 items-center justify-center px-4 text-sm text-muted">
        {emptyMessage}
      </div>
    );

  const rootClassName =
    "h-full min-h-0 overflow-hidden rounded-md border border-border bg-container p-2";

  if (showChangesFilter) {
    return (
      <Tabs
        id={`${idPrefix}-selection`}
        value={previewFilter}
        onValueChange={(value) => {
          const nextFilter = value as PreviewFilter;
          setInternalPreviewFilter(nextFilter);
          onPreviewFilterChange?.(nextFilter);
        }}
        className={rootClassName}
      >
        <div className="flex items-center gap-2">
          {searchInput}
          <TabsList aria-label={t("secret-actions.copy.destination-preview")}>
            <TabsTrigger value="all">
              {t("secret-actions.copy.all")}{" "}
              <span className="text-xs text-muted">
                {scopedSecrets.length + scopedFolders.length}
              </span>
            </TabsTrigger>
            <TabsTrigger value="changes">
              {t("secret-actions.copy.changes")}{" "}
              <span className="text-xs text-muted">
                {changedSecrets.length +
                  scopedFolders.filter((folder) => folder.previewStatus).length}
              </span>
            </TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="all" className="min-h-0 overflow-y-auto">
          {renderTree()}
        </TabsContent>
        <TabsContent value="changes" className="min-h-0 overflow-y-auto">
          {renderTree()}
        </TabsContent>
      </Tabs>
    );
  }

  return (
    <div id={`${idPrefix}-selection`} className={`flex flex-col gap-2 ${rootClassName}`}>
      <div className="flex items-center gap-2">
        {searchInput}
        {isReadOnly ? (
          <span className="mr-3 shrink-0 text-xs text-muted" aria-live="polite">
            {countLabel}
          </span>
        ) : (
          <span
            className="mr-3 flex shrink-0 items-center gap-2 text-xs text-muted"
            aria-live="polite"
          >
            <span className="sr-only">{selectionCountLabel}</span>
            <span className="flex items-center gap-1" aria-hidden>
              <KeyRoundIcon className="size-3.5 text-secret" />
              {selectedIds.length}
            </span>
            <span className="flex items-center gap-1" aria-hidden>
              <FolderIcon className="size-3.5 text-folder" />
              {selectedFolderPaths.length}
            </span>
          </span>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">{renderTree()}</div>
    </div>
  );
};
