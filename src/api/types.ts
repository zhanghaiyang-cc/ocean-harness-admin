export interface User {
  id: number;
  username: string;
  display_name: string;
  role: string;
  is_superuser: boolean;
  permissions: string[];
  agent_scope: string[] | null;
}

export interface VaultMaskItem {
  vault_id: string;
  sort: string;
  mask: string;
  found: boolean;
}

export interface VaultRevealItem {
  vault_id: string;
  sort: string;
  mask: string;
  value: string | null;
  revealed: boolean;
}

export interface AdminUser {
  id: number;
  username: string;
  display_name: string;
  role: string;
  is_superuser: boolean;
  is_active: boolean;
  permissions: string[];
  agent_ids: string[];
  created_at: string;
  updated_at: string;
}

export interface AdminUserPayload {
  username?: string;
  password?: string;
  display_name?: string;
  is_active?: boolean;
  is_superuser?: boolean;
  permissions?: string[];
  agent_ids?: string[];
}

export interface PermissionItem {
  key: string;
  label: string;
  implies: string[];
}

export interface PermissionGroup {
  key: string;
  label: string;
  items: PermissionItem[];
}

export interface PermissionCatalog {
  items: PermissionGroup[];
  scope_required: string[];
}

export interface EndUser {
  id: string;
  external_ref?: string | null;
  api_key_id?: string | null;
  api_key_name?: string;
  basic_info: Record<string, unknown> | null;
  profile: string;
  created_at: string;
  updated_at: string;
  session_count?: number;
  agent_ids?: string[];
  agent_names?: string[];
  account?: EndUserAccount | null;
}

export interface EndUserAccount {
  nickname: string;
  email: string;
  phone: string;
  status: string;
  last_login_at?: string | null;
  allowed_agent_ids?: string[] | null;
  allowed_scenario_ids?: string[] | null;
  allowed_provider_keys?: string[] | null;
  inherited_agent_ids?: string[];
  cancelled_at?: string | null;
  original_email?: string;
}

export interface EndUserPayload {
  id?: string;
  basic_info?: Record<string, unknown> | null;
  profile?: string;
  allowed_agent_ids?: string[] | null;
  allowed_scenario_ids?: string[] | null;
  allowed_provider_keys?: string[] | null;
}

export interface LoginResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  user: User;
}

export interface Agent {
  id: string;
  name: string;
  description: string;
  system_prompt: string;
  model: string;
  temperature: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  scenario_count?: number;
}

export interface AgentPayload {
  name: string;
  description?: string;
  system_prompt?: string;
  model?: string;
  temperature?: number;
  is_active?: boolean;
}

export interface PromptOptimizePayload {
  name?: string;
  description?: string;
  system_prompt?: string;
  agent_id?: string;
}

export interface PromptOptimizeResult {
  system_prompt: string;
}

export interface ScenarioMemoryConfig {
  enabled: boolean;
  denied_categories: string[];
}

export interface ScenarioDisplayConfig {
  enabled: boolean;
}

export interface ScenarioTerminalConfig {
  mode: "off" | "refuse" | "handoff";
}

export interface ScenarioReplyFormatConfig {
  format: "normal" | "md" | "json";
}

export interface ScenarioCounterpartConfig {
  type: "person" | "organization" | "any";
  organization_source:
    | "person"
    | "scenario_default"
    | "init_api"
    | "request"
    | "dialogue";
  default_enterprise_id: string;
}

export interface Enterprise {
  id: string;
  api_key_id?: string;
  api_key_name?: string;
  external_ref?: string;
  name: string;
  industry?: string;
  scale?: string;
  location?: string;
  website?: string;
  description?: string;
  binding_count?: number;
  created_at: string;
  updated_at: string;
}

export interface EnterprisePayload {
  name: string;
  external_ref?: string;
  api_key_id?: string;
  industry?: string;
  scale?: string;
  location?: string;
  website?: string;
  description?: string;
}

export interface EnterpriseBinding {
  id: string;
  user_id: string;
  user_ref?: string;
  user_name?: string;
  enterprise_id?: string;
  enterprise_name?: string;
  role?: string;
  department?: string;
  contact_info?: Record<string, unknown>;
  is_primary?: boolean;
  source?: string;
  created_at?: string;
  updated_at?: string;
}

export interface ScenarioMcpExposeConfig {
  enabled: boolean;
  title: string;
  description: string;
  tool_slug?: string;
  tool_ids?: string[];
  generated_at?: string;
}

export interface ScenarioA2aExposeConfig {
  enabled: boolean;
  title: string;
  description: string;
  agent_slug?: string;
  generated_at?: string;
}

export interface Scenario {
  id: string;
  agent_id: string;
  name: string;
  description: string;
  system_prompt: string;
  welcome_message: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  agent_name?: string;
  tool_count?: number;
  plugin_count?: number;
  app_count?: number;
  pipeline_slots?: Record<string, string>;
  memory?: ScenarioMemoryConfig;
  display?: ScenarioDisplayConfig;
  mcp_expose?: ScenarioMcpExposeConfig;
  a2a_expose?: ScenarioA2aExposeConfig;
  terminal?: ScenarioTerminalConfig;
  reply_format?: ScenarioReplyFormatConfig;
  counterpart?: ScenarioCounterpartConfig;
}

