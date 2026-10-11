import { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { Table, TableBody, TableHead, TableHeader, TableRow } from "@app/components/v3";

type Props = {
  envName: string;
  // trailing header cell; defaults to the empty actions column used by the deep-search results
  trailingHead?: ReactNode;
  children: ReactNode;
};

export const QuickSearchEnvTable = ({ envName, trailingHead, children }: Props) => {
  const { t } = useTranslation();
  return (
    <div>
      <h3 className="mb-2 text-sm font-medium text-foreground">{envName}</h3>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-8" />
            <TableHead>{t("secret-actions.search.name")}</TableHead>
            <TableHead>{t("secret-actions.search.location")}</TableHead>
            {trailingHead ?? <TableHead className="w-24" />}
          </TableRow>
        </TableHeader>
        <TableBody>{children}</TableBody>
      </Table>
    </div>
  );
};
