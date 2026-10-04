import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ArrowDownIcon,
  ArrowRightIcon,
  CheckIcon,
  ClipboardCopyIcon,
  InfoIcon
} from "lucide-react";

import { createNotification } from "@app/components/notifications";
import {
  Alert,
  AlertDescription,
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertTitle,
  Button,
  Combobox,
  DocumentationLinkBadge,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  Field,
  FieldDescription,
  FieldLabel,
  Label,
  SecretPathInput,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  Skeleton,
  Toggle,
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from "@app/components/v3";
import { useDebounce } from "@app/hooks";
import {
  useGetOrCreateFolder,
  useListProjectEnvironmentsFolders
} from "@app/hooks/api/secretFolders/queries";
import { useDuplicateSecret } from "@app/hooks/api/secrets";

import { type CopySecretsErrorKind, getCopySecretsErrorKind } from "./copySecrets.data";
import type {
  CopySecretsAttributes,
  CopySecretsEnvironment,
  CopySecretsFolder,
  CopySecretsInvocation,
  CopySecretsSource
} from "./copySecrets.types";
import {
  chunkCopySecretIds,
  getCopyDestinationFolderPaths,
  getCopySecretConflicts,
  getInitialCopyState,
  getInvocationCopySelection,
  getMissingCopyFolderCreationSteps,
  getRelativeCopyPath,
  groupCopySecretsRequests,
  isCopyingToSameLocation,
  isCopySecretSelectable,
  joinCopyPath,
  normalizeCopyPath
} from "./copySecrets.utils";
import { CopySecretsProperties } from "./CopySecretsProperties";
import { CopySecretsSecretTree, type PreviewFilter } from "./CopySecretsSecretTree";
import { useCopySecretsQuery } from "./useCopySecretsQuery";

type Props = {
  projectId: string;
  isOpen: boolean;
  invocation: CopySecretsInvocation | null;
  environments: CopySecretsEnvironment[];
  canCreateFoldersAt: (environment: string, secretPath: string) => boolean;
  onOpenChange: (isOpen: boolean) => void;
  onCompleted?: (copiedSecretIds: string[]) => void;
};

const DOCUMENTATION_URL =
  "https://infisical.com/docs/documentation/platform/folder#replicating-folder-contents";

const CopySecretsAccessError = ({ kind }: { kind: Exclude<CopySecretsErrorKind, "unknown"> }) => {
  const { t } = useTranslation();
  return (
    <div className="flex h-full items-center">
      <Alert variant="danger">
        <AlertTitle>
          {kind === "unauthorized"
            ? t("secret-actions.copy.org-access-required")
            : t("secret-actions.copy.access-denied")}
        </AlertTitle>
        <AlertDescription>
          {kind === "unauthorized"
            ? t("secret-actions.copy.org-access-description")
            : t("secret-actions.copy.access-denied-description")}
        </AlertDescription>
      </Alert>
    </div>
  );
};

const CopySecretsSession = ({
  projectId,
  isOpen,
  invocation,
  environments,
  canCreateFoldersAt,
  onOpenChange,
  onCompleted
}: Props & { invocation: CopySecretsInvocation }) => {
  const { t } = useTranslation();
  const initialState = getInitialCopyState(invocation, environments);
  const [sourceEnvironmentSlug, setSourceEnvironmentSlug] = useState(
    initialState.sourceEnvironmentSlug
  );
  const [sourcePath, setSourcePath] = useState(initialState.sourcePath);
  const [destinationEnvironmentSlug, setDestinationEnvironmentSlug] = useState(
    initialState.destinationEnvironmentSlug
  );
  const [destinationPath, setDestinationPath] = useState(initialState.destinationPath);
  const [destinationPreviewFilter, setDestinationPreviewFilter] =
    useState<PreviewFilter>("changes");
  // Null keeps invocation selection pending until the current source has loaded.
  const [selection, setSelection] = useState<{ secretIds: string[]; folderPaths: string[] } | null>(
    null
  );
  const [attributes, setAttributes] = useState<CopySecretsAttributes>({
    value: true,
    comment: true,
    tags: true,
    metadata: true,
    skipMultilineEncoding: true
  });
  const includeValues = attributes.value;
  const [shouldOverwrite, setShouldOverwrite] = useState(false);
  const [isConflictDialogOpen, setIsConflictDialogOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [debouncedSourcePath] = useDebounce(sourcePath, 250);
  const [debouncedDestinationPath] = useDebounce(destinationPath, 250);
  const normalizedSourcePath = normalizeCopyPath(sourcePath);
  const normalizedDestinationPath = normalizeCopyPath(destinationPath);
  const foldersQuery = useListProjectEnvironmentsFolders(projectId, {
    enabled: isOpen,
    staleTime: 0
  });
  const sourceFolders = (foldersQuery.data?.[sourceEnvironmentSlug]?.folders ?? [])
    .filter(({ path }) => getRelativeCopyPath(path, normalizedSourcePath) !== null)
    .map(({ path }) => ({ path: normalizeCopyPath(path) }));
  const destinationFolders = (foldersQuery.data?.[destinationEnvironmentSlug]?.folders ?? [])
    .filter(({ path }) => getRelativeCopyPath(path, normalizedDestinationPath) !== null)
    .map(({ path }) => ({ path: normalizeCopyPath(path) }));
  const isSourcePathSettled = normalizedSourcePath === normalizeCopyPath(debouncedSourcePath);
  const isDestinationPathSettled =
    normalizedDestinationPath === normalizeCopyPath(debouncedDestinationPath);
  const sourceQuery = useCopySecretsQuery({
    projectId,
    environment: sourceEnvironmentSlug,
    secretPath: normalizedSourcePath,
    enabled: isOpen && !isSubmitting && foldersQuery.isSuccess && isSourcePathSettled
  });
  const destinationQuery = useCopySecretsQuery({
    projectId,
    environment: destinationEnvironmentSlug,
    secretPath: normalizedDestinationPath,
    enabled: isOpen && !isSubmitting && foldersQuery.isSuccess && isDestinationPathSettled
  });
  const sourceSecrets = sourceQuery.data ?? [];
  const invocationSelection = getInvocationCopySelection({
    invocation,
    sourcePath: normalizedSourcePath,
    secrets: sourceSecrets,
    folders: sourceFolders
  });
  const currentSelection = selection ?? invocationSelection;
  const selectedSecrets = sourceSecrets.filter(
    (secret) => isCopySecretSelectable(secret) && currentSelection.secretIds.includes(secret.id)
  );
  const selectedIds = selectedSecrets.map(({ id }) => id);
  const selectedFolderPaths = sourceFolders
    .filter(({ path }) => path !== "/" && currentSelection.folderPaths.includes(path))
    .map(({ path }) => path);
  const sourceEnvironment = environments.find(({ slug }) => slug === sourceEnvironmentSlug) ?? null;
  const destinationEnvironment =
    environments.find(({ slug }) => slug === destinationEnvironmentSlug) ?? null;
  const requestGroups = groupCopySecretsRequests({
    secrets: selectedSecrets,
    sourceRootPath: normalizedSourcePath,
    destinationRootPath: normalizedDestinationPath,
    includeValues
  });
  const destinationFolderPaths = getCopyDestinationFolderPaths({
    folderPaths: selectedFolderPaths,
    sourceRootPath: normalizedSourcePath,
    destinationRootPath: normalizedDestinationPath
  });
  const destinationPaths = [
    ...new Set([
      ...destinationFolderPaths,
      ...requestGroups.map(({ destinationPath: path }) => path)
    ])
  ];
  const destinationFolderSteps = getMissingCopyFolderCreationSteps({
    paths: destinationPaths,
    existingFolderPaths: (foldersQuery.data?.[destinationEnvironmentSlug]?.folders ?? []).map(
      ({ path }) => path
    )
  });
  const previewFolders: CopySecretsFolder[] = [...destinationFolders];
  const existingFolderPaths = new Set(destinationFolders.map(({ path }) => path));
  destinationFolderSteps.forEach(({ parentPath, name }) => {
    const path = joinCopyPath(parentPath, name);
    if (!existingFolderPaths.has(path)) {
      previewFolders.push({ path, previewStatus: "new" });
      existingFolderPaths.add(path);
    }
  });
  const sourceErrorKind = getCopySecretsErrorKind(foldersQuery.error, sourceQuery.error);
  const destinationErrorKind = getCopySecretsErrorKind(foldersQuery.error, destinationQuery.error);
  const isSourceLoading =
    !sourceErrorKind &&
    (!isSourcePathSettled ||
      foldersQuery.isPending ||
      foldersQuery.isFetching ||
      sourceQuery.isPending ||
      sourceQuery.isFetching);
  const isDestinationLoading =
    !destinationErrorKind &&
    (!isDestinationPathSettled ||
      foldersQuery.isPending ||
      foldersQuery.isFetching ||
      destinationQuery.isPending ||
      destinationQuery.isFetching);
  const unavailableValueCount = includeValues
    ? selectedSecrets.filter(({ isValueHidden }) => isValueHidden).length
    : 0;
  const selectedItemCount = selectedIds.length + selectedFolderPaths.length;
  const selectionLabel = selectedFolderPaths.length
    ? t("secret-actions.copy.secrets-and-folders", {
        secrets: selectedIds.length,
        folders: selectedFolderPaths.length
      })
    : t(
        selectedIds.length === 1
          ? "secret-actions.copy.secret-one"
          : "secret-actions.copy.secret-other",
        { count: selectedIds.length }
      );
  let bulkSelectionSummary: string | undefined;
  if (invocation.origin === "bulk") {
    const count = invocation.selectedSecretCount + invocation.folderNames.length;
    const availableSecretCount = sourceSecrets.filter(
      (secret) =>
        isCopySecretSelectable(secret) &&
        normalizeCopyPath(secret.path) === normalizedSourcePath &&
        Object.values(invocation.secretsByEnvironment)
          .flat()
          .some(({ name }) => name === secret.name)
    ).length;
    const availableFolderCount = invocation.folderNames.filter((name) =>
      sourceFolders.some(({ path }) => path === joinCopyPath(normalizedSourcePath, name))
    ).length;
    if (!sourceEnvironment) {
      bulkSelectionSummary = t("secret-actions.copy.bulk-choose-source", { count });
    } else if (isSourceLoading) {
      bulkSelectionSummary = t("secret-actions.copy.bulk-checking");
    } else if (availableSecretCount + availableFolderCount < count) {
      bulkSelectionSummary = t("secret-actions.copy.bulk-available", {
        available: availableSecretCount + availableFolderCount,
        count,
        environment: sourceEnvironment.name,
        path: normalizedSourcePath
      });
    }
  }
  const destinationContents: CopySecretsSource[] = (() => {
    const contents: CopySecretsSource[] = (destinationQuery.data ?? []).map((secret) => ({
      ...secret
    }));
    const byLocation = new Map(
      contents.map((secret) => [`${normalizeCopyPath(secret.path)}\u0000${secret.name}`, secret])
    );
    const destinationPathBySourcePath = new Map(
      requestGroups.map((group) => [group.sourcePath, group.destinationPath])
    );

    selectedSecrets.forEach((secret) => {
      const path = destinationPathBySourcePath.get(normalizeCopyPath(secret.path));
      if (!path) return;
      const key = `${path}\u0000${secret.name}`;
      const existing = byLocation.get(key);
      if (existing) {
        existing.previewStatus = shouldOverwrite ? "overwrite" : "conflict";
        existing.isValueHidden = secret.isValueHidden;
        return;
      }
      const incoming = {
        id: `incoming-${secret.id}`,
        name: secret.name,
        isValueHidden: secret.isValueHidden,
        path,
        previewStatus: "new" as const
      };
      contents.push(incoming);
      byLocation.set(key, incoming);
    });

    return contents;
  })();
  const conflictingSecrets = getCopySecretConflicts({
    secrets: selectedSecrets,
    destinationSecrets: destinationQuery.data ?? [],
    requestGroups
  });
  const hasDestinationConflicts = !isDestinationLoading && conflictingSecrets.length > 0;
  const disabledReason = (() => {
    if (!sourceEnvironmentSlug || !destinationEnvironmentSlug)
      return t("secret-actions.copy.choose-environments");
    if (!normalizedSourcePath || !normalizedDestinationPath)
      return t("secret-actions.copy.choose-paths");
    if (
      isCopyingToSameLocation({
        sourceEnvironment: sourceEnvironmentSlug,
        destinationEnvironment: destinationEnvironmentSlug,
        sourcePath: normalizedSourcePath,
        destinationPath: normalizedDestinationPath
      })
    )
      return t("secret-actions.copy.choose-different-path");
    if (sourceErrorKind === "unauthorized") return t("secret-actions.copy.org-access-needed");
    if (sourceErrorKind === "forbidden") return t("secret-actions.copy.source-access-needed");
    if (sourceErrorKind) return t("secret-actions.copy.source-load-failed");
    if (isSourceLoading) return t("secret-actions.copy.loading-source");
    if (destinationErrorKind === "unauthorized") return t("secret-actions.copy.org-access-needed");
    if (destinationErrorKind === "forbidden")
      return t("secret-actions.copy.destination-access-needed");
    if (isDestinationLoading) return t("secret-actions.copy.loading-destination");
    if (!selectedItemCount) return t("secret-actions.copy.select-one");
    if (
      destinationFolderSteps.some(
        ({ parentPath }) => !canCreateFoldersAt(destinationEnvironmentSlug, parentPath)
      )
    )
      return t("secret-actions.copy.folder-permission-needed");
    return undefined;
  })();

  const duplicateSecret = useDuplicateSecret();
  const getOrCreateFolder = useGetOrCreateFolder();

  const copySecrets = async ({
    shouldOverwrite: overwriteExisting,
    skippedSecretIds = []
  }: {
    shouldOverwrite: boolean;
    skippedSecretIds?: string[];
  }) => {
    setIsSubmitting(true);
    try {
      const skippedIds = new Set(skippedSecretIds);
      const copiedSecretIds = selectedIds.filter((id) => !skippedIds.has(id));
      const copyRequestGroups = requestGroups
        .map((group) => ({
          ...group,
          secretIds: group.secretIds.filter((id) => !skippedIds.has(id))
        }))
        .filter(({ secretIds }) => secretIds.length > 0);
      await destinationFolderSteps.reduce(async (previous, { parentPath, name }) => {
        await previous;
        await getOrCreateFolder.mutateAsync({
          projectId,
          environment: destinationEnvironmentSlug,
          path: parentPath,
          name
        });
      }, Promise.resolve());

      const results = await copyRequestGroups.reduce<Promise<Array<{ approvalCount: number }>>>(
        async (previousResults, group) => {
          const accumulated = await previousResults;
          const groupResults = await chunkCopySecretIds(group.secretIds).reduce<
            Promise<Array<{ approvalCount: number }>>
          >(async (previousChunks, secretIds) => {
            const chunks = await previousChunks;
            const response = await duplicateSecret.mutateAsync({
              projectId,
              sourceEnvironment: sourceEnvironmentSlug,
              sourceSecretPath: group.sourcePath,
              destinationEnvironment: destinationEnvironmentSlug,
              destinationSecretPath: group.destinationPath,
              secretIds,
              shouldOverwrite: overwriteExisting,
              attributesToCopy: {
                ...attributes,
                value: group.includeValues
              }
            });
            return [
              ...chunks,
              { approvalCount: response.results.filter((result) => "approval" in result).length }
            ];
          }, Promise.resolve([]));
          return [...accumulated, ...groupResults];
        },
        Promise.resolve([])
      );

      const approvalCount = results.reduce((count, result) => count + result.approvalCount, 0);
      const skippedCount = skippedSecretIds.length;
      let notificationText = t(
        copiedSecretIds.length === 1
          ? "secret-actions.copy.copied-one"
          : "secret-actions.copy.copied-other",
        { count: copiedSecretIds.length }
      );
      if (selectedFolderPaths.length > 0) {
        notificationText += t(
          selectedFolderPaths.length === 1
            ? "secret-actions.copy.folders-copied-one"
            : "secret-actions.copy.folders-copied-other",
          { count: selectedFolderPaths.length }
        );
      }
      if (approvalCount > 0) {
        notificationText = t(
          approvalCount === 1
            ? "secret-actions.copy.approval-one"
            : "secret-actions.copy.approval-other",
          { count: approvalCount }
        );
      } else if (copiedSecretIds.length === 0 && skippedCount > 0) {
        notificationText = t(
          skippedCount === 1
            ? "secret-actions.copy.skipped-one"
            : "secret-actions.copy.skipped-other",
          { count: skippedCount }
        );
      }
      if (skippedCount > 0 && copiedSecretIds.length > 0) {
        notificationText += t(
          skippedCount === 1
            ? "secret-actions.copy.conflicts-skipped-one"
            : "secret-actions.copy.conflicts-skipped-other",
          { count: skippedCount }
        );
      }
      createNotification({
        type:
          approvalCount > 0 || (!copiedSecretIds.length && !selectedFolderPaths.length)
            ? "info"
            : "success",
        text: notificationText
      });
      onCompleted?.(copiedSecretIds);
      onOpenChange(false);
    } catch {
      // Mutation failures are surfaced by the global React Query error handler.
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async () => {
    if (disabledReason || isSubmitting) return;

    if (conflictingSecrets.length > 0 && !shouldOverwrite) {
      setIsConflictDialogOpen(true);
      return;
    }

    await copySecrets({ shouldOverwrite });
  };

  const handleConflictResolution = async (resolution: "overwrite" | "skip") => {
    if (disabledReason || isSubmitting) return;
    setIsConflictDialogOpen(false);
    await copySecrets({
      shouldOverwrite: resolution === "overwrite",
      skippedSecretIds:
        resolution === "skip" ? conflictingSecrets.map(({ sourceSecretId }) => sourceSecretId) : []
    });
  };

  let sourceContent = (
    <CopySecretsSecretTree
      secrets={sourceSecrets}
      folders={sourceFolders}
      selectedFolderPaths={selectedFolderPaths}
      sourcePath={normalizedSourcePath}
      selectedIds={selectedIds}
      isDisabled={isSubmitting}
      onSelectionChange={(secretIds, folderPaths) => setSelection({ secretIds, folderPaths })}
    />
  );
  if (!sourceEnvironmentSlug) {
    sourceContent = (
      <Empty className="h-full border">
        <EmptyHeader>
          <EmptyTitle>{t("secret-actions.copy.choose-source-title")}</EmptyTitle>
          <EmptyDescription>{t("secret-actions.copy.choose-source-description")}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  } else if (isSourceLoading) {
    sourceContent = (
      <div
        className="flex h-full flex-col gap-3 rounded-md border border-border bg-container p-4"
        aria-label={t("secret-actions.copy.loading-source")}
      >
        {Array.from({ length: 5 }, (_, index) => (
          <Skeleton key={`copy-secrets-skeleton-${index + 1}`} className="h-9 w-full" />
        ))}
      </div>
    );
  } else if (sourceErrorKind === "unauthorized" || sourceErrorKind === "forbidden") {
    sourceContent = <CopySecretsAccessError kind={sourceErrorKind} />;
  } else if (sourceErrorKind) {
    sourceContent = (
      <div className="flex h-full items-center">
        <Alert variant="danger">
          <AlertTitle>{t("secret-actions.copy.could-not-load")}</AlertTitle>
          <AlertDescription>
            {t("secret-actions.copy.could-not-load-description")}
            <Button
              type="button"
              size="xs"
              variant="outline"
              onClick={() => {
                foldersQuery.refetch();
                sourceQuery.refetch();
              }}
            >
              {t("secret-actions.copy.retry")}
            </Button>
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  let destinationContent = (
    <CopySecretsSecretTree
      secrets={destinationContents}
      folders={previewFolders}
      sourcePath={normalizedDestinationPath}
      selectedIds={[]}
      isReadOnly
      showChangesFilter
      previewFilter={destinationPreviewFilter}
      onPreviewFilterChange={setDestinationPreviewFilter}
      idPrefix="copy-secrets-destination"
      onSelectionChange={() => undefined}
    />
  );
  if (!destinationEnvironmentSlug) {
    destinationContent = (
      <Empty className="h-full border">
        <EmptyHeader>
          <EmptyTitle>{t("secret-actions.copy.choose-destination-title")}</EmptyTitle>
          <EmptyDescription>
            {t("secret-actions.copy.choose-destination-description")}
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  } else if (isDestinationLoading) {
    destinationContent = (
      <div
        className="flex h-full flex-col gap-3 rounded-md border border-border bg-container p-4"
        aria-label={t("secret-actions.copy.loading-destination")}
      >
        {Array.from({ length: 5 }, (_, index) => (
          <Skeleton key={`copy-destination-skeleton-${index + 1}`} className="h-9 w-full" />
        ))}
      </div>
    );
  } else if (destinationErrorKind === "unauthorized" || destinationErrorKind === "forbidden") {
    destinationContent = <CopySecretsAccessError kind={destinationErrorKind} />;
  } else if (destinationErrorKind) {
    destinationContent = (
      <div className="flex h-full items-center">
        <Alert variant="warning">
          <AlertTitle>{t("secret-actions.copy.could-not-preview")}</AlertTitle>
          <AlertDescription>
            {t("secret-actions.copy.could-not-preview-description")}
            <Button
              type="button"
              size="xs"
              variant="outline"
              onClick={() => {
                foldersQuery.refetch();
                destinationQuery.refetch();
              }}
            >
              {t("secret-actions.copy.retry")}
            </Button>
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  return (
    <>
      <Sheet open={isOpen} onOpenChange={(open) => !isSubmitting && onOpenChange(open)}>
        <SheetContent size="workspace" className="w-full sm:w-3/4">
          <form
            className="flex min-h-0 flex-1 flex-col"
            onSubmit={(event) => event.preventDefault()}
          >
            <SheetHeader>
              <SheetTitle className="flex items-center gap-2">
                {t("secret-actions.copy.title")}
                <DocumentationLinkBadge href={DOCUMENTATION_URL} />
              </SheetTitle>
              <SheetDescription>{t("secret-actions.copy.description")}</SheetDescription>
            </SheetHeader>

            <div className="@container/copy-sheet flex min-h-0 flex-1 flex-col gap-4 overflow-hidden p-4">
              <div className="grid min-h-0 flex-1 gap-4 @xl/copy-sheet:grid-cols-[minmax(0,1fr)_1rem_minmax(0,1fr)] @xl/copy-sheet:grid-rows-[auto_minmax(0,1fr)] @xl/copy-sheet:gap-x-2 @xl/copy-sheet:gap-y-3">
                <section
                  className="flex min-h-0 min-w-0 flex-col gap-3 @xl/copy-sheet:col-start-1 @xl/copy-sheet:row-span-2 @xl/copy-sheet:row-start-1 @xl/copy-sheet:grid @xl/copy-sheet:grid-rows-subgrid"
                  aria-labelledby="copy-source-contents-heading"
                >
                  <div className="flex flex-col gap-2">
                    <h3
                      id="copy-source-contents-heading"
                      className="text-sm font-medium text-foreground"
                    >
                      {t("secret-actions.copy.source")}
                    </h3>
                    <div className="grid grid-cols-[minmax(8rem,0.8fr)_minmax(0,1.2fr)] gap-2">
                      <Field>
                        <FieldLabel htmlFor="copy-secrets-source-environment" className="sr-only">
                          {t("secret-actions.copy.source-environment")}
                        </FieldLabel>
                        <Combobox
                          id="copy-secrets-source-environment"
                          modal
                          value={sourceEnvironment}
                          options={environments}
                          isDisabled={isSubmitting}
                          placeholder={t("secret-actions.copy.environment-placeholder")}
                          searchPlaceholder={t(
                            "secret-actions.copy.search-environments-placeholder"
                          )}
                          searchAriaLabel={t("secret-actions.copy.search-source-environments")}
                          getOptionLabel={({ name }) => name}
                          getOptionValue={({ slug }) => slug}
                          renderOptionIndicator={
                            invocation.origin === "bulk" &&
                            normalizedSourcePath === normalizeCopyPath(invocation.sourcePath)
                              ? ({ slug }, { isSelected }) => (
                                  <span className="flex items-center gap-2">
                                    <span className="flex size-4 items-center justify-center">
                                      {isSelected && <CheckIcon className="size-4" />}
                                    </span>
                                    <span className="text-xs text-muted">
                                      {`${(invocation.secretsByEnvironment[slug]?.length ?? 0) + (invocation.foldersByEnvironment[slug]?.length ?? 0)}/${invocation.selectedSecretCount + invocation.folderNames.length}`}
                                    </span>
                                  </span>
                                )
                              : undefined
                          }
                          onValueChange={(environment) => {
                            setSourceEnvironmentSlug(environment?.slug ?? "");
                            setSelection(null);
                          }}
                        />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="copy-secrets-source-path" className="sr-only">
                          {t("secret-actions.copy.source-path")}
                        </FieldLabel>
                        <SecretPathInput
                          id="copy-secrets-source-path"
                          projectId={projectId}
                          environment={sourceEnvironmentSlug}
                          value={sourcePath}
                          disabled={isSubmitting}
                          onChange={(path) => {
                            setSourcePath(path);
                            setSelection(null);
                          }}
                        />
                      </Field>
                    </div>
                    {bulkSelectionSummary && (
                      <FieldDescription isOpen aria-live="polite">
                        {bulkSelectionSummary}
                      </FieldDescription>
                    )}
                    {unavailableValueCount > 0 && (
                      <p className="text-xs text-muted" aria-live="polite">
                        {t(
                          unavailableValueCount === 1
                            ? "secret-actions.copy.hidden-keys-one"
                            : "secret-actions.copy.hidden-keys-other",
                          { count: unavailableValueCount }
                        )}
                      </p>
                    )}
                  </div>
                  <div className="min-h-0 flex-1">{sourceContent}</div>
                </section>
                <div
                  className="flex items-center justify-center text-muted @xl/copy-sheet:col-start-2 @xl/copy-sheet:row-start-2"
                  aria-hidden
                >
                  <ArrowDownIcon className="size-4 @xl/copy-sheet:hidden" />
                  <ArrowRightIcon className="hidden size-4 @xl/copy-sheet:block" />
                </div>
                <section
                  className="flex min-h-0 min-w-0 flex-col gap-3 @xl/copy-sheet:col-start-3 @xl/copy-sheet:row-span-2 @xl/copy-sheet:row-start-1 @xl/copy-sheet:grid @xl/copy-sheet:grid-rows-subgrid"
                  aria-labelledby="copy-destination-contents-heading"
                >
                  <div className="flex flex-col gap-2">
                    <h3
                      id="copy-destination-contents-heading"
                      className="text-sm font-medium text-foreground"
                    >
                      {t("secret-actions.copy.destination")}
                    </h3>
                    <div className="grid grid-cols-[minmax(8rem,0.8fr)_minmax(0,1.2fr)] gap-2">
                      <Field>
                        <FieldLabel
                          htmlFor="copy-secrets-destination-environment"
                          className="sr-only"
                        >
                          {t("secret-actions.copy.destination-environment")}
                        </FieldLabel>
                        <Combobox
                          id="copy-secrets-destination-environment"
                          modal
                          value={destinationEnvironment}
                          options={environments}
                          isDisabled={isSubmitting}
                          placeholder={t("secret-actions.copy.environment-placeholder")}
                          searchPlaceholder={t(
                            "secret-actions.copy.search-environments-placeholder"
                          )}
                          searchAriaLabel={t("secret-actions.copy.search-destination-environments")}
                          getOptionLabel={({ name }) => name}
                          getOptionValue={({ slug }) => slug}
                          onValueChange={(environment) =>
                            setDestinationEnvironmentSlug(environment?.slug ?? "")
                          }
                        />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="copy-secrets-destination-path" className="sr-only">
                          {t("secret-actions.copy.destination-path")}
                        </FieldLabel>
                        <SecretPathInput
                          id="copy-secrets-destination-path"
                          projectId={projectId}
                          environment={destinationEnvironmentSlug}
                          value={destinationPath}
                          disabled={isSubmitting}
                          onChange={setDestinationPath}
                        />
                      </Field>
                    </div>
                    {hasDestinationConflicts && (
                      <p className="text-xs text-muted" aria-live="polite">
                        {shouldOverwrite
                          ? t("secret-actions.copy.will-overwrite")
                          : t("secret-actions.copy.choose-conflict-action")}
                      </p>
                    )}
                  </div>
                  <div className="min-h-0 flex-1">{destinationContent}</div>
                </section>
              </div>

              <p className="text-xs text-muted">
                {t("secret-actions.copy.scope-note", { path: normalizedDestinationPath })}
              </p>
            </div>

            <SheetFooter className="flex-wrap items-center border-t">
              <div className="mr-auto flex min-w-0 flex-wrap items-center gap-3">
                <CopySecretsProperties
                  attributes={attributes}
                  onChange={setAttributes}
                  isDisabled={isSubmitting}
                />
                <div className="flex items-center gap-2">
                  <Toggle
                    id="copy-secrets-overwrite"
                    variant="danger"
                    checked={shouldOverwrite}
                    disabled={isSubmitting}
                    onCheckedChange={setShouldOverwrite}
                  />
                  <Label htmlFor="copy-secrets-overwrite">
                    {t("secret-actions.copy.overwrite-existing")}
                  </Label>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        className="rounded-sm text-muted focus-visible:ring-2 focus-visible:ring-ring"
                        aria-label={t("secret-actions.copy.about-overwrite")}
                      >
                        <InfoIcon className="size-3.5" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent>{t("secret-actions.copy.overwrite-help")}</TooltipContent>
                  </Tooltip>
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                isDisabled={isSubmitting}
                onClick={() => onOpenChange(false)}
              >
                {t("secret-actions.copy.cancel")}
              </Button>
              <Tooltip open={disabledReason ? undefined : false}>
                <TooltipTrigger asChild>
                  <span className="inline-flex" aria-label={disabledReason}>
                    <Button
                      type="button"
                      onClick={handleSubmit}
                      variant="project"
                      isDisabled={Boolean(disabledReason)}
                      isPending={isSubmitting}
                    >
                      <ClipboardCopyIcon />{" "}
                      {selectedFolderPaths.length
                        ? t("secret-actions.copy.copy-items", { count: selectedItemCount })
                        : `${t("secret-actions.copy.copy")} ${selectionLabel}`}
                    </Button>
                  </span>
                </TooltipTrigger>
                <TooltipContent>{disabledReason}</TooltipContent>
              </Tooltip>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      <AlertDialog open={isConflictDialogOpen} onOpenChange={setIsConflictDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("secret-actions.copy.resolve-conflicts")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("secret-actions.copy.resolve-conflicts-description")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <ul className="max-h-64 overflow-y-auto rounded-md border border-border bg-container">
            {conflictingSecrets.map(
              ({ sourceSecretId, name, destinationPath: conflictDestinationPath }) => (
                <li
                  key={sourceSecretId}
                  className="flex min-w-0 flex-col gap-1 border-b border-border px-3 py-2 last:border-b-0 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                >
                  <span className="font-mono text-sm break-all text-foreground">{name}</span>
                  <span className="font-mono text-xs break-all text-muted">
                    {conflictDestinationPath}
                  </span>
                </li>
              )
            )}
          </ul>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("secret-actions.copy.cancel")}</AlertDialogCancel>
            <AlertDialogAction variant="outline" onClick={() => handleConflictResolution("skip")}>
              {t("secret-actions.copy.skip-conflicts")}
            </AlertDialogAction>
            <AlertDialogAction
              variant="danger"
              onClick={() => handleConflictResolution("overwrite")}
            >
              {t("secret-actions.copy.overwrite-conflicts")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

// Mount a fresh session for each entry point; don't synchronize invocation and selection in competing effects.
export const CopySecretsSheet = ({ invocation, isOpen, ...props }: Props) =>
  invocation && isOpen ? (
    <CopySecretsSession
      key={JSON.stringify(invocation)}
      {...props}
      invocation={invocation}
      isOpen={isOpen}
    />
  ) : null;