export interface ScenarioPayload {
  agent_id?: string;
  name: string;
  description?: string;
  system_prompt?: string;
  welcome_message?: string;
  is_active?: boolean;
  memory?: { enabled: boolean; denied_categories?: string[] };
  display?: { enabled: boolean };
  mcp_expose?: { enabled: boolean; title: string; description: string };
  a2a_expose?: { enabled: boolean; title: string; description: string };
  terminal?: { mode: "off" | "refuse" | "handoff" };
  reply_format?: { format: "normal" | "md" | "json" };
  counterpart?: ScenarioCounterpartConfig;
}

export interface TerminalInfo {
  kind: "refuse" | "handoff" | string;
  code?: string;
  reason?: string;
  ticketId?: string;
  status?: string;
  createdAt?: string;
}

export interface HandoffReply {
  id: number;
  case_id: string;
  session_id: string;
  message_id: number | null;
  content: string;
  content_type: string;
  status: "pending" | "consumed" | string;
  operator_id: string;
  operator_name: string;
  created_at: string;
  consumed_at: string | null;
}

export interface HandoffCase {
  id: string;
  case_public_id: string;
  scenario_id: string;
  agent_id: string;
  session_id: string;
  user_id: string;
  api_key_id: string;
  user_message_id: number | null;
  assistant_message_id: number | null;
  kind: "refuse" | "handoff" | string;
  code: string;
  reason: string;
  suggested_reply: string;
  suggested_actions: string[];
  status: string;
  assignee: string;
  created_at: string;
  updated_at: string;
  finished_at: string | null;
}

export interface ChatTraceStep {
  key: string;
  stage: string;
  title: string;
  status?: string;
  durationMs?: number;
  elapsedMs?: number;
  tool?: string;
  toolCount?: number;
  resultCount?: number | null;
  stepCount?: number;
  reused?: boolean;
  retryCount?: number;
  errorCode?: string;
  summary?: string;
}

export interface ChatTraceThinking {
  key: string;
  callPoint: string;
  text: string;
}

export interface ChatTraceState {
  steps: ChatTraceStep[];
  thinking: ChatTraceThinking[];
  suppressed: boolean;
  suppressedReason?: string;
}

export interface Skill {
  id: string;
  name: string;
  display_name?: string | null;
  description: string;
  content: string;
  input_schema?: Record<string, unknown> | null;
  is_active: boolean;
  slug?: string | null;
  version?: string;
  oss_key?: string;
  sha256?: string;
  size_bytes?: number;
  file_name?: string;
  status?: string;
  status_error?: string;
  created_at: string;
  updated_at: string;
}

export interface SkillUploadPolicy {
  host: string;
  fields: Record<string, string>;
  oss_key: string;
}

export interface SkillPackageStatus {
  skill_id: string;
  status: string;
  status_error: string;
}

export interface SkillPayload {
  name: string;
  description?: string;
  content?: string;
  input_schema?: Record<string, unknown> | null;
  is_active?: boolean;
}

export interface AppItem {
  id: string;
  name: string;
  description: string;
  planner_rules: string;
  tool_ids: string[];
  is_active: boolean;
  sort: number;
  created_at: string;
  updated_at: string;
}

export interface AppPayload {
  name: string;
  description?: string;
  planner_rules?: string;
  tool_ids?: string[];
  is_active?: boolean;
  sort?: number;
}

export interface ScenarioAppBinding {
  id: number;
  scenario_id: string;
  app_id: string;
  name: string;
  description: string;
  tool_count: number;
  is_enabled: boolean;
  sort: number;
}

export interface McpGroup {
  id: string;
  name: string;
  enabled: boolean;
  tool_ids: string[];
}

export interface McpPublishTool {
  id: string;
  name: string;
  description: string;
  tags?: string[];
}

export interface McpGroupsResponse {
  items: McpGroup[];
  tools: McpPublishTool[];
}

export interface McpGroupPayload {
  name: string;
  enabled: boolean;
  tool_ids: string[];
}


export interface A2aCandidate {
  scenario_id: string;
  scenario_name: string;
  agent_id: string;
  agent_name: string;
  title: string;
  description: string;
  agent_slug: string;
  tool_id: string;
}

export interface A2aBindingConfig {
  default_reasoning_level: string;
}

export interface ToolInfo {
  id: string;
  name: string;
  description: string;
  remark?: string;
  input_schema?: Record<string, unknown>;
  plugin_type: string;
  capability_type: string;
  is_pipeline_default: boolean;
  output_channel: string;
  hidden_from_search: boolean;
  result_mode: string;
  tags?: string[];
  origin?: string;
  origin_name?: string;
  config_schema?: ToolConfigSchema;
  config_configured?: boolean;
}

export interface ToolConfigSchema {
  type?: string;
  properties?: Record<string, ToolConfigProperty>;
  required?: string[];
}

export interface ToolResultModeResult {
  tool_id: string;
  result_mode: string;
}

