import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Spin } from "antd";
import type { ReactNode } from "react";
import { AuthProvider, useAuth } from "./auth/AuthContext";
import { RequirePermission } from "./auth/RequirePermission";
import { P } from "./auth/permissions";
import { AdminLayout } from "./layouts/AdminLayout";
import { firstAllowedPath } from "./layouts/menu";
import { LoginPage } from "./pages/Login";
import { DashboardPage } from "./pages/Dashboard";
import { UsagePage } from "./pages/Usage";
import { AgentsPage } from "./pages/Agents";
import { ScenariosPage } from "./pages/Scenarios";
import { ScenarioDetailPage } from "./pages/ScenarioDetail";
import { ScenarioAssemblePage } from "./pages/ScenarioAssemble";
import { McpToolsPage } from "./pages/McpTools";
import { PipelinePluginsPage } from "./pages/PipelinePlugins";
import { ModelsPage } from "./pages/Models";
import { ModelProxyPage } from "./pages/ModelProxy";
import { KnowledgePage } from "./pages/Knowledge";
import { SkillsPage } from "./pages/Skills";
import { AppsPage } from "./pages/Apps";
import { ChatPage } from "./pages/Chat";
import { SessionsPage } from "./pages/Sessions";
import { HandoffCasesPage } from "./pages/HandoffCases";
import { HandoffProcessPage } from "./pages/HandoffProcess";
import { MessageOutboxPage } from "./pages/MessageOutbox";
import { TraceScoresPage } from "./pages/TraceScores";
import { SessionDetailPage } from "./pages/SessionDetail";
import { SessionTracePage } from "./pages/SessionTrace";
import { TerminalsPage } from "./pages/Terminals";
import { TerminalCollabPage } from "./pages/TerminalCollab";
import { TerminalAppDetailPage } from "./pages/TerminalAppDetail";
import { UsersPage } from "./pages/Users";
import { EnterprisesPage } from "./pages/Enterprises";
import { ApiDocsPage } from "./pages/ApiDocs";
import { ApiKeysPage } from "./pages/ApiKeys";
import { AdminUsersPage } from "./pages/AdminUsers";
import { AuditLogsPage } from "./pages/AuditLogs";
import { IpBansPage } from "./pages/IpBans";
import { RequestLogsPage } from "./pages/RequestLogs";
import { DevicesPage } from "./pages/Devices";
import { ForbiddenPage } from "./pages/Forbidden";
import { HelpPage } from "./pages/Help";

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) {
    return (
      <div style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>
        <Spin />
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  return <>{children}</>;
}

function HomeRedirect() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div style={{ minHeight: "60vh", display: "grid", placeItems: "center" }}>
        <Spin />
      </div>
    );
  }
  return <Navigate to={firstAllowedPath(user)} replace />;
}

function guard(element: ReactNode, anyOf?: readonly string[], superuserOnly = false) {
  return (
    <RequirePermission anyOf={anyOf} superuserOnly={superuserOnly}>
      {element}
    </RequirePermission>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            element={
              <RequireAuth>
                <AdminLayout />
              </RequireAuth>
            }
          >
            <Route index element={<HomeRedirect />} />
            <Route path="/dashboard" element={guard(<DashboardPage />, [P.DASHBOARD_VIEW])} />
            <Route path="/usage" element={guard(<UsagePage />, [P.USAGE_VIEW])} />
            <Route path="/agents" element={guard(<AgentsPage />, [P.AGENT_VIEW])} />
            <Route
              path="/agents/:agentId/scenarios"
              element={guard(<ScenariosPage />, [P.AGENT_VIEW])}
            />
            <Route
              path="/scenarios/:scenarioId/assemble"
              element={guard(<ScenarioAssemblePage />, [P.AGENT_VIEW])}
            />
            <Route
              path="/scenarios/:scenarioId"
              element={guard(<ScenarioDetailPage />, [P.AGENT_VIEW])}
            />
            <Route path="/tools" element={guard(<McpToolsPage />, [P.MCP_VIEW])} />
            <Route
              path="/tools/plugins"
              element={guard(<PipelinePluginsPage />, [P.PLUGIN_VIEW])}
            />
            <Route path="/models" element={guard(<ModelsPage />, [P.MODEL_VIEW])} />
            <Route path="/relay" element={guard(<ModelProxyPage />, undefined, true)} />
            <Route path="/knowledge" element={guard(<KnowledgePage />, [P.KNOWLEDGE_VIEW])} />
            <Route path="/skills" element={guard(<SkillsPage />, [P.SKILL_VIEW])} />
            <Route path="/apps" element={guard(<AppsPage />, [P.APP_VIEW])} />
            <Route path="/users" element={guard(<UsersPage />, [P.ENDUSER_VIEW])} />
            <Route path="/enterprises" element={guard(<EnterprisesPage />, [P.ENDUSER_VIEW])} />
            <Route path="/chat" element={guard(<ChatPage />, [P.CHAT_DEBUG])} />
            <Route path="/sessions" element={guard(<SessionsPage />, [P.SESSION_VIEW])} />
            <Route path="/handoff-cases" element={guard(<HandoffCasesPage />, [P.SESSION_VIEW])} />
            <Route
              path="/handoff-cases/:caseId/process"
              element={guard(<HandoffProcessPage />, [P.SESSION_VIEW])}
            />
            <Route
              path="/message-outbox"
              element={guard(<MessageOutboxPage />, [P.SESSION_VIEW])}
            />
            <Route path="/trace-scores" element={guard(<TraceScoresPage />, [P.TRACE_VIEW])} />
            <Route path="/terminals" element={guard(<TerminalsPage />, [P.TERMINAL_VIEW])} />
            <Route path="/terminal-collab" element={guard(<TerminalCollabPage />, [P.ENDUSER_VIEW])} />
            <Route
              path="/terminals/:appId"
              element={guard(<TerminalAppDetailPage />, [P.TERMINAL_VIEW])}
            />
            <Route
              path="/sessions/:sessionId"
              element={guard(<SessionDetailPage />, [P.SESSION_VIEW])}
            />
            <Route
              path="/sessions/:sessionId/trace"
              element={guard(<SessionTracePage />, [P.SESSION_VIEW, P.CHAT_DEBUG])}
            />
            <Route path="/api-docs" element={guard(<ApiDocsPage />, undefined, true)} />
            <Route path="/api-keys" element={guard(<ApiKeysPage />, undefined, true)} />
            <Route path="/admin-users" element={guard(<AdminUsersPage />, undefined, true)} />
            <Route path="/audit" element={guard(<AuditLogsPage />, [P.AUDIT_VIEW])} />
            <Route path="/ip-bans" element={guard(<IpBansPage />, [P.IPBAN_VIEW])} />
            <Route path="/request-logs" element={guard(<RequestLogsPage />, [P.REQUESTLOG_VIEW])} />
            <Route path="/devices" element={guard(<DevicesPage />, [P.DEVICE_VIEW])} />
            <Route path="/default-key" element={<Navigate to="/api-keys" replace />} />
            <Route path="/help" element={<HelpPage />} />
            <Route path="/403" element={<ForbiddenPage />} />
            <Route path="*" element={<HomeRedirect />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}