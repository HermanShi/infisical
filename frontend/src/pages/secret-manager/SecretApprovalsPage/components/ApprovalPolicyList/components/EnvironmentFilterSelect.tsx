import { useTranslation } from "react-i18next";

import { Combobox } from "@app/components/v3";
import { ProjectEnv } from "@app/hooks/api/types";

type Props = {
  environments: ProjectEnv[];
  selectedEnvironmentIds: string[];
  onChange: (environmentIds: string[]) => void;
};

export const EnvironmentFilterSelect = ({
  environments,
  selectedEnvironmentIds,
  onChange
}: Props) => {
  const { t } = useTranslation();
  const selectedEnvironment =
    environments.find((environment) => environment.id === selectedEnvironmentIds[0]) ?? null;

  return (
    <div className="w-42 shrink-0">
      <Combobox
        aria-label={t("approvals-page.common.filter-environments")}
        className="w-full"
        options={environments}
        value={selectedEnvironment}
        onValueChange={(environment) => onChange([environment.id])}
        onClear={() => onChange([])}
        getOptionValue={(environment) => environment.id}
        getOptionLabel={(environment) => environment.name}
        getOptionKeywords={(environment) => [environment.slug]}
        clearAriaLabel={t("approvals-page.common.clear-environment-filter")}
        searchPlaceholder={t("approvals-page.common.filter-environments")}
        searchAriaLabel={t("approvals-page.common.filter-environments")}
        emptyMessage={t("approvals-page.policies.no-environments")}
        placeholder={t("approvals-page.common.all-environments")}
      />
    </div>
  );
};