export interface ToolConfig {
  tool_id: string;
  configured: boolean;
  config_schema: ToolConfigSchema;
  hint: string;
  values: Record<string, unknown>;
}

export interface ToolConfigProperty {
  type?: string;
  title?: string;
  description?: string;
  secret?: boolean;
  default?: unknown;
  // 动态候选值来源；后台据此渲染下拉并请求 /tools/config-options。
  "x-options-source"?: string;
}

export interface ToolConfigOptions {
  source: string;
  items: { value: string; label: string }[];
}

export interface McpServerTool {
  id: number;
  server_id: string;
  remote_name: string;
  tool_id: string;
  title: string;
  description: string;
  input_schema?: Record<string, unknown>;
  enabled: boolean;
  parallel_safe: boolean;
  stale: boolean;
}

export interface McpServer {
  id: string;
  name: string;
  display_name: string;
  tool_slug: string;
  description: string;
  base_url: string;
  base_url_masked: string;
  transport: "streamable_http" | "sse";
  headers_hint: string;
  auth_type: "" | "oauth";
  auth_status: "none" | "static" | "pending" | "authorized" | "expired";
  oauth_scope: string;
  oauth_expires_at?: string | null;
  authorize_url?: string;
  tool_count: number;
  enabled_count: number;
  last_sync_at?: string | null;
  last_error: string;
  is_active: boolean;
  is_builtin: boolean;
  is_zipkit?: boolean;
  created_at: string;
  updated_at: string;
  tools: McpServerTool[];
}

export interface McpServerPayload {
  name: string;
  display_name?: string;
  base_url: string;
  transport?: "streamable_http" | "sse";
  description?: string;
  headers?: Record<string, string>;
  is_active?: boolean;
}

export interface SlotInfo {
  key: string;
  order: number;
  mark: string;
  title: string;
  description: string;
  built_in: boolean;
  implementation: string;
  plugin_type: string;
  plugin_ids: string[];
  default_plugin_id: string;
  model_call_points: string[];
}

export interface Binding {
  id: number;
  scenario_id: string;
  tool_id: string;
  title: string;
  description: string;
  plugin_type: string;
  slot: string;
  capability_type: string;
  is_pipeline_default: boolean;
  output_channel: string;
  hidden_from_search: boolean;
  result_mode: string;
  stage: string;
  sort: number;
  is_enabled: boolean;
  stale?: boolean;
  app_id?: string;
  claimed_from_manual?: boolean;
}

export interface ChatSession {
  id: string;
  agent_id: string;
  scenario_id: string | null;
  user_id: string | null;
  api_key_id?: string | null;
  external_user_id: string;
  title: string;
  status: string;
  last_message_at: string | null;
  created_at: string;
  updated_at: string;
  message_count?: number;
  agent_name?: string;
  scenario_name?: string;
  running_run_id?: string | null;
  state_goal?: string;
  state_status?: string;
}

export interface MessageUsage {
  request_id: string;
  llm_calls: number;
  input_tokens: number;
  output_tokens: number;
  total_tokens: number;
  amount: number;
}

export interface ChatAttachment {
  key: string;
  name?: string;
  size?: number;
  content_type?: string;
  kind?: "image" | "file" | string;
  url?: string;
  expires_at?: string | null;
}

export interface ChatAttachmentIn {
  key: string;
  name?: string;
  size?: number;
  content_type?: string;
}

export interface ChatScope {
  id: string;
  name: string;
}

export interface ResolvedUser {
  user_id: string;
  external_ref: string;
  api_key_id: string;
  created: boolean;
}

export interface Message {
  id: number;
  session_id: string;
  role: string;
  content: string;
  content_type: string;
  tool_name: string;
  trace?: Record<string, unknown> | null;
  attachments?: ChatAttachment[];
  created_at: string;
  usage?: MessageUsage | null;
  /** 后台展示标注：pending（待消费）/ human（人工已发送） */
  origin?: string;
}

export interface MessageOutboxItem {
  id: number;
  session_id: string;
  session_title?: string;
  scenario_id: string;
  agent_id: string;
  user_id: string;
  case_id: string;
  message_id: number | null;
  content: string;
  content_type: string;
  status: "pending" | "completed" | "cancelled" | string;
  operator_id: string;
  operator_name: string;
  created_at: string;
  consumed_at: string | null;
  cancelled_at: string | null;
}

export interface PipelineRun {
  id: number;
  public_id: string;
  session_id: string;
  message_id: number | null;
  user_message_id: number | null;
  scenario_id: string | null;
  pipeline: string;
  action: string;
  status: string;
  error: string;
  request_id: string;
  duration_ms: number;
  trace_id: string;
  route_trace?: unknown[] | null;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
}

export interface ChatSessionDetail {
  session: ChatSession;
  messages: Message[];
  runs: PipelineRun[];
  state?: SessionTaskState | null;
}

export interface SessionTaskGoal {
  text: string;
  status: "active" | "done" | "paused";
  turn?: number;
}

export interface SessionTaskStep {
  id: string;
  text: string;
  status: "todo" | "doing" | "done" | "blocked";
  turn?: number;
  ref_turn?: number;
}

