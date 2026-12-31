import client, { TOKEN_KEY } from "./client";
import type {
  AdminUser,
  AdminUserPayload,
  IpBan,
  IpBanList,
  IpBanPayload,
  Agent,
  AgentPayload,
  ApiDocsBundle,
  ApiKey,
  ApiKeyCreated,
  ApiKeyList,
  ApiKeyPayload,
  ApiKeyUsageStatus,
  Binding,
  ChatSession,
  ChatSessionDetail,
  ClientPlatform,
  ClientRelease,
  ClientReleasePayload,
  TerminalApp,
  TerminalAppPayload,
  TerminalAppUpdatePayload,
  AppItem,
  AppPayload,
  UploadPolicy,
  DashboardSummary,
  EndUser,
  EndUserPayload,
  KbChunk,
  KbFile,
  KbFilePreview,
  KbSearchResult,
  KnowledgeBase,
  KnowledgeBasePayload,
  LlmBinding,
  LlmBindingPayload,
  LlmModelPrice,
  LlmProvider,
  LlmProviderPayload,
  LlmRouting,
  LoginResponse,
  McpGroup,
  McpGroupPayload,
  McpGroupsResponse,
  McpServer,
  McpServerPayload,
  McpServerTool,
  PageResult,
  PermissionCatalog,
  PipelineRun,
  PromptOptimizePayload,
  PromptOptimizeResult,
  Scenario,
  ScenarioAppBinding,
  ScenarioPayload,
  SessionTurns,
  Skill,
  SkillPayload,
  SkillUploadPolicy,
  SkillPackageStatus,
  SlotInfo,
  TenantPluginInfo,
  TenantPluginLog,
  TenantPluginUploadResult,
  ToolConfig,
  ToolConfigOptions,
  ToolInfo,
  ToolResultModeResult,
  TraceScore,
  TraceScoreList,
  TraceScoreSummary,
  TurnTrace,
  User,
  VaultMaskItem,
  VaultRevealItem,
  Budget,
  BudgetPayload,
  BudgetStatus,
  SessionUsage,
  RequestUsage,
  UsageBreakdownItem,
  UsageBucket,
  UsageEvent,
  UsageSummary,
  ZipkitLog,
  ZipkitPackage,
  ZipkitTask,
  LoginLog,
  RequestLog,
  ChangeLog,
  ApiRequestLogFilters,
  ApiRequestLogPage,
  DeviceListResult,
} from "./types";

const data = <T>(promise: Promise<{ data: T }>): Promise<T> => promise.then((res) => res.data);

