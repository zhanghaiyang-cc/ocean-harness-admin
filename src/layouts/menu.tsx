import type { ReactNode } from "react";
import {
  ApiOutlined,
  AppstoreOutlined,
  AuditOutlined,
  BarChartOutlined,
  BookOutlined,
  CloudServerOutlined,
  CustomerServiceOutlined,
  DashboardOutlined,
  DatabaseOutlined,
  ExperimentOutlined,
  FileSearchOutlined,
  FileTextOutlined,
  HistoryOutlined,
  KeyOutlined,
  LaptopOutlined,
  MessageOutlined,
  MobileOutlined,
  QuestionCircleOutlined,
  RobotOutlined,
  SafetyCertificateOutlined,
  SendOutlined,
  SettingOutlined,
  StopOutlined,
  TabletOutlined,
  SwapOutlined,
  TeamOutlined,
  BankOutlined,
  ThunderboltOutlined,
} from "@ant-design/icons";
import type { User } from "../api/types";
import { P, canAccessMenu, type MenuPermission } from "../auth/permissions";

export interface AppMenuItem extends MenuPermission {
  key: string;
  icon?: ReactNode;
  label: string;
  children?: AppMenuItem[];
}

export const MENU: AppMenuItem[] = [
  {
    key: "system",
    icon: <SettingOutlined />,
    label: "系统",
    children: [
      { key: "/dashboard", icon: <DashboardOutlined />, label: "概览", anyOf: [P.DASHBOARD_VIEW] },
      {
        key: "/admin-users",
        icon: <SafetyCertificateOutlined />,
        label: "管理员",
        superuserOnly: true,
      },
      { key: "/ip-bans", icon: <StopOutlined />, label: "IP 封禁", anyOf: [P.IPBAN_VIEW] },
      { key: "/api-docs", icon: <FileTextOutlined />, label: "API 文档", superuserOnly: true },
      { key: "/audit", icon: <AuditOutlined />, label: "审计日志", anyOf: [P.AUDIT_VIEW] },
      { key: "/help", icon: <QuestionCircleOutlined />, label: "帮助中心" },
    ],
  },
  {
    key: "terminal",
    icon: <TabletOutlined />,
    label: "终端",
    children: [
      { key: "/users", icon: <TeamOutlined />, label: "用户管理", anyOf: [P.ENDUSER_VIEW] },
      { key: "/enterprises", icon: <BankOutlined />, label: "企业管理", anyOf: [P.ENDUSER_VIEW] },
      { key: "/api-keys", icon: <KeyOutlined />, label: "API Key", superuserOnly: true },
      { key: "/devices", icon: <LaptopOutlined />, label: "设备管理", anyOf: [P.DEVICE_VIEW] },
      { key: "/terminals", icon: <MobileOutlined />, label: "终端应用", anyOf: [P.TERMINAL_VIEW] },
      { key: "/terminal-collab", icon: <TeamOutlined />, label: "终端协作", anyOf: [P.ENDUSER_VIEW] },
    ],
  },
  {
    key: "model",
    icon: <CloudServerOutlined />,
    label: "模型",
    children: [
      { key: "/usage", icon: <BarChartOutlined />, label: "Agent 统计", anyOf: [P.USAGE_VIEW] },
      { key: "/relay", icon: <SwapOutlined />, label: "转发统计", superuserOnly: true },
      { key: "/models", icon: <ExperimentOutlined />, label: "模型配置", anyOf: [P.MODEL_VIEW] },
    ],
  },
  {
    key: "business",
    icon: <AppstoreOutlined />,
    label: "业务",
    children: [
      { key: "/agents", icon: <RobotOutlined />, label: "Agents", anyOf: [P.AGENT_VIEW] },
      { key: "/tools", icon: <ApiOutlined />, label: "MCP 工具", anyOf: [P.MCP_VIEW] },
      { key: "/skills", icon: <BookOutlined />, label: "技能", anyOf: [P.SKILL_VIEW] },
      { key: "/apps", icon: <AppstoreOutlined />, label: "场景应用", anyOf: [P.APP_VIEW] },
      { key: "/knowledge", icon: <DatabaseOutlined />, label: "知识库", anyOf: [P.KNOWLEDGE_VIEW] },
      {
        key: "/tools/plugins",
        icon: <ThunderboltOutlined />,
        label: "管道插件",
        anyOf: [P.PLUGIN_VIEW],
      },
    ],
  },
  {
    key: "operation",
    icon: <CustomerServiceOutlined />,
    label: "运营",
    children: [
      { key: "/chat", icon: <MessageOutlined />, label: "对话调试", anyOf: [P.CHAT_DEBUG] },
      { key: "/sessions", icon: <HistoryOutlined />, label: "对话记录", anyOf: [P.SESSION_VIEW] },
      {
        key: "/trace-scores",
        icon: <ThunderboltOutlined />,
        label: "Trace 评分",
        anyOf: [P.TRACE_VIEW],
      },
      { key: "/handoff-cases", icon: <HistoryOutlined />, label: "人工干预", anyOf: [P.SESSION_VIEW] },
      { key: "/message-outbox", icon: <SendOutlined />, label: "消息消费", anyOf: [P.SESSION_VIEW] },
      {
        key: "/request-logs",
        icon: <FileSearchOutlined />,
        label: "请求日志",
        anyOf: [P.REQUESTLOG_VIEW],
      },
    ],
  },
];

export function visibleMenu(user: User | null): AppMenuItem[] {
  return MENU.map((group) =>
    group.children
      ? { ...group, children: group.children.filter((item) => canAccessMenu(user, item)) }
      : canAccessMenu(user, group)
        ? group
        : null,
  ).filter(
    (group): group is AppMenuItem => Boolean(group) && (!group!.children || group!.children.length > 0),
  );
}

export function menuLeaves(items: AppMenuItem[]): AppMenuItem[] {
  return items.flatMap((item) => (item.children ? menuLeaves(item.children) : [item]));
}

export function firstAllowedPath(user: User | null): string {
  return menuLeaves(visibleMenu(user))[0]?.key || "/403";
}