export interface SessionTaskArtifact {
  id: string;
  kind: "file" | "url" | "record" | "other";
  handle: string;
  note?: string;
  turn?: number;
  ref_turn?: number;
}

export interface SessionTaskFact {
  id: string;
  text: string;
  turn?: number;
  ref_turn?: number;
}

export interface SessionTaskEntity {
  id: string;
  name: string;
  value: string;
  aliases?: string[];
  turn?: number;
  ref_turn?: number;
}

export interface SessionTaskDecision {
  id: string;
  text: string;
  reason?: string;
  turn?: number;
  ref_turn?: number;
}

export interface SessionTaskDeadEnd {
  id: string;
  text: string;
  why?: string;
  turn?: number;
  ref_turn?: number;
}

export interface SessionTaskOverride {
  id: string;
  text: string;
  turn?: number;
}

export interface SessionTaskState {
  v: number;
  seq: number;
  updated_turn: number;
  goal?: SessionTaskGoal | null;
  steps: SessionTaskStep[];
  artifacts: SessionTaskArtifact[];
  facts: SessionTaskFact[];
  entities: SessionTaskEntity[];
  decisions: SessionTaskDecision[];
  dead_ends: SessionTaskDeadEnd[];
  overrides: SessionTaskOverride[];
}

export interface SessionTurn {
  index: number;
  request_id: string;
  trace_id: string;
  status: string;
  run_status: string;
  action: string;
  pipeline: string;
  duration_ms: number;
  started_at: string | null;
  run_id: number | null;
  run_public_id: string;
  messages: Message[];
  usage: Record<string, unknown> | null;
}

export interface SessionTurns {
  session: ChatSession;
  turns: SessionTurn[];
  state?: SessionTaskState | null;
  total: number;
  has_more: boolean;
}

export interface TraceObservation {
  id: string;
  parent_id: string;
  type: "span" | "generation" | "event";
  name: string;
  start_time: string | null;
  end_time: string | null;
  latency_ms: number;
  level: string;
  status_message: string;
  model: string;
  input: unknown;
  output: unknown;
  metadata: Record<string, unknown>;
  usage: Record<string, number>;
  cost: number;
}

export interface TraceSummary {
  status: string;
  duration_ms: number;
  node_count: number;
  tool_calls: number;
  llm_calls: number;
  input_tokens: number;
  output_tokens: number;
  total_tokens: number;
  total_cost: number;
}

export interface TurnTrace {
  turn_index: number;
  trace_id: string;
  name: string;
  session_id: string;
  user_id: string;
  timestamp: string | null;
  latency_ms: number;
  total_cost: number;
  input: unknown;
  output: unknown;
  metadata: Record<string, unknown>;
  summary: TraceSummary;
  observations: TraceObservation[];
}

export interface ChatPayload {
  agent_id: string;
  message: string;
  scenario_id?: string;
  session_id?: string;
  user_id?: string;
  external_user_id?: string;
  api_key_id?: string;
  attachments?: ChatAttachmentIn[];
}

export interface PageResult<T> {
  items: T[];
  total: number;
}

export interface DashboardSummary {
  agents: number;
  scenarios: number;
  apps: number;
  tools: number;
  plugins: number;
  sessions: number;
  messages: number;
  pipeline_runs: number;
  today_tokens: number;
  month_tokens: number;
  month_amount: number;
  budget_alerts: number;
  recent_sessions: ChatSession[];
}

export interface KnowledgeBase {
  id: string;
  name: string;
  description: string;
  tool_id: string;
  index_uid: string;
  embedding_provider_key: string;
  embedding_model_name: string;
  embedding_modality: string;
  embedding_dim: number;
  secondary_embedding_provider_key: string;
  secondary_embedding_model_name: string;
  secondary_embedding_modality: string;
  secondary_embedding_dim: number;
  rerank_provider_key: string;
  rerank_model_name: string;
  llm_provider_key: string;
  llm_model_name: string;
  chunk_llm_provider_key: string;
  chunk_llm_model_name: string;
  file_count: number;
  chunk_count: number;
  top_k: number;
  semantic_ratio: number;
  reindex_status: string;
  reindex_error: string;
  is_active: boolean;
  mcp_exposed: boolean;
  created_at: string;
  updated_at: string;
}

export interface KnowledgeBasePayload {
  name: string;
  description?: string;
  is_active?: boolean;
  mcp_exposed?: boolean;
  top_k?: number;
  semantic_ratio?: number;
  rerank_provider_key?: string;
  llm_provider_key?: string;
  chunk_llm_provider_key?: string;
}

export type KbFileStatus =
  | "pending"
  | "processing"
  | "awaiting_confirmation"
  | "ready"
  | "failed";

export interface KbParseStats {
  text_chars?: number;
  text_chunks?: number;
  images?: number;
  skipped_images?: number;
  skip_reasons?: Record<string, number>;
  missing?: string[];
  can_discard?: string[];
}

export interface KbChunkPlan {
  strategy: string;
  chunk_size: number;
  overlap: number;
  pages_per_chunk: number;
  rows_per_chunk: number;
  include_header: boolean;
  reason: string;
  source: "llm" | "fallback" | string;
  model: string;
}