export const api = {
  auth: {
    login: (username: string, password: string) =>
      data<LoginResponse>(client.post("/auth/login", { username, password })),
    me: () => data<User>(client.get("/auth/me")),
    updateProfile: (display_name: string) =>
      data<User>(client.put("/auth/profile", { display_name })),
    changePassword: (old_password: string, new_password: string) =>
      data<User>(client.post("/auth/change-password", { old_password, new_password })),
  },
  adminUsers: {
    list: (params?: { keyword?: string; offset?: number; limit?: number }) =>
      data<PageResult<AdminUser>>(client.get("/admin-users", { params })),
    create: (payload: AdminUserPayload) =>
      data<AdminUser>(client.post("/admin-users", payload)),
    update: (id: number, payload: AdminUserPayload) =>
      data<AdminUser>(client.put(`/admin-users/${id}`, payload)),
    remove: (id: number) => data<{ ok: boolean }>(client.delete(`/admin-users/${id}`)),
    resetPassword: (id: number, new_password: string) =>
      data<{ ok: boolean }>(client.post(`/admin-users/${id}/reset-password`, { new_password })),
    permissions: () => data<PermissionCatalog>(client.get("/admin-users/permissions")),
  },
  ipBans: {
    active: (params?: {
      keyword?: string;
      source?: string;
      offset?: number;
      limit?: number;
    }) => data<IpBanList>(client.get("/ip-bans/active", { params })),
    records: (params?: {
      keyword?: string;
      source?: string;
      offset?: number;
      limit?: number;
    }) => data<IpBanList>(client.get("/ip-bans/records", { params })),
    create: (payload: IpBanPayload) => data<IpBan>(client.post("/ip-bans", payload)),
    updateDuration: (id: number, duration_seconds: number | null) =>
      data<IpBan>(client.patch(`/ip-bans/${id}`, { duration_seconds })),
    release: (id: number) => data<IpBan>(client.post(`/ip-bans/${id}/release`)),
  },
  agents: {
    list: (keyword = "") =>
      data<PageResult<Agent>>(client.get("/agents", { params: { keyword } })),
    get: (id: string) => data<Agent>(client.get(`/agents/${id}`)),
    create: (payload: AgentPayload) => data<Agent>(client.post("/agents", payload)),
    update: (id: string, payload: Partial<AgentPayload>) =>
      data<Agent>(client.put(`/agents/${id}`, payload)),
    remove: (id: string) => data<{ ok: boolean }>(client.delete(`/agents/${id}`)),
    optimizePrompt: (payload: PromptOptimizePayload) =>
      data<PromptOptimizeResult>(client.post("/agents/optimize-prompt", payload)),
  },
  scenarios: {
    list: (agent_id = "", keyword = "") =>
      data<PageResult<Scenario>>(client.get("/scenarios", { params: { agent_id, keyword } })),
    get: (id: string) => data<Scenario>(client.get(`/scenarios/${id}`)),
    create: (payload: ScenarioPayload) => data<Scenario>(client.post("/scenarios", payload)),
    update: (id: string, payload: Partial<ScenarioPayload>) =>
      data<Scenario>(client.put(`/scenarios/${id}`, payload)),
    remove: (id: string) => data<{ ok: boolean }>(client.delete(`/scenarios/${id}`)),
    optimizePrompt: (payload: PromptOptimizePayload) =>
      data<PromptOptimizeResult>(client.post("/scenarios/optimize-prompt", payload)),
    exposeDescription: (id: string) =>
      data<{ description: string }>(client.post(`/scenarios/${id}/expose-description`)),
    a2aDescription: (id: string) =>
      data<{ description: string }>(client.post(`/scenarios/${id}/a2a-description`)),
  },
  a2a: {
    candidates: (scenarioId?: string) =>
      data<import("./types").A2aCandidate[]>(
        client.get("/a2a/agents", { params: scenarioId ? { scenario_id: scenarioId } : {} }),
      ),
    getBindConfig: (scenarioId: string, toolId: string) =>
      data<import("./types").A2aBindingConfig>(
        client.get(`/scenarios/${scenarioId}/a2a-tools/${toolId}/config`),
      ),
    setBindConfig: (scenarioId: string, toolId: string, defaultReasoningLevel: string) =>
      data<import("./types").A2aBindingConfig>(
        client.put(`/scenarios/${scenarioId}/a2a-tools/${toolId}/config`, {
          default_reasoning_level: defaultReasoningLevel,
        }),
      ),
  },
  handoffCases: {
    list: (params: Record<string, unknown> = {}) =>
      data<{ items: import("./types").HandoffCase[]; total: number }>(
        client.get("/handoff-cases", { params }),
      ),
    get: (id: string) =>
      data<import("./types").HandoffCase>(client.get(`/handoff-cases/${id}`)),
    pendingCount: () => data<{ count: number }>(client.get("/handoff-cases/pending-count")),
    updateStatus: (id: string, payload: { status: string; assignee?: string }) =>
      data<import("./types").HandoffCase>(client.patch(`/handoff-cases/${id}`, payload)),
    reply: (id: string, content: string) =>
      data<import("./types").HandoffReply>(
        client.post(`/handoff-cases/${id}/reply`, { content }),
      ),
    replies: (id: string) =>
      data<{ items: import("./types").HandoffReply[]; total: number }>(
        client.get(`/handoff-cases/${id}/replies`),
      ),
  },
  messageOutbox: {
    list: (params: Record<string, unknown> = {}) =>
      data<{ items: import("./types").MessageOutboxItem[]; total: number }>(
        client.get("/message-outbox", { params }),
      ),
    get: (id: number) =>
      data<import("./types").MessageOutboxItem>(client.get(`/message-outbox/${id}`)),
    complete: (id: number) =>
      data<import("./types").MessageOutboxItem>(client.post(`/message-outbox/${id}/complete`)),
    cancel: (id: number) =>
      data<import("./types").MessageOutboxItem>(client.post(`/message-outbox/${id}/cancel`)),
  },
  skills: {
    list: (keyword = "") => data<PageResult<Skill>>(client.get("/skills", { params: { keyword } })),
    create: (payload: SkillPayload) => data<Skill>(client.post("/skills", payload)),
    update: (id: string, payload: Partial<SkillPayload>) =>
      data<Skill>(client.put(`/skills/${id}`, payload)),
    remove: (id: string) =>
      data<{ ok: boolean; deleted_objects: number; removed_key_grants: number }>(
        client.delete(`/skills/${id}`),
      ),
    uploadPolicy: (payload: { upload_id: string; file_name: string; sha256: string }) =>
      data<SkillUploadPolicy>(client.post("/skills/upload-policy", payload)),
    register: (payload: {
      upload_id: string;
      version: string;
      sha256: string;
      size_bytes: number;
      file_name: string;
    }) => data<{ skill_id: string; status: string }>(client.post("/skills/packages", payload)),
    status: (id: string) => data<SkillPackageStatus>(client.get(`/skills/${id}/status`)),
    updatePolicy: (payload: { upload_id: string; file_name: string; sha256: string }) =>
      data<SkillUploadPolicy>(client.post("/skills/upload-policy", payload)),
    updatePackage: (
      id: string,
      payload: {
        upload_id: string;
        sha256: string;
        size_bytes: number;
        file_name: string;
      },
    ) => data<{ skill_id: string; status: string }>(client.post(`/skills/${id}/update-package`, payload)),
    download: (id: string) =>
      data<{ url: string; file_name: string }>(client.get(`/skills/${id}/download`)),
  },
  apps: {
    list: (keyword = "") => data<PageResult<AppItem>>(client.get("/apps", { params: { keyword } })),
    create: (payload: AppPayload) => data<AppItem>(client.post("/apps", payload)),
    update: (id: string, payload: Partial<AppPayload>) =>
      data<AppItem>(client.put(`/apps/${id}`, payload)),
    remove: (id: string) => data<{ ok: boolean }>(client.delete(`/apps/${id}`)),
    listForScenario: (scenarioId: string) =>
      data<{ items: ScenarioAppBinding[] }>(client.get(`/scenarios/${scenarioId}/apps`)),
    install: (scenarioId: string, appId: string) =>
      data<ScenarioAppBinding>(
        client.post(`/scenarios/${scenarioId}/apps`, { app_id: appId }),
      ),
    setEnabled: (scenarioId: string, appId: string, is_enabled: boolean) =>
      data<ScenarioAppBinding>(
        client.patch(`/scenarios/${scenarioId}/apps/${appId}`, { is_enabled }),
      ),
    uninstall: (scenarioId: string, appId: string) =>
      data<{ ok: boolean }>(client.delete(`/scenarios/${scenarioId}/apps/${appId}`)),
  },
  tools: {
    catalog: () =>
      data<{ items: ToolInfo[]; slots: SlotInfo[]; all_tags: string[] }>(client.get("/tools")),
    listBindings: (scenarioId: string) =>
      data<{ items: Binding[] }>(client.get(`/scenarios/${scenarioId}/tools`)),
    setTags: (toolId: string, tags: string[]) =>
      data<{ tool_id: string; tags: string[] }>(client.put(`/tools/${toolId}/tags`, { tags })),
    setResultMode: (toolId: string, resultMode: string) =>
      data<ToolResultModeResult>(
        client.put(`/tools/${toolId}/result-mode`, { result_mode: resultMode }),
      ),
    getConfig: (toolId: string) => data<ToolConfig>(client.get(`/tools/${toolId}/config`)),
    configOptions: (source: string) =>
      data<ToolConfigOptions>(client.get("/tools/config-options", { params: { source } })),
    saveConfig: (toolId: string, values: Record<string, unknown>) =>
      data<ToolConfig>(client.put(`/tools/${toolId}/config`, { values })),
    renameTag: (oldTag: string, newTag: string) =>
      data<{ old_tag: string; new_tag: string; affected_tools: string[] }>(
        client.post("/tools/tags/rename", { old_tag: oldTag, new_tag: newTag }),
      ),
    bind: (
      scenarioId: string,
      payload: { tool_id: string; slot?: string; sort?: number },
    ) => data<Binding>(client.post(`/scenarios/${scenarioId}/tools`, payload)),
    unbind: (scenarioId: string, bindingId: number) =>
      data<{ ok: boolean }>(client.delete(`/scenarios/${scenarioId}/tools/${bindingId}`)),
    installDefaults: (scenarioId: string) =>
      data<{ created: Binding[]; already_bound: Binding[]; total: number }>(
        client.post(`/scenarios/${scenarioId}/tools/defaults`),
      ),
  },
  tenantPlugins: {
    list: (agentId: string) =>
      data<{ items: TenantPluginInfo[] }>(
        client.get("/tenant-plugins", { params: { agent_id: agentId } }),
      ),
    upload: (agentId: string, file: File) => {
      const form = new FormData();
      form.append("agent_id", agentId);
      form.append("file", file);
      return data<TenantPluginUploadResult>(client.post("/tenant-plugins/upload", form));
    },
    activate: (agentId: string, pluginId: string, version: string) =>
      data<{ ok: boolean; active_version: string }>(
        client.post(
          `/tenant-plugins/${pluginId}/activate`,
          { version },
          { params: { agent_id: agentId } },
        ),
      ),
    toggle: (agentId: string, pluginId: string, enabled: boolean) =>
      data<{ ok: boolean; enabled: boolean }>(
        client.post(
          `/tenant-plugins/${pluginId}/toggle`,
          { enabled },
          { params: { agent_id: agentId } },
        ),
      ),
    remove: (agentId: string, pluginId: string) =>
      data<{ ok: boolean }>(
        client.delete(`/tenant-plugins/${pluginId}`, { params: { agent_id: agentId } }),
      ),
    exportBlob: (agentId: string, pluginId: string, version?: string) =>
      client
        .get(`/tenant-plugins/${pluginId}/export`, {
          params: { agent_id: agentId, ...(version ? { version } : {}) },
          responseType: "blob",
        })
        .then((res) => res.data as Blob),
    logs: (agentId: string, pluginId: string) =>
      data<{ items: TenantPluginLog[] }>(
        client.get(`/tenant-plugins/${pluginId}/logs`, { params: { agent_id: agentId } }),
      ),
  },
  mcpGroups: {
    list: () => data<McpGroupsResponse>(client.get("/mcp-groups")),
    create: (payload: McpGroupPayload) => data<McpGroup>(client.post("/mcp-groups", payload)),
    update: (id: string, payload: McpGroupPayload) =>
      data<McpGroup>(client.put(`/mcp-groups/${id}`, payload)),
    remove: (id: string) => data<{ ok: boolean }>(client.delete(`/mcp-groups/${id}`)),
  },
  mcpServers: {
    list: (scope?: "external" | "builtin" | "zipkit") =>
      data<{ items: McpServer[]; total: number }>(
        client.get("/mcp-servers", scope ? { params: { scope } } : undefined),
      ),
    create: (payload: McpServerPayload) => data<McpServer>(client.post("/mcp-servers", payload)),
    update: (id: string, payload: Partial<McpServerPayload>) =>
      data<McpServer>(client.put(`/mcp-servers/${id}`, payload)),
    remove: (id: string) => data<{ ok: boolean }>(client.delete(`/mcp-servers/${id}`)),
    sync: (id: string) => data<McpServer>(client.post(`/mcp-servers/${id}/sync`)),
    authorize: (id: string) =>
      data<{ authorize_url: string }>(client.post(`/mcp-servers/${id}/authorize`)),
    setToolFlags: (
      id: string,
      toolRowId: number,
      flags: { enabled?: boolean; parallel_safe?: boolean },
    ) => data<McpServerTool>(client.patch(`/mcp-servers/${id}/tools/${toolRowId}`, flags)),
  },
  zipkitPackages: {
    list: () =>
      data<{ items: ZipkitPackage[]; enabled: boolean }>(client.get("/zipkit-packages")),
    upload: (file: File, remark = "") => {
      const form = new FormData();
      form.append("file", file);
      if (remark) form.append("remark", remark);
      return data<{ task_id: string; status: string }>(
        client.post("/zipkit-packages/upload", form),
      );
    },
    task: (taskId: string) => data<ZipkitTask>(client.get(`/zipkit-packages/tasks/${taskId}`)),
    activate: (pkgId: string, version: string) =>
      data<{ ok: boolean; active_version: string }>(
        client.post(`/zipkit-packages/${pkgId}/activate`, { version }),
      ),
    toggle: (pkgId: string, enabled: boolean) =>
      data<{ ok: boolean; enabled: boolean }>(
        client.post(`/zipkit-packages/${pkgId}/toggle`, { enabled }),
      ),
    restart: (pkgId: string) =>
      data<{ ok: boolean; port: number }>(client.post(`/zipkit-packages/${pkgId}/restart`)),
    remove: (pkgId: string, purge = false) =>
      data<{ ok: boolean }>(
        client.delete(`/zipkit-packages/${pkgId}`, { params: purge ? { purge: true } : undefined }),
      ),
    logs: (pkgId: string, limit = 200) =>
      data<{ items: ZipkitLog[] }>(
        client.get(`/zipkit-packages/${pkgId}/logs`, { params: { limit } }),
      ),
    exportBlob: (pkgId: string, version?: string) =>
      client
        .get(`/zipkit-packages/${pkgId}/export`, {
          params: version ? { version } : undefined,
          responseType: "blob",
        })
        .then((res) => res.data as Blob),
  },
  users: {
    list: (params: { keyword?: string; user_ref?: string; offset?: number; limit?: number }) =>
      data<PageResult<EndUser>>(client.get("/users", { params })),
    get: (id: string) => data<EndUser>(client.get(`/users/${id}`)),
    create: (payload: EndUserPayload) => data<EndUser>(client.post("/users", payload)),
    update: (id: string, payload: Partial<EndUserPayload>) =>
      data<EndUser>(client.put(`/users/${id}`, payload)),
    remove: (id: string) => data<{ ok: boolean }>(client.delete(`/users/${id}`)),
    ban: (id: string) => data<{ ok: boolean }>(client.post(`/users/${id}/ban`)),
    unban: (id: string) => data<{ ok: boolean }>(client.post(`/users/${id}/unban`)),
    sessions: (id: string, params?: { offset?: number; limit?: number }) =>
      data<PageResult<ChatSession>>(client.get(`/users/${id}/sessions`, { params })),
    enterprises: (id: string) =>
      data<{ items: import("./types").EnterpriseBinding[]; total: number }>(
        client.get(`/users/${id}/enterprises`),
      ),
    bindEnterprise: (
      id: string,
      payload: {
        enterprise_id: string;
        role?: string;
        department?: string;
        contact_info?: Record<string, unknown>;
        is_primary?: boolean;
      },
    ) =>
      data<import("./types").EnterpriseBinding>(
        client.post(`/users/${id}/enterprises`, payload),
      ),
  },
  enterprises: {
    list: (params: { keyword?: string; api_key_id?: string; offset?: number; limit?: number } = {}) =>
      data<{ items: import("./types").Enterprise[]; total: number }>(
        client.get("/enterprises", { params }),
      ),
    get: (id: string) => data<import("./types").Enterprise>(client.get(`/enterprises/${id}`)),
    create: (payload: import("./types").EnterprisePayload) =>
      data<import("./types").Enterprise>(client.post("/enterprises", payload)),
    update: (id: string, payload: Partial<import("./types").EnterprisePayload>) =>
      data<import("./types").Enterprise>(client.put(`/enterprises/${id}`, payload)),
    remove: (id: string) => data<{ ok: boolean }>(client.delete(`/enterprises/${id}`)),
    users: (id: string) =>
      data<{ items: import("./types").EnterpriseBinding[]; total: number }>(
        client.get(`/enterprises/${id}/users`),
      ),
    addBinding: (
      id: string,
      payload: {
        user_id: string;
        role?: string;
        department?: string;
        contact_info?: Record<string, unknown>;
        is_primary?: boolean;
      },
    ) =>
      data<import("./types").EnterpriseBinding>(
        client.post(`/enterprises/${id}/bindings`, payload),
      ),
    updateBinding: (
      id: string,
      bindingId: string,
      payload: {
        role?: string;
        department?: string;
        contact_info?: Record<string, unknown>;
        is_primary?: boolean;
      },
    ) =>
      data<import("./types").EnterpriseBinding>(
        client.put(`/enterprises/${id}/bindings/${bindingId}`, payload),
      ),
    removeBinding: (id: string, bindingId: string) =>
      data<{ ok: boolean }>(client.delete(`/enterprises/${id}/bindings/${bindingId}`)),
  },
  vault: {
    masks: (vaultIds: string[]) =>
      data<{ items: VaultMaskItem[] }>(
        client.post("/vault/masks", { vault_ids: vaultIds }),
      ),
    reveal: (vaultIds: string[]) =>
      data<{ items: VaultRevealItem[] }>(
        client.post("/vault/reveal", { vault_ids: vaultIds }),
      ),
  },
  sessions: {
    list: (params: {
      agent_id?: string;
      scenario_id?: string;
      user_id?: string;
      session_id?: string;
      offset?: number;
      limit?: number;
    }) => data<PageResult<ChatSession>>(client.get("/sessions", { params })),
    detail: (id: string) => data<ChatSessionDetail>(client.get(`/sessions/${id}`)),
    remove: (id: string) => data<{ ok: boolean }>(client.delete(`/sessions/${id}`)),
    runs: (id: string) => data<PipelineRun[]>(client.get(`/sessions/${id}/runs`)),
    turns: (
      id: string,
      params?: { limit?: number; before?: number; with_messages?: boolean },
    ) => data<SessionTurns>(client.get(`/sessions/${id}/turns`, { params })),
    turnTrace: (id: string, index: number) =>
      data<TurnTrace>(client.get(`/sessions/${id}/turns/${index}/trace`)),
    bindUser: (id: string, user_id: string) =>
      data<ChatSession>(client.put(`/sessions/${id}/user`, { user_id })),
  },
  traceScores: {
    list: (params: {
      status?: string;
      agent_id?: string;
      scenario_id?: string;
      session_id?: string;
      min_score?: number;
      max_score?: number;
      start?: string;
      end?: string;
      keyword?: string;
      offset?: number;
      limit?: number;
    }) => data<TraceScoreList>(client.get("/trace-scores", { params })),
    summary: (params: { start?: string; end?: string; agent_id?: string; scenario_id?: string }) =>
      data<TraceScoreSummary>(client.get("/trace-scores/summary", { params })),
    detail: (id: number) => data<TraceScore>(client.get(`/trace-scores/${id}`)),
  },
  apiDocs: {
    get: () => data<ApiDocsBundle>(client.get("/api-docs")),
  },
  audit: {
    login: (params: {
      keyword?: string;
      success?: boolean;
      start?: string;
      end?: string;
      offset?: number;
      limit?: number;
    }) => data<PageResult<LoginLog>>(client.get("/audit/login", { params })),
    requests: (params: {
      actor?: string;
      method?: string;
      start?: string;
      end?: string;
      offset?: number;
      limit?: number;
    }) => data<PageResult<RequestLog>>(client.get("/audit/requests", { params })),
    changes: (params: {
      resource_type?: string;
      action?: string;
      actor?: string;
      resource_id?: string;
      start?: string;
      end?: string;
      offset?: number;
      limit?: number;
    }) => data<PageResult<ChangeLog>>(client.get("/audit/changes", { params })),
  },
  requestLogs: {
    list: (params: {
      start?: string;
      end?: string;
      terminal?: string;
      auth_method?: string;
      is_api_key?: boolean;
      api_key_id?: string;
      device_id?: string;
      account_user_id?: string;
      status_code?: number;
      min_status?: number;
      max_status?: number;
      model?: string;
      path_keyword?: string;
      keyword?: string;
      method?: string;
      offset?: number;
      limit?: number;
    }) => data<ApiRequestLogPage>(client.get("/request-logs", { params })),
    filters: () => data<ApiRequestLogFilters>(client.get("/request-logs/filters")),
  },
  devices: {
    list: (params: {
      account?: string;
      api_key_id?: string;
      client?: string;
      status?: string;
      attestation_status?: string;
      risk_level?: string;
      keyword?: string;
      offset?: number;
      limit?: number;
    }) => data<DeviceListResult>(client.get("/devices", { params })),
    revoke: (id: string) =>
      data<{ ok: boolean; deviceId: string }>(client.post(`/devices/${id}/revoke`)),
  },
  apiKeys: {
    ensureDefault: () =>
      data<{ created: boolean; key?: string }>(client.post("/account-default-key/ensure")),
    rotateDefault: () =>
      data<{ key: string }>(client.post("/account-default-key/rotate")),
    list: (params?: { keyword?: string; offset?: number; limit?: number }) =>
      data<ApiKeyList>(client.get("/api-keys", { params })),
    create: (payload: ApiKeyPayload) =>
      data<ApiKeyCreated>(client.post("/api-keys", payload)),
    update: (id: string, payload: Partial<ApiKeyPayload>) =>
      data<ApiKey>(client.put(`/api-keys/${id}`, payload)),
    revoke: (id: string) => data<ApiKey>(client.post(`/api-keys/${id}/revoke`)),
    activate: (id: string) => data<ApiKey>(client.post(`/api-keys/${id}/activate`)),
    rotate: (id: string) => data<ApiKeyCreated>(client.post(`/api-keys/${id}/rotate`)),
    remove: (id: string) => data<{ ok: boolean }>(client.delete(`/api-keys/${id}`)),
  },
  dashboard: {
    summary: () => data<DashboardSummary>(client.get("/dashboard/summary")),
  },
  knowledge: {
    bases: {
      list: (keyword = "") =>
        data<PageResult<KnowledgeBase>>(client.get("/knowledge/bases", { params: { keyword } })),
      create: (payload: KnowledgeBasePayload) =>
        data<KnowledgeBase>(client.post("/knowledge/bases", payload)),
      update: (id: string, payload: Partial<KnowledgeBasePayload>) =>
        data<KnowledgeBase>(client.put(`/knowledge/bases/${id}`, payload)),
      remove: (id: string) => data<{ ok: boolean }>(client.delete(`/knowledge/bases/${id}`)),
      embeddings: (id: string, payload: { primary_provider_key: string; secondary_provider_key?: string }) =>
        data<KnowledgeBase>(client.put(`/knowledge/bases/${id}/embeddings`, payload)),
    },
    files: {
      list: (kbId: string) =>
        data<{ items: KbFile[]; total: number }>(client.get(`/knowledge/bases/${kbId}/files`)),
      upload: (kbId: string, file: File, smartChunk = false) => {
        const form = new FormData();
        form.append("file", file);
        form.append("smart_chunk", smartChunk ? "true" : "false");
        // 后端只做校验并排队就返回，向量化在后台任务里跑，所以这里不需要长超时。
        return data<KbFile>(client.post(`/knowledge/bases/${kbId}/files`, form));
      },
      retry: (kbId: string, fileId: string) =>
        data<KbFile>(client.post(`/knowledge/bases/${kbId}/files/${fileId}/retry`)),
      confirm: (kbId: string, fileId: string, discard: Array<"text" | "images">) =>
        data<KbFile>(
          client.post(`/knowledge/bases/${kbId}/files/${fileId}/confirm`, { discard }),
        ),
      rechunk: (kbId: string, fileId: string) =>
        data<KbFile>(client.post(`/knowledge/bases/${kbId}/files/${fileId}/rechunk`)),
      remove: (kbId: string, fileId: string) =>
        data<{ ok: boolean }>(client.delete(`/knowledge/bases/${kbId}/files/${fileId}`)),
      chunks: (kbId: string, fileId: string, offset: number, limit: number) =>
        data<{ items: KbChunk[]; total: number }>(
          client.get(`/knowledge/bases/${kbId}/files/${fileId}/chunks`, {
            params: { offset, limit },
          }),
        ),
      preview: (kbId: string, fileId: string) =>
        data<KbFilePreview>(
          client.get(`/knowledge/bases/${kbId}/files/${fileId}/preview`),
        ),
      raw: (kbId: string, fileId: string) =>
        client.get(`/knowledge/bases/${kbId}/files/${fileId}/raw`, {
          responseType: "blob",
        }),
    },
    search: (
      kbId: string,
      payload: { query: string; top_k?: number; semantic_ratio?: number },
    ) => data<KbSearchResult>(client.post(`/knowledge/bases/${kbId}/search`, payload)),
    reindex: (kbId: string) =>
      data<KnowledgeBase>(client.post(`/knowledge/bases/${kbId}/reindex`)),
  },
  llm: {
    providers: {
      list: () => data<{ items: LlmProvider[]; total: number }>(client.get("/llm/providers")),
      create: (payload: LlmProviderPayload) =>
        data<LlmProvider>(client.post("/llm/providers", payload)),
      update: (id: number, payload: Partial<LlmProviderPayload>) =>
        data<LlmProvider>(client.put(`/llm/providers/${id}`, payload)),
      remove: (id: number) => data<{ ok: boolean }>(client.delete(`/llm/providers/${id}`)),
      test: (id: number, modelName = "") =>
        data<{
          ok: boolean;
          latency_ms: number;
          model: string;
          error: string;
          dim?: number;
          text_ok?: boolean | null;
          text_dim?: number;
          image_ok?: boolean | null;
          image_dim?: number;
        }>(client.post(`/llm/providers/${id}/test`, { model_name: modelName })),
      toggle: (id: number, payload: { is_active?: boolean; relay_enabled?: boolean }) =>
        data<LlmProvider>(client.post(`/llm/providers/${id}/toggle`, payload)),
      importEnv: () =>
        data<{ provider: LlmProvider; binding: LlmBinding }>(
          client.post("/llm/providers/import-env"),
        ),
    },
    bindings: {
      list: (params: { call_point?: string; scenario_id?: string } = {}) =>
        data<{ items: LlmBinding[]; total: number }>(client.get("/llm/bindings", { params })),
      create: (payload: LlmBindingPayload) =>
        data<LlmBinding>(client.post("/llm/bindings", payload)),
      update: (id: number, payload: Partial<LlmBindingPayload>) =>
        data<LlmBinding>(client.put(`/llm/bindings/${id}`, payload)),
      remove: (id: number) => data<{ ok: boolean }>(client.delete(`/llm/bindings/${id}`)),
    },
    routing: (scenarioId = "") =>
      data<LlmRouting>(client.get("/llm/routing", { params: { scenario_id: scenarioId || undefined } })),
    modelPrice: (params: { model_name: string; vendor?: string; base_url?: string }) =>
      data<LlmModelPrice>(client.get("/llm/model-price", { params })),
    refresh: () =>
      data<{
        ok: boolean;
        snapshot: { loaded: boolean; age_seconds: number };
        tests: {
          total: number;
          passed: number;
          failed: number;
          results: Array<{
            provider_id: number;
            provider_key: string;
            display_name: string;
            ok: boolean;
            model: string;
            error: string;
            latency_ms: number;
          }>;
        };
      }>(client.post("/llm/refresh")),
  },
  relayUsage: {
    summary: (params: { start?: string; end?: string; provider_key?: string; api_key_id?: string }) =>
      data<UsageSummary>(client.get("/relay/usage/summary", { params })),
    timeseries: (params: {
      start?: string;
      end?: string;
      granularity?: string;
      provider_key?: string;
      api_key_id?: string;
    }) =>
      data<{ granularity: string; items: UsageBucket[] }>(
        client.get("/relay/usage/timeseries", { params }),
      ),
    breakdown: (params: {
      start?: string;
      end?: string;
      dimension?: string;
      limit?: number;
      provider_key?: string;
      api_key_id?: string;
    }) =>
      data<{ dimension: string; items: UsageBreakdownItem[] }>(
        client.get("/relay/usage/breakdown", { params }),
      ),
    requests: (params: {
      start?: string;
      end?: string;
      offset?: number;
      limit?: number;
      provider_key?: string;
      api_key_id?: string;
    }) => data<PageResult<RequestUsage>>(client.get("/relay/usage/requests", { params })),
  },
  usage: {
    summary: (params: {
      start?: string;
      end?: string;
      agent_id?: string;
      scenario_id?: string;
      api_key_id?: string;
    }) => data<UsageSummary>(client.get("/usage/summary", { params })),
    timeseries: (params: {
      start?: string;
      end?: string;
      granularity?: string;
      agent_id?: string;
      scenario_id?: string;
      api_key_id?: string;
    }) =>
      data<{ granularity: string; items: UsageBucket[] }>(
        client.get("/usage/timeseries", { params }),
      ),
    breakdown: (params: {
      start?: string;
      end?: string;
      dimension: string;
      limit?: number;
      agent_id?: string;
      scenario_id?: string;
      api_key_id?: string;
    }) =>
      data<{ dimension: string; items: UsageBreakdownItem[] }>(
        client.get("/usage/breakdown", { params }),
      ),
    requests: (params: {
      start?: string;
      end?: string;
      agent_id?: string;
      scenario_id?: string;
      session_id?: string;
      api_key_id?: string;
      offset?: number;
      limit?: number;
    }) => data<PageResult<RequestUsage>>(client.get("/usage/requests", { params })),
    apiKeyStatus: () =>
      data<{ items: ApiKeyUsageStatus[] }>(client.get("/usage/api-keys/status")),
    requestDetail: (requestId: string) =>
      data<{ request: RequestUsage; events: UsageEvent[] }>(
        client.get(`/usage/requests/${requestId}`),
      ),
    session: (sessionId: string) =>
      data<{ items: SessionUsage[] }>(
        client.get(`/usage/sessions/${sessionId}`),
      ),
    budgets: {
      list: (kind?: string) =>
        data<{ items: Budget[] }>(client.get("/usage/budgets", { params: { kind } })),
      create: (payload: BudgetPayload) => data<Budget>(client.post("/usage/budgets", payload)),
      update: (id: number, payload: Partial<BudgetPayload>) =>
        data<Budget>(client.put(`/usage/budgets/${id}`, payload)),
      remove: (id: number) => data<{ ok: boolean }>(client.delete(`/usage/budgets/${id}`)),
      status: (kind?: string) =>
        data<{ items: BudgetStatus[] }>(
          client.get("/usage/budgets/status", { params: { kind } }),
        ),
      testEmail: (id: number) =>
        data<{ ok: boolean }>(client.post(`/usage/budgets/${id}/test-email`)),
    },
  },
  clientReleases: {
    platforms: () =>
      data<{ items: ClientPlatform[] }>(client.get("/client-releases/platforms")),
    list: (params: {
      app_id?: string;
      platform?: string;
      arch?: string;
      offset?: number;
      limit?: number;
    }) =>
      data<{ items: ClientRelease[]; total: number }>(
        client.get("/client-releases/releases", { params }),
      ),
    uploadPolicy: (payload: ClientReleasePayload) =>
      data<UploadPolicy>(client.post("/client-releases/upload-policy", payload)),
    publish: (payload: ClientReleasePayload) =>
      data<ClientRelease>(client.post("/client-releases/releases", payload)),
    unpublish: (id: string) =>
      data<{ id: string; is_published: boolean }>(
        client.delete(`/client-releases/releases/${id}`),
      ),
    republish: (id: string) =>
      data<{ id: string; is_published: boolean }>(
        client.post(`/client-releases/releases/${id}/publish`),
      ),
  },
  terminalApps: {
    list: () => data<{ items: TerminalApp[] }>(client.get("/terminal-apps")),
    get: (id: string) => data<TerminalApp>(client.get(`/terminal-apps/${id}`)),
    create: (payload: TerminalAppPayload) =>
      data<TerminalApp>(client.post("/terminal-apps", payload)),
    update: (id: string, payload: TerminalAppUpdatePayload) =>
      data<TerminalApp>(client.put(`/terminal-apps/${id}`, payload)),
    uploadIcon: (id: string, file: File) => {
      const form = new FormData();
      form.append("file", file);
      return data<TerminalApp>(client.post(`/terminal-apps/${id}/icon`, form));
    },
    removeIcon: (id: string) =>
      data<TerminalApp>(client.delete(`/terminal-apps/${id}/icon`)),
    cleanup: (id: string) =>
      data<{ id: string; deleted_releases: number; deleted_objects: number }>(
        client.delete(`/terminal-apps/${id}`, { params: { confirm: true } }),
      ),
  },
  collab: {
    presence: (params: { keyword?: string; offset?: number; limit?: number }) =>
      data<{
        items: {
          userId: string;
          externalRef: string | null;
          name: string;
          apiKeyName: string;
          workstations: {
            deviceId: string;
            name: string;
            online: boolean;
            collabEnabled: boolean;
            lastHeartbeatAt: string | null;
          }[];
          workstationOnline: boolean;
          appOnline: boolean;
          appLastHeartbeatAt: string | null;
        }[];
        total: number;
        offset: number;
        limit: number;
      }>(client.get("/collab/presence", { params })),
  },
};

export function authHeaders(): Record<string, string> {
  const token = localStorage.getItem(TOKEN_KEY);
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export { getErrorMessage, TOKEN_KEY } from "./client";
