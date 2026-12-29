import { useState } from "react";
import { Button, Form, Input, message } from "antd";
import { LockOutlined, UserOutlined } from "@ant-design/icons";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { getErrorMessage } from "../api";
import { firstAllowedPath } from "../layouts/menu";

export function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [loading, setLoading] = useState(false);

  if (user) {
    return <Navigate to={firstAllowedPath(user)} replace />;
  }

  const submit = async (values: { username: string; password: string }) => {
    setLoading(true);
    try {
      const loggedIn = await login(values.username, values.password);
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from || firstAllowedPath(loggedIn), { replace: true });
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-shell">
        <section className="login-brand">
          <div className="login-brand-content">
            <div className="brand-mark">OH</div>
            <h1>Ocean Harness</h1>
            <p>装配式 Agent 编排平台。用一条通用六段 ReAct 管道，把场景、工具与插件组合成可运营的智能体。</p>
            <ul className="login-points">
              <li>
                <span className="dot" />
                六段管道：守门、计划、选择、执行、审查、收口
              </li>
              <li>
                <span className="dot" />
                槽位插件与 MCP 工具按场景装配，无需改框架
              </li>
              <li>
                <span className="dot" />
                SSE 对话调试与 pipeline trace 全程可观测
              </li>
            </ul>
            <div className="login-pipeline">
              <span>① 守门员</span>
              <span>② 计划器</span>
              <span>③ 工具选择</span>
              <span>④ 执行器</span>
              <span>⑤ 审查器</span>
              <span>⑥ 回复收口</span>
            </div>
          </div>
        </section>
        <section className="login-form-panel">
          <h2>登录控制台</h2>
          <p className="login-sub">使用管理员账号进入 Agent 编排后台</p>
          <Form layout="vertical" onFinish={submit} initialValues={{ username: "admin" }}>
            <Form.Item
              name="username"
              label="账号"
              rules={[{ required: true, message: "请输入账号" }]}
            >
              <Input size="large" prefix={<UserOutlined />} autoComplete="username" />
            </Form.Item>
            <Form.Item
              name="password"
              label="密码"
              rules={[{ required: true, message: "请输入密码" }]}
            >
              <Input.Password size="large" prefix={<LockOutlined />} autoComplete="current-password" />
            </Form.Item>
            <Button type="primary" htmlType="submit" block size="large" loading={loading}>
              登录控制台
            </Button>
          </Form>
          <div className="login-hint">
            初始账号 <code>admin</code> / <code>admin123</code>，由后端
            <code> OH_ADMIN_USERNAME / OH_ADMIN_PASSWORD </code>
            初始化。登录后请及时修改密码。
          </div>
        </section>
      </div>
    </div>
  );
}