export interface KbFile {
  id: string;
  kb_id: string;
  file_name: string;
  ext: string;
  size_bytes: number;
  sha256: string;
  chunk_count: number;
  status: KbFileStatus;
  stage: string;
  total_chunks: number;
  done_chunks: number;
  error_message: string;
  smart_chunk: boolean;
  chunk_plan: KbChunkPlan | null;
  plan_error: string;
  parse_stats: KbParseStats | null;
  created_at: string;
}

export interface KbSearchHit {
  content: string;
  file_id: string;
  file_name: string;
  chunk_index: number;
  score: number;
  retrieval_score: number;
  rerank_score: number | null;
  rank: number;
  original_rank: number;
  modality: "text" | "image";
  image_url: string;
  image_id: string;
  page: number | null;
  seq: number;
  source: string;
}

export interface KbRerankInfo {
  configured: boolean;
  applied: boolean;
  model: string;
  candidate_count: number;
  degraded: boolean;
  error: string;
  took_ms: number;
}

export interface KbSearchResult {
  items: KbSearchHit[];
  count: number;
  top_k: number;
  semantic_ratio: number;
  embedding_model: string;
  index_ready: boolean;
  took_ms: number;
  rerank: KbRerankInfo | null;
  llm_model: string;
  answer: string;
  answer_missing: boolean;
  answer_fallback: boolean;
  answer_error: string;
}

export interface KbPreviewBlock {
  kind: "heading" | "paragraph" | "code" | "table" | "page" | string;
  text: string;
  level: number;
  page: number;
  sheet: string;
  title: string;
  language: string;
  header: string[];
  rows: string[][];
}

export interface KbFilePreview {
  file_id: string;
  file_name: string;
  ext: string;
  kind: "document" | "image" | "pdf" | string;
  blocks: KbPreviewBlock[];
  images: string[];
  truncated: boolean;
  notice: string;
}

export interface KbChunk {
  chunk_index: number;
  content: string;
  modality?: "text" | "image";
  image_url?: string;
}

export type ModelType = "task" | "embedding" | "specialized";

export type ModelTask =
  | "rerank"
  | "tool_select"
  | "decision"
  | "tts"
  | "stt"
  | "text_to_image"
  | "text_to_video";

export interface LlmProvider {
  id: number;
  provider_key: string;
  display_name: string;
  provider_type: string;
  base_url: string;
  model_name: string;
  api_key_hint: string;
  extra_body: Record<string, unknown>;
  fixed_temperature: number | null;
  verified: boolean;
  last_verified_at: string | null;
  last_latency_ms: number;
  last_error: string;
  is_active: boolean;
  relay_enabled: boolean;
  remark: string;
  model_type: ModelType;
  model_task: string;
  specialized_protocol: string;
  embedding_modality: "text" | "image" | "multimodal";
  embedding_protocol: "openai" | "dashscope";
  embedding_dim: number;
  context_window_tokens: number;
  catalog_context_window: number;
  max_output_tokens: number;
  reasoning_supported: boolean;
  reasoning_default: string;
  reasoning_param_style: string;
  reasoning_style: string;
  reasoning_control: "none" | "levels";
  reasoning_supports_levels: boolean;
  vision_supported: boolean;
  input_price: number;
  output_price: number;
  subscription_plan: string;
  created_at: string;
}

export interface LlmProviderPayload {
  provider_key: string;
  display_name?: string;
  provider_type?: string;
  base_url?: string;
  model_name?: string;
  api_key?: string;
  extra_body?: Record<string, unknown> | null;
  fixed_temperature?: number | null;
  is_active?: boolean;
  relay_enabled?: boolean;
  remark?: string;
  model_type: ModelType;
  model_task?: string;
  specialized_protocol?: string;
  embedding_modality?: "text" | "image" | "multimodal";
  embedding_protocol?: "openai" | "dashscope";
  context_window_tokens?: number;
  max_output_tokens?: number;
  reasoning_supported?: boolean;
  reasoning_default?: string;
  reasoning_param_style?: string;
  vision_supported?: boolean;
  input_price?: number;
  output_price?: number;
}

export interface LlmModelPrice {
  found: boolean;
  subscription: boolean;
  vendor: string;
  model_name: string;
  input_price: number;
  output_price: number;
  currency: string;
  source: string;
  updated_at: string;
  fx_rate: number;
  stale: boolean;
  context_window: number;
}

export interface LlmBinding {
  id: number;
  call_point: string;
  scenario_id: string;
  provider_key: string;
  model_name: string;
  temperature: number | null;
  extra_body: Record<string, unknown>;
  reasoning_level: string;
  is_active: boolean;
  created_at: string;
}

export interface LlmBindingPayload {
  call_point: string;
  scenario_id?: string;
  provider_key: string;
  model_name: string;
  temperature?: number | null;
  extra_body?: Record<string, unknown> | null;
  reasoning_level?: string;
  is_active?: boolean;
}

export interface LlmEffective {
  provider_key: string;
  model_name: string;
  model_label: string;
  source: string;
  temperature: number | null;
  reasoning_level: string;
  context_window_tokens: number;
  max_output_tokens: number;
  embedding_dim: number;
  embedding_modality: string;
  embedding_protocol: string;
}

