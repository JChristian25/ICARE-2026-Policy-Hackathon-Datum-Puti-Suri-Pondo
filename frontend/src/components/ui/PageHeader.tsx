import type { ReactNode } from "react";

interface PageHeaderProps {
  title: string;
  titleId?: string;
  authority?: ReactNode;
  period?: ReactNode;
  subtitle?: ReactNode;
  badge?: ReactNode;
  actions?: ReactNode;
}

export function PageHeader({
  title,
  titleId,
  authority,
  period,
  subtitle,
  badge,
  actions,
}: PageHeaderProps) {
  return (
    <header className="page-header">
      <div className="page-header-main">
        {(authority || period) && (
          <div className="page-header-context">
            {authority}
            {period && <span className="page-header-period">{period}</span>}
          </div>
        )}
        <div className="page-header-title-row">
          <h1 id={titleId}>{title}</h1>
          {badge}
        </div>
        {subtitle && <div className="page-header-sub">{subtitle}</div>}
      </div>
      {actions && <div className="page-header-actions">{actions}</div>}
    </header>
  );
}
