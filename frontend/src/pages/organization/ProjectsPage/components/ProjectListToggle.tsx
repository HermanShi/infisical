import { useTranslation } from "react-i18next";

import { Tabs, TabsList, TabsTrigger } from "@app/components/v3";

export enum ProjectListView {
  MyProjects = "my-projects",
  AllProjects = "all-projects"
}

type Props = {
  value: ProjectListView;
  onChange: (value: ProjectListView) => void;
};

export const ProjectListToggle = ({ value, onChange }: Props) => {
  const { t } = useTranslation();

  return (
    <Tabs value={value} onValueChange={(next) => onChange(next as ProjectListView)}>
      <TabsList variant="filled" aria-label={t("nav.projects")}>
        <TabsTrigger value={ProjectListView.MyProjects}>{t("nav.my-projects")}</TabsTrigger>
        <TabsTrigger value={ProjectListView.AllProjects}>{t("nav.all-projects")}</TabsTrigger>
      </TabsList>
    </Tabs>
  );
};