export interface LlmStageRoute {
  call_point: string;
  label: string;
  effective: LlmEffective | null;
}

export interface LlmPluginRoute {
  plugin_id: string;
  name: string;
  plugin_type: string;
  call_point: string;
  effective: LlmEffective | null;
}

export interface UsageTotals {
  requests: number;
  llm_calls: number;
  input_tokens: number;
  output_tokens: number;
  cache_read_tokens: number;
  cache_creation_tokens: number;
  reasoning_tokens: number;
  total_tokens: number;
  amount: number;
  currency: string;
  fallback_calls: number;
  missing_usage_calls: number;
}

export interface UsageCallPoint {
  key: string;
  label: string;
  requests: number;
  llm_calls: number;
  input_tokens: number;
  output_tokens: number;
  total_tokens: number;
  amount: number;
  share: number;
}

export interface BudgetAlert {
  budget_id: number;
  scope: string;
  period: string;
  period_key: string;
  metric: "amount" | "tokens";
  used: number;
  used_tokens: number;
  limit: number;
  limit_tokens: number;
  ratio: number;
}

export interface UsageSummary {
  range: { start: string; end: string; timezone: string };
  totals: UsageTotals;
  previous: UsageTotals;
  by_call_point: UsageCallPoint[];
  budget_alerts: BudgetAlert[];
}

export interface UsageBucket {
  bucket: string;
  requests: number;
  llm_calls: number;
  input_tokens: number;
  output_tokens: number;
  total_tokens: number;
  amount: number;
}

export interface UsageBreakdownItem {
  key: string;
  label: string;
  requests: number;
  llm_calls: number;
  input_tokens: number;
  output_tokens: number;
  total_tokens: number;
  amount: number;
  share: number;
}

export interface ApiKeyUsageStatus {
  api_key_id: string;
  name: string;
  key_prefix: string;
  is_active: boolean;
  agent_daily_token_limit: number;
  relay_daily_token_limit: number;
  agent_today_tokens: number;
  relay_today_tokens: number;
  today_tokens: number;
  agent_ratio: number;
  relay_ratio: number;
  agent_exceeded: boolean;
  relay_exceeded: boolean;
  exceeded: boolean;
}

export interface RequestUsage {
  request_id: string;
  session_id: string;
  message_id: number | null;
  agent_id: string;
  agent_name: string;
  scenario_id: string;
  scenario_name: string;
  external_user_id: string;
  api_key_id: string;
  pipeline: string;
  action: string;
  status: string;
  llm_calls: number;
  fallback_calls: number;
  missing_usage_calls: number;
  input_tokens: number;
  output_tokens: number;
  total_tokens: number;
  amount: number;
  currency: string;
  duration_ms: number;
  started_at: string;
  finished_at: string;
}

export interface UsageEvent {
  call_point: string;
  plugin_id: string;
  provider_key: string;
  model_name: string;
  input_tokens: number;
  output_tokens: number;
  cache_read_tokens: number;
  reasoning_tokens: number;
  total_tokens: number;
  amount: number;
  usage_missing: boolean;
  via_fallback: boolean;
  stream: boolean;
  status: string;
  error: string;
  latency_ms: number;
  occurred_at: string;
}

export interface SessionUsage {
  message_id: number;
  request_id: string;
  llm_calls: number;
  input_tokens: number;
  output_tokens: number;
  total_tokens: number;
  amount: number;
  status: string;
  started_at: string;
}

export interface Budget {
  id: number;
  scope: "global" | "agent" | "scenario" | "relay";
  agent_id: string;
  scenario_id: string;
  period: "day" | "month";
  metric: "amount" | "tokens";
  limit: number;
  limit_micro: number;
  limit_tokens: number;
  notify_emails: string;
  is_active: boolean;
  created_at: string;
}

export interface BudgetPayload {
  scope: "global" | "agent" | "scenario" | "relay";
  agent_id?: string;
  scenario_id?: string;
  period: "day" | "month";
  metric?: "amount" | "tokens";
  limit?: number;
  limit_tokens?: number;
  notify_emails?: string;
  is_active?: boolean;
}

export interface BudgetStatus {
  budget_id: number;
  scope: string;
  period: string;
  period_key: string;
  metric: "amount" | "tokens";
  used: number;
  used_micro: number;
  used_tokens: number;
  limit: number;
  limit_micro: number;
  limit_tokens: number;
  ratio: number;
  alerted: boolean;
  threshold_reached: boolean;
}

export interface LlmRouting {
  scenario_id: string;
  dynamic_enabled: boolean;
  default_effective: LlmEffective | null;
  embedding_default: {
    call_point: string;
    label: string;
    effective: LlmEffective | null;
  };
  stages: LlmStageRoute[];
  plugins: LlmPluginRoute[];
  bindings: LlmBinding[];
  env: {
    configured: boolean;
    base_url: string;
    model: string;
    api_key_hint: string;
  };
  secret_key_source: string;
  snapshot: {
    loaded: boolean;
    age_seconds: number;
  };
}

