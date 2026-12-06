import type { ReactNode } from "react";

interface PageHeaderProps {
  title: string;
  titleId?: string;
  subtitle?: ReactNode;
  badge?: ReactNode;
  actions?: ReactNode;
}

export function PageHeader({
  title,
  titleId,
  subtitle,
  badge,
  actions,
}: PageHeaderProps) {
  return (
    <header className="page-header">
      <div className="page-header-main">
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
