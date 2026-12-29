import { Button, Result } from "antd";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { firstAllowedPath } from "../layouts/menu";

export function ForbiddenPage() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const home = firstAllowedPath(user);
  const actions = [
    home !== "/403" ? (
      <Button key="home" type="primary" onClick={() => navigate(home, { replace: true })}>
        返回可访问页面
      </Button>
    ) : null,
    <Button key="logout" onClick={logout}>
      退出登录
    </Button>,
  ].filter(Boolean);

  return (
    <Result
      status="403"
      title="403"
      subTitle="当前账号没有访问该页面的权限，请联系超级管理员分配权限。"
      extra={actions}
    />
  );
}