// ------------------------------------------------------------------ open api
export interface ApiSseEvent {
  event: string;
  description: string;
  data?: Record<string, unknown>;
}

export interface ApiOperation {
  operationId: string;
  method: string;
  path: string;
  summary: string;
  description: string;
  tags: string[];
  authScheme: "apiKey" | "bearer" | "none";
  requiresAgent: boolean;
  requiresRole: boolean;
  streaming: boolean;
  sseEvents: ApiSseEvent[];
}

export interface ApiWebSocketOperation {
  operationId: string;
  path: string;
  summary: string;
  description: string;
  requiresAgent: boolean;
  requiresRole: boolean;
  handshake: Record<string, unknown>;
  clientFrame: Record<string, unknown>;
  serverEvents: ApiSseEvent[];
  closeCodes: { code: number; reason: string }[];
}

export interface ApiDocsBundle {
  generatedAt: string;
  basePath: string;
  baseUrl: string;
  auth: { header: string; queryParam: string; scheme: string };
  relayPrefix: string;
  relayAuth: { header: string; scheme: string; schemeName: string };
  openapi: Record<string, any>;
  operations: ApiOperation[];
  relayOperations: ApiOperation[];
  websockets: ApiWebSocketOperation[];
}

export interface ApiKeyList extends PageResult<ApiKey> {
  default_key_id: string | null;
  default_key_source: "db" | "env" | "none";
}

