import { useEffect, useState } from "react";
import {
  Avatar,
  Button,
  Drawer,
  Dropdown,
  Form,
  Grid,
  Input,
  Layout,
  Menu,
  Modal,
  Tag,
  Typography,
  message,
} from "antd";
import {
  DownOutlined,
  KeyOutlined,
  LogoutOutlined,
  MenuOutlined,
  UserOutlined,
} from "@ant-design/icons";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { api, getErrorMessage } from "../api";
import { useAuth } from "../auth/AuthContext";
import { P } from "../auth/permissions";
import {
  HANDOFF_PENDING_EVENT,
  getHandoffPendingCount,
  setHandoffPendingCount,
} from "../utils/handoffEvents";
import { visibleMenu, menuLeaves, type AppMenuItem } from "./menu";

const { Header, Sider, Content } = Layout;

function matchMenuItem(menu: AppMenuItem[], pathname: string) {
  return menu
    .filter((item) => pathname === item.key || pathname.startsWith(`${item.key}/`))
    .sort((a, b) => b.key.length - a.key.length)[0];
}

function selectedKey(menu: AppMenuItem[], pathname: string): string {
  if (pathname.startsWith("/agents")) return "/agents";
  if (pathname.startsWith("/scenarios")) return "/agents";
  if (pathname.startsWith("/sessions/")) return "/sessions";
  if (pathname.startsWith("/terminals/")) return "/terminals";
  if (pathname.startsWith("/handoff-cases/")) return "/handoff-cases";
  return matchMenuItem(menu, pathname)?.key || menu[0]?.key || "/dashboard";
}

function titleFor(menu: AppMenuItem[], pathname: string): string {
  if (pathname.startsWith("/403")) return "无权限";
  if (pathname.startsWith("/scenarios")) return "场景装配";
  if (pathname.startsWith("/agents/")) return "场景列表";
  if (pathname.startsWith("/sessions/")) return "会话详情";
  if (pathname.startsWith("/terminals/")) return "应用详情";
  if (pathname.startsWith("/handoff-cases/")) return "处理人工干预";
  return matchMenuItem(menuLeaves(menu), pathname)?.label || "Ocean Harness";
}

function parentKeyFor(menu: AppMenuItem[], pathname: string): string | undefined {
  // Use the normalized leaf so alias routes (/scenarios/*, /sessions/*) still
  // resolve to their owning top-level group.
  const leaf = selectedKey(menuLeaves(menu), pathname);
  return menu.find((group) =>
    group.children?.some((child) => child.key === leaf),
  )?.key;
}

