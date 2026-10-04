import { useState } from "react";
import { useTranslation } from "react-i18next";
import { faCircleXmark, faFolderTree, faSearch } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { Combobox, Transition } from "@headlessui/react";
import { twMerge } from "tailwind-merge";

import { IconButton, Tooltip } from "@app/components/v2";

import { QuickSearchModal, QuickSearchModalProps } from "./components";

type ModalProps = Omit<
  QuickSearchModalProps,
  "isOpen" | "onClose" | "onOpenChange" | "initialValue" | "onSelectResult"
> & {
  value: string;
  onChange: (search: string) => void;
  className?: string;
};

export const SecretSearchInput = ({
  value,
  onChange,
  className,
  isSingleEnv,
  ...props
}: ModalProps) => {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const hasSearch = Boolean(value.trim());

  return (
    <div className={twMerge("relative w-80", className)}>
      <Combobox
        // keeps combobox from internally controlling state, hacky use of combobox
        value={undefined}
      >
        {({ activeIndex }) => (
          <>
            <div className="flex w-full items-center whitespace-nowrap">
              <Tooltip content={t("secret-actions.search.options")}>
                <Combobox.Button className="button user-select-none relative inline-flex h-[2.42rem] cursor-pointer items-center justify-center rounded-md rounded-r-none border border-border bg-container p-3 font-inter text-sm font-medium text-foreground transition-all duration-100 hover:border-project/50 hover:bg-project/10">
                  <FontAwesomeIcon
                    icon={faSearch}
                    size="sm"
                    className={hasSearch ? "text-project" : ""}
                    aria-hidden="true"
                  />
                </Combobox.Button>
              </Tooltip>
              <div className="relative inline-flex w-full items-center rounded-md rounded-l-none border border-border bg-container font-inter text-muted">
                <Combobox.Input
                  onKeyDown={(e) => {
                    if (activeIndex === 0 && e.key === "Enter") setIsOpen(true);
                  }}
                  autoComplete="off"
                  className={twMerge(
                    "input text-md h-[2.3rem] w-full rounded-md rounded-l-none bg-container py-1.5 pl-2.5 text-muted outline-hidden duration-200 placeholder:text-sm placeholder:text-muted hover:ring-ring/60 focus:bg-container-hover focus:ring-1 focus:ring-ring",
                    hasSearch ? "pr-8" : "pr-2.5"
                  )}
                  placeholder={
                    isSingleEnv
                      ? t("secret-actions.search.by-metadata")
                      : t("secret-actions.search.by-name")
                  }
                  value={value}
                  onChange={(e) => onChange(e.target.value)}
                />
                {hasSearch && (
                  <IconButton
                    isRounded
                    variant="plain"
                    onClick={() => onChange("")}
                    className="absolute right-2 text-project"
                    ariaLabel={t("secret-actions.search.clear")}
                  >
                    <FontAwesomeIcon icon={faCircleXmark} />
                  </IconButton>
                )}
              </div>
            </div>
            <Transition
              leave="transition ease-in duration-100"
              leaveFrom="opacity-100"
              leaveTo="opacity-0"
            >
              <Combobox.Options className="absolute z-30 mt-2 w-full min-w-[220px] overflow-y-auto rounded-md border border-border bg-popover text-foreground shadow-sm focus:outline-hidden">
                <Combobox.Option
                  onClick={() => setIsOpen(true)}
                  value={value}
                  className={({ active }) =>
                    `flex w-full cursor-pointer items-start rounded-xs px-4 py-2 font-inter text-sm text-foreground outline-hidden hover:bg-container-hover ${
                      active ? "bg-container-hover" : ""
                    }`
                  }
                >
                  <FontAwesomeIcon icon={faFolderTree} className="mt-1 mr-2 text-folder" />
                  {value.trim()
                    ? t("secret-actions.search.for-query", {
                        query: value.length > 10 ? `${value.substring(0, 10)}...` : value
                      })
                    : t("secret-actions.search.in-all-folders")}
                </Combobox.Option>
              </Combobox.Options>
            </Transition>
          </>
        )}
      </Combobox>
      <QuickSearchModal
        isSingleEnv={isSingleEnv}
        isOpen={isOpen}
        onOpenChange={setIsOpen}
        initialValue={value}
        onSelectResult={({ search }) => onChange(search)}
        onClose={(clearSearch = true) => {
          setIsOpen(false);
          if (clearSearch) onChange("");
        }}
        {...props}
      />
    </div>
  );
};