export interface ApiKey {
  id: string;
  is_system_default: boolean;
  name: string;
  key_prefix: string;
  is_active: boolean;
  revoked_at: string | null;
  allowed_operations: string[];
  allowed_agent_ids: string[];
  allowed_scenario_ids: string[];
  allowed_provider_keys: string[];
  allowed_mcp_tool_ids: string[];
  allowed_skill_ids: string[];
  allowed_knowledge_base_ids: string[];
  allowed_a2a_scenario_ids: string[];
  agent_daily_token_limit: number;
  relay_daily_token_limit: number;
  can_control_reasoning: boolean;
  workstation_enabled: boolean;
  last_used_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ApiKeyCreated extends ApiKey {
  key: string;
}

export interface ApiKeyPayload {
  name: string;
  allowed_operations: string[];
  allowed_agent_ids: string[];
  allowed_scenario_ids: string[];
  allowed_provider_keys: string[];
  allowed_mcp_tool_ids: string[];
  allowed_skill_ids: string[];
  allowed_knowledge_base_ids: string[];
  allowed_a2a_scenario_ids: string[];
  agent_daily_token_limit: number;
  relay_daily_token_limit: number;
  can_control_reasoning: boolean;
  workstation_enabled: boolean;
}

// ------------------------------------------------------------------ trace scores
export interface TraceScore {
  id: number;
  trace_id: string;
  request_id: string;
  session_id: string;
  message_id: number | null;
  agent_id: string;
  agent_name: string;
  scenario_id: string;
  scenario_name: string;
  pipeline: string;
  status: "ok" | "failed" | "timeout" | "replan_exhausted" | "manual";
  score: number;
  outcome_score: number;
  retry_score: number;
  latency_score: number;
  review_score: number;
  replan_count: number;
  step_total: number;
  step_success: number;
  step_failed: number;
  duration_ms: number;
  entry_summary: string;
  failed_step_ids: string[];
  reviewer_verdict: {
    passed?: boolean;
    source?: string;
    issues?: Array<{
      step_id?: string;
      code?: string;
      severity?: string;
      detail?: string;
    }>;
  };
  replan_history: Array<{ round: number; issue_codes: string[]; replan_hint: string }>;
  created_at: string;
}

export interface TraceScoreList {
  items: TraceScore[];
  total: number;
}

export interface TraceScoreSummary {
  total: number;
  avg_score: number;
  by_status: Record<string, number>;
  top_entry_reasons: Array<{ reason: string; count: number }>;
}

export interface TenantPluginVersion {
  version: string;
  installed_at: string;
}

export interface TenantPluginInfo {
  plugin_id: string;
  name: string;
  description: string;
  hook: string;
  active_version: string;
  enabled: boolean;
  fail_mode: string;
  timeout_ms: number;
  versions: TenantPluginVersion[];
  bound_scenario_ids: string[];
}

export interface TenantPluginLog {
  ts: string;
  hook: string;
  verdict: string;
  code: string;
  duration_ms: number;
  error: string;
}

export interface TenantPluginUploadResult {
  plugin_id: string;
  version: string;
  tool_id: string;
  warnings: string[];
}

// ------------------------------------------------------------ zipkit packages
export interface ZipkitPackageVersion {
  version: string;
  installed_at: string;
}

export interface ZipkitPackage {
  pkg_id: string;
  slug: string;
  name: string;
  active_version: string;
  enabled: boolean;
  status: string;
  port: number;
  pid?: number;
  last_error: string;
  versions: ZipkitPackageVersion[];
  tool_count: number;
  bound_scenario_ids: string[];
}

export interface ZipkitTask {
  status: "installing" | "installed" | "failed";
  pkg_id?: string;
  slug?: string;
  version?: string;
  port?: number;
  tool_ids?: string[];
  warnings?: string[];
  error?: string;
}

export interface ZipkitLog {
  ts: string;
  tool: string;
  status: string;
  duration_ms: number;
  error: string;
}

export interface ClientRelease {
  id: string;
  app_id: string;
  platform: string;
  platform_label: string;
  arch: string;
  version_code: number;
  version_name: string;
  release_notes: string;
  file_name: string;
  file_ext: string;
  size_bytes: number;
  sha256: string;
  content_type: string;
  is_published: boolean;
  is_latest: boolean;
  download_url: string;
  uploaded_by: number | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface ClientPlatform {
  platform: string;
  platform_label: string;
  arch: string;
  release_count: number;
  latest: ClientRelease | null;
}

export interface ClientReleasePayload {
  platform: string;
  arch: string;
  version_code: number;
  version_name: string;
  release_notes: string;
  file_name: string;
  file_ext: string;
  size_bytes: number;
  sha256: string;
  app_id?: string;
}

export interface TerminalApp {
  id: string;
  name: string;
  slug: string;
  description: string;
  long_description: string;
  icon_url: string;
  icon_display_url: string;
  package_name: string;
  version_source_notes: string;
  supported_platforms: string[];
  is_active: boolean;
  created_by: number | null;
  created_at: string | null;
  updated_at: string | null;
  download_urls: Record<string, Record<string, string>>;
  release_count: number;
  latest_by_platform: Record<string, ClientRelease>;
  platforms?: TerminalAppPlatform[];
}

export interface TerminalAppPlatform {
  platform: string;
  platform_label: string;
  arch: string;
  release_count: number;
  latest: ClientRelease;
}

export interface TerminalAppPayload {
  name: string;
  slug: string;
  description?: string;
  long_description?: string;
  icon_url?: string;
  package_name?: string;
  version_source_notes?: string;
  supported_platforms?: string[];
  is_active?: boolean;
}

export interface TerminalAppUpdatePayload {
  name?: string;
  description?: string;
  long_description?: string;
  icon_url?: string;
  package_name?: string;
  version_source_notes?: string;
  supported_platforms?: string[];
  is_active?: boolean;
}

export interface UploadPolicy {
  host: string;
  fields: Record<string, string>;
  oss_key: string;
  latest_version_code: number | null;
}

// ------------------------------------------------------------------ audit
export interface LoginLog {
  id: number;
  username: string;
  user_id: number | null;
  success: boolean;
  reason: string;
  ip: string;
  user_agent: string;
  created_at: string;
}

export interface RequestLog {
  id: number;
  actor: string;
  method: string;
  route: string;
  path: string;
  status_code: number;
  duration_ms: number;
  ip: string;
  user_agent: string;
  error: string;
  created_at: string;
}

export interface ChangeLog {
  id: number;
  actor: string;
  action: string;
  resource_type: string;
  resource_id: string;
  label: string;
  changes: Record<string, { old: unknown; new: unknown }> | null;
  source: string;
  created_at: string;
}

export interface IpBan {
  id: number;
  ip: string;
  source: "auto" | "manual";
  category: string;
  level: number | null;
  reason: string;
  duration_seconds: number | null;
  banned_at: string;
  expires_at: string | null;
  released_at: string | null;
  release_reason: string;
  created_by: string;
  released_by: string;
  detail: Record<string, unknown> | null;
  remaining_seconds: number | null;
}

export interface IpBanPayload {
  ip: string;
  duration_seconds: number | null;
  reason?: string;
}

export interface IpBanList {
  items: IpBan[];
  total: number;
}

// ------------------------------------------------------------ request logs
export interface ApiRequestLogItem {
  id: number;
  request_id: string;
  created_at: string;
  finished_at: string | null;
  ip: string;
  user_agent: string;
  device_id: string;
  account_user_id: string;
  api_key_id: string;
  api_key_prefix: string;
  auth_method: string;
  is_api_key: boolean;
  terminal: string;
  method: string;
  route: string;
  path: string;
  status_code: number;
  duration_ms: number;
  stream: boolean;
  signed: boolean;
  auth_error: string;
  model_name: string;
  provider_key: string;
  input_tokens: number;
  output_tokens: number;
  total_tokens: number;
  usage_filled: boolean;
}

export interface ApiRequestLogPage {
  items: ApiRequestLogItem[];
  total: number;
}

export interface ApiRequestLogFilters {
  terminals: string[];
  authMethods: string[];
  models: string[];
}

// ------------------------------------------------------------ devices
export interface DeviceItem {
  id: string;
  client: string;
  platform: string;
  deviceName: string;
  model: string;
  osVersion: string;
  appVersion: string;
  appVersionCode: number;
  packageName: string;
  certSha256: string;
  installSha256: string;
  installHashMatch: boolean;
  attestationLevel: string;
  attestationStatus: string;
  riskLevel: string;
  riskFlags: string[];
  status: string;
  lastSeenAt: string | null;
  lastIp: string;
  createdAt: string | null;
  accountEmail: string;
  accountNickname: string;
  apiKeyName: string;
}

export interface DeviceListResult {
  items: DeviceItem[];
  total: number;
}
