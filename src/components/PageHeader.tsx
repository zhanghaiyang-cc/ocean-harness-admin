import { Typography } from "antd";
import type { ReactNode } from "react";

export function PageHeader({
  title,
  subtitle,
  extra,
}: {
  title: string;
  subtitle?: ReactNode;
  extra?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div className="page-heading-main">
        <Typography.Title level={3} className="page-title">
          {title}
        </Typography.Title>
        {subtitle ? <span className="page-subtitle">{subtitle}</span> : null}
      </div>
      {extra ? <div className="page-heading-extra">{extra}</div> : null}
    </div>
  );
}