export function AdminLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [openKeys, setOpenKeys] = useState<string[]>([]);
  const [profileOpen, setProfileOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [profileForm] = Form.useForm();
  const [passwordForm] = Form.useForm();
  const screens = Grid.useBreakpoint();
  const isMobile = !screens.lg;
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout, refreshUser, can } = useAuth();
  const env = import.meta.env.DEV ? "local" : "prod";
  const [pendingHandoffCount, setPendingHandoffCount] = useState(getHandoffPendingCount);
  const menuItems = visibleMenu(user);
  const handoffPending = pendingHandoffCount > 0;
  const menuConfig = menuItems.map(({ key, icon, label, children }) => {
    const childItems = children?.map((child) => ({
      key: child.key,
      icon: child.icon,
      label: child.label,
      extra:
        child.key === "/handoff-cases" && handoffPending ? (
          <span className="menu-count-badge">
            {pendingHandoffCount > 99 ? "99+" : pendingHandoffCount}
          </span>
        ) : undefined,
    }));
    const hasChildAlert = Boolean(childItems?.some((child) => child.extra));
    return {
      key,
      icon,
      label: hasChildAlert ? (
        <span className="menu-group-label">
          {label}
          <span className="menu-group-dot" aria-label="有待处理提醒" />
        </span>
      ) : (
        label
      ),
      className: hasChildAlert ? "menu-group-alert" : undefined,
      children: childItems,
    };
  });

  useEffect(() => {
    const handler = (event: Event) => {
      setPendingHandoffCount((event as CustomEvent<number>).detail ?? 0);
    };
    window.addEventListener(HANDOFF_PENDING_EVENT, handler);
    return () => window.removeEventListener(HANDOFF_PENDING_EVENT, handler);
  }, []);

  useEffect(() => {
    if (!user || !can(P.SESSION_VIEW)) return;
    let cancelled = false;
    const refresh = async () => {
      try {
        const result = await api.handoffCases.pendingCount();
        if (!cancelled) setHandoffPendingCount(result.count);
      } catch {
        /* non-critical */
      }
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 15000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [user, can, location.pathname]);

  // Keep the active item's group open on every route, including the first paint
  // after a refresh or deep link, so the current page is never hidden behind a
  // folded parent.
  useEffect(() => {
    const parent = parentKeyFor(menuItems, location.pathname);
    if (!parent) return;
    setOpenKeys((keys) => (keys.includes(parent) ? keys : [...keys, parent]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  const brand = (
    <div className="brand">
      <div className="brand-mark">OH</div>
      <div>
        <div className="brand-title">Ocean Harness</div>
        <div className="brand-sub">AGENT ORCHESTRATION</div>
      </div>
    </div>
  );

  const openProfile = () => {
    profileForm.setFieldsValue({ display_name: user?.display_name || "" });
    setProfileOpen(true);
  };

  const submitProfile = async () => {
    const values = await profileForm.validateFields();
    setProfileSaving(true);
    try {
      await api.auth.updateProfile(values.display_name);
      await refreshUser();
      message.success("昵称已更新");
      setProfileOpen(false);
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setProfileSaving(false);
    }
  };

  const openPassword = () => {
    passwordForm.resetFields();
    setPasswordOpen(true);
  };

  const submitPassword = async () => {
    const values = await passwordForm.validateFields();
    setPasswordSaving(true);
    try {
      await api.auth.changePassword(values.old_password, values.new_password);
      message.success("密码已修改");
      setPasswordOpen(false);
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setPasswordSaving(false);
    }
  };

  const menu = (onSelect?: () => void) => (
    <Menu
      className="app-menu"
      theme="dark"
      mode="inline"
      selectedKeys={[selectedKey(menuLeaves(menuItems), location.pathname)]}
      openKeys={openKeys}
      onOpenChange={(keys) => setOpenKeys(keys)}
      items={menuConfig}
      onClick={({ key }) => {
        navigate(key);
        onSelect?.();
      }}
    />
  );

  return (
    <Layout className="app-shell">
      {isMobile ? (
        <Drawer
          open={drawerOpen}
          placement="left"
          width={248}
          closable={false}
          onClose={() => setDrawerOpen(false)}
          styles={{ body: { padding: 0, background: "#081826" } }}
        >
          <div className="app-sider-drawer">
            {brand}
            {menu(() => setDrawerOpen(false))}
          </div>
        </Drawer>
      ) : (
        <Sider
          className="app-sider"
          width={236}
          collapsedWidth={76}
          collapsible
          collapsed={collapsed}
          onCollapse={setCollapsed}
          theme="dark"
        >
          {collapsed ? (
            <div className="brand brand-collapsed">
              <div className="brand-mark">OH</div>
            </div>
          ) : (
            brand
          )}
          {menu()}
        </Sider>
      )}
      <Layout>
        <Header className="app-header">
          <div className="header-left">
            {isMobile ? (
              <Button
                type="text"
                className="menu-trigger"
                icon={<MenuOutlined />}
                onClick={() => setDrawerOpen(true)}
              />
            ) : null}
            <div className="header-title">
              <Typography.Text className="header-eyebrow">OCEAN HARNESS</Typography.Text>
              <Typography.Title level={4}>
                {titleFor(menuItems, location.pathname)}
              </Typography.Title>
            </div>
          </div>
          <div className="header-right">
            <Tag className="env-tag">{env}</Tag>
            <Dropdown
              menu={{
                items: [
                  {
                    key: "profile",
                    icon: <UserOutlined />,
                    label: "修改昵称",
                    onClick: openProfile,
                  },
                  {
                    key: "password",
                    icon: <KeyOutlined />,
                    label: "修改密码",
                    onClick: openPassword,
                  },
                  { type: "divider" },
                  {
                    key: "logout",
                    icon: <LogoutOutlined />,
                    label: "退出登录",
                    onClick: logout,
                  },
                ],
              }}
            >
              <div className="user-chip">
                <Avatar
                  size={32}
                  style={{
                    background: "linear-gradient(135deg,#e0f2fe,#dbeafe)",
                    color: "#1d4ed8",
                  }}
                  icon={<UserOutlined />}
                />
                <div>
                  <div className="user-name">
                    {user?.display_name || user?.username || "Admin"}
                  </div>
                  <div className="user-role">
                    {user?.is_superuser ? "超级管理员" : "管理员"}
                  </div>
                </div>
                <DownOutlined style={{ fontSize: 10, color: "#94a3b8" }} />
              </div>
            </Dropdown>
          </div>
        </Header>
        <Content className="app-content">
          <div className="app-content-inner">
            <Outlet />
          </div>
        </Content>
      </Layout>

      <Modal
        open={profileOpen}
        title="修改昵称"
        onCancel={() => setProfileOpen(false)}
        onOk={submitProfile}
        confirmLoading={profileSaving}
        destroyOnHidden
        width={460}
      >
        <Form form={profileForm} layout="vertical">
          <Form.Item
            name="display_name"
            label="昵称（显示名）"
            rules={[
              { required: true, whitespace: true, message: "请输入昵称" },
              { max: 64, message: "昵称最多 64 个字符" },
            ]}
          >
            <Input placeholder="例如：运营小王" maxLength={64} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        open={passwordOpen}
        title="修改密码"
        onCancel={() => setPasswordOpen(false)}
        onOk={submitPassword}
        confirmLoading={passwordSaving}
        destroyOnHidden
        width={460}
      >
        <Form form={passwordForm} layout="vertical">
          <Form.Item
            name="old_password"
            label="原密码"
            rules={[{ required: true, message: "请输入原密码" }]}
          >
            <Input.Password placeholder="当前密码" />
          </Form.Item>
          <Form.Item
            name="new_password"
            label="新密码"
            rules={[
              { required: true, message: "请输入新密码" },
              { min: 6, message: "新密码至少 6 位" },
            ]}
          >
            <Input.Password placeholder="至少 6 位" />
          </Form.Item>
          <Form.Item
            name="confirm_password"
            label="确认新密码"
            dependencies={["new_password"]}
            rules={[
              { required: true, message: "请再次输入新密码" },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  if (!value || getFieldValue("new_password") === value) {
                    return Promise.resolve();
                  }
                  return Promise.reject(new Error("两次输入的密码不一致"));
                },
              }),
            ]}
          >
            <Input.Password placeholder="再次输入新密码" />
          </Form.Item>
        </Form>
      </Modal>
    </Layout>
  );
}