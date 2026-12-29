import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Descriptions,
  Divider,
  Drawer,
  Empty,
  Form,
  Image,
  Input,
  InputNumber,
  List,
  Modal,
  Popconfirm,
  Progress,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Tooltip,
  Typography,
  Upload,
  message,
} from "antd";
import type { UploadProps } from "antd";
import {
  InboxOutlined,
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
  SettingOutlined,
} from "@ant-design/icons";
import { formatTime } from "../utils/format";
import { useNavigate } from "react-router-dom";
import { api, getErrorMessage } from "../api";
import type {
  KbChunk,
  KbFile,
  KbSearchResult,
  KnowledgeBase,
  KnowledgeBasePayload,
  LlmProvider,
} from "../api/types";
import { PageHeader } from "../components/PageHeader";
import { CopyableId } from "../components/CopyableId";
import { KbFilePreviewModal } from "../components/KbFilePreviewModal";
import { selectableProviders } from "../utils/modelOptions";
import { useAuth } from "../auth/AuthContext";
import { P } from "../auth/permissions";

const UPLOAD_ACCEPT = ".pdf,.docx,.xlsx,.md,.markdown,.txt,.png,.jpg,.jpeg,.webp";
const POLL_MS = 1500;
const CHUNK_PAGE_SIZE = 10;
const TOP_K_STORE_MAX = 10;
const TOP_K_TEST_MAX = 20;

const STAGE_LABEL: Record<string, string> = {
  queued: "排队中",
  parsing: "解析文本",
  confirming: "待确认模态",
  planning: "规划切片",
  embedding: "向量化",
  indexing: "写入索引",
};

const STRATEGY_LABEL: Record<string, string> = {
  fixed: "固定窗口",
  page: "按页",
  section: "按章节",
  paragraph: "按段落",
  table_record: "表格逐条",
  table_rows: "表格分组",
  table_row: "表格逐行",
};

const fileSize = (bytes: number): string => {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
};

const modelSummary = (base: KnowledgeBase): string => {
  if (!base.embedding_provider_key) return "—";
  return base.embedding_dim
    ? `${base.embedding_provider_key} · ${base.embedding_dim} 维`
    : base.embedding_provider_key;
};

const providerLabel = (provider: LlmProvider): string =>
  `${provider.provider_key}${provider.is_active ? "" : "（已停用）"}`;

const isInFlight = (file: KbFile): boolean =>
  file.status === "pending" || file.status === "processing";

const FileStatusCell = ({ file }: { file: KbFile }) => {
  if (file.status === "ready") {
    return <Tag color="green">已入库</Tag>;
  }
  if (file.status === "awaiting_confirmation") {
    const stats = file.parse_stats;
    return (
      <Space direction="vertical" size={2} style={{ maxWidth: 200 }}>
        <Tag color="orange">待确认</Tag>
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          文字 {stats?.text_chunks || 0} 段 / 图片 {stats?.images || 0} 张
        </Typography.Text>
      </Space>
    );
  }
  if (file.status === "failed") {
    const reason = file.error_message || "处理失败";
    return (
      <Space direction="vertical" size={2} style={{ maxWidth: 200 }}>
        <Tag color="red">失败</Tag>
        <Tooltip title={reason}>
          <Typography.Text type="danger" ellipsis style={{ maxWidth: 180, fontSize: 12 }}>
            {reason}
          </Typography.Text>
        </Tooltip>
      </Space>
    );
  }
  const total = file.total_chunks;
  const done = file.done_chunks;
  const percent = total > 0 ? Math.round((done / total) * 100) : 0;
  return (
    <Space direction="vertical" size={2} style={{ width: 180 }}>
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        {STAGE_LABEL[file.stage] ?? "排队中"}
        {total > 0 ? ` ${done}/${total}` : ""}
      </Typography.Text>
      <Progress percent={percent} size="small" status="active" showInfo={false} />
    </Space>
  );
};

export function KnowledgePage() {
  const navigate = useNavigate();
  const { can } = useAuth();
  const canManage = can(P.KNOWLEDGE_MANAGE);
  const [bases, setBases] = useState<KnowledgeBase[]>([]);
  const [keyword, setKeyword] = useState("");
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<KnowledgeBase | null>(null);
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm();

  const [managed, setManaged] = useState<KnowledgeBase | null>(null);
  const [files, setFiles] = useState<KbFile[]>([]);
  const [filesLoading, setFilesLoading] = useState(false);

  const [topK, setTopK] = useState(5);
  const [ratio, setRatio] = useState(0.7);
  const [savingSettings, setSavingSettings] = useState(false);
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchResult, setSearchResult] = useState<KbSearchResult | null>(null);

  const [previewFile, setPreviewFile] = useState<KbFile | null>(null);
  const [chunkFile, setChunkFile] = useState<KbFile | null>(null);
  const [chunks, setChunks] = useState<KbChunk[]>([]);
  const [chunkTotal, setChunkTotal] = useState(0);
  const [chunkPage, setChunkPage] = useState(1);
  const [chunkLoading, setChunkLoading] = useState(false);

  const [embeddingReady, setEmbeddingReady] = useState(true);
  const [embeddingChecked, setEmbeddingChecked] = useState(false);

  const [providers, setProviders] = useState<LlmProvider[]>([]);
  const [rerankKey, setRerankKey] = useState("");
  const [llmKey, setLlmKey] = useState("");
  const [chunkLlmKey, setChunkLlmKey] = useState("");
  const [smartChunk, setSmartChunk] = useState(false);
  const [savingModels, setSavingModels] = useState(false);
  const [primaryEmbeddingKey, setPrimaryEmbeddingKey] = useState("");
  const [secondaryEmbeddingKey, setSecondaryEmbeddingKey] = useState("");
  const [savingEmbeddings, setSavingEmbeddings] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState<KbFile | null>(null);
  const [confirmSaving, setConfirmSaving] = useState(false);

  const processingCount = useMemo(() => files.filter(isInFlight).length, [files]);
  const reindexing = managed?.reindex_status === "processing";
  const primaryEmbedding = providers.find(
    (provider) => provider.provider_key === primaryEmbeddingKey,
  );
  const secondaryModality =
    primaryEmbedding?.embedding_modality === "text" ? "image" : "text";
  const secondaryAllowed = Boolean(primaryEmbedding) &&
    primaryEmbedding?.embedding_modality !== "multimodal";
  const rerankProviders = useMemo(
    () =>
      selectableProviders(
        providers,
        (provider) =>
          provider.model_type === "specialized" && provider.model_task === "rerank",
        rerankKey,
      ),
    [providers, rerankKey],
  );
  const taskProviders = useMemo(
    () =>
      selectableProviders(
        providers,
        (provider) => provider.model_type === "task",
        llmKey,
      ),
    [providers, llmKey],
  );
  const chunkTaskProviders = useMemo(
    () =>
      selectableProviders(
        providers,
        (provider) => provider.model_type === "task",
        chunkLlmKey,
      ),
    [providers, chunkLlmKey],
  );
  const embeddingProviders = useMemo(
    () =>
      selectableProviders(
        providers,
        (provider) => provider.model_type === "embedding",
        primaryEmbeddingKey,
      ),
    [providers, primaryEmbeddingKey],
  );
  const secondaryEmbeddingProviders = useMemo(
    () =>
      selectableProviders(
        providers,
        (provider) =>
          provider.model_type === "embedding" &&
          provider.provider_key !== primaryEmbeddingKey &&
          provider.embedding_modality === secondaryModality,
        secondaryEmbeddingKey,
      ),
    [providers, primaryEmbeddingKey, secondaryEmbeddingKey, secondaryModality],
  );

  const load = useCallback(async (search = "") => {
    setLoading(true);
    try {
      const result = await api.knowledge.bases.list(search);
      setBases(result.items);
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadEmbeddingState = useCallback(async () => {
    try {
      const routing = await api.llm.routing();
      setEmbeddingReady(routing.embedding_default?.effective != null);
    } catch {
      setEmbeddingReady(true);
    } finally {
      setEmbeddingChecked(true);
    }
  }, []);

  const loadProviders = useCallback(async () => {
    try {
      const result = await api.llm.providers.list();
      setProviders(result.items);
    } catch {
      setProviders([]);
    }
  }, []);

  useEffect(() => {
    void load();
    void loadEmbeddingState();
    void loadProviders();
  }, [load, loadEmbeddingState, loadProviders]);

  const refreshSilent = useCallback(
    async (kbId: string) => {
      const [fileResult, baseResult] = await Promise.all([
        api.knowledge.files.list(kbId),
        api.knowledge.bases.list(keyword),
      ]);
      setFiles(fileResult.items);
      setBases(baseResult.items);
      const current = baseResult.items.find((item) => item.id === kbId);
      if (current) setManaged(current);
    },
    [keyword],
  );

  // 入库与重建都在后端后台跑，这里靠轮询把进度取回来；全部落定后自动停止。
  const managedId = managed?.id;
  useEffect(() => {
    if (!managedId || (processingCount === 0 && !reindexing)) return;
    const timer = window.setInterval(() => {
      refreshSilent(managedId).catch((error) => message.error(getErrorMessage(error)));
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [managedId, processingCount, reindexing, refreshSilent]);

  const openForm = (base: KnowledgeBase | null) => {
    setEditing(base);
    setFormOpen(true);
    if (base) {
      form.setFieldsValue({
        name: base.name,
        description: base.description,
        is_active: base.is_active,
        mcp_exposed: base.mcp_exposed,
      });
    } else {
      form.resetFields();
      form.setFieldsValue({ is_active: true, mcp_exposed: false });
    }
  };

  const submitForm = async () => {
    const values = (await form.validateFields()) as KnowledgeBasePayload;
    setSaving(true);
    try {
      if (editing) {
        await api.knowledge.bases.update(editing.id, values);
      } else {
        await api.knowledge.bases.create(values);
      }
      message.success("已保存");
      setFormOpen(false);
      await load(keyword);
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const removeBase = async (base: KnowledgeBase) => {
    try {
      await api.knowledge.bases.remove(base.id);
      message.success("已删除");
      if (managed?.id === base.id) setManaged(null);
      await load(keyword);
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const openManage = (base: KnowledgeBase) => {
    setManaged(base);
    setFiles([]);
    setTopK(base.top_k);
    setRatio(base.semantic_ratio);
    setRerankKey(base.rerank_provider_key);
    setLlmKey(base.llm_provider_key);
    setChunkLlmKey(base.chunk_llm_provider_key);
    setPrimaryEmbeddingKey(base.embedding_provider_key);
    setSecondaryEmbeddingKey(base.secondary_embedding_provider_key);
    setSmartChunk(false);
    setSearchResult(null);
    setQuery("");
    setFilesLoading(true);
    refreshSilent(base.id)
      .catch((error) => message.error(getErrorMessage(error)))
      .finally(() => setFilesLoading(false));
  };

  const uploadProps: UploadProps = {
    accept: UPLOAD_ACCEPT,
    multiple: true,
    showUploadList: false,
    disabled: !managed || reindexing,
    customRequest: async ({ file, onSuccess, onError }) => {
      if (!managed || !(file instanceof File)) return;
      const isImage = /\.(png|jpe?g|webp)$/i.test(file.name);
      try {
        const row = await api.knowledge.files.upload(
          managed.id,
          file,
          smartChunk && !isImage,
        );
        message.success(
          smartChunk
            ? `${row.file_name} 已提交，正在规划切片并向量化`
            : `${row.file_name} 已提交，正在后台切分并向量化`,
        );
        onSuccess?.(row);
        await refreshSilent(managed.id);
      } catch (error) {
        message.error(getErrorMessage(error));
        onError?.(error as Error);
      }
    },
  };

  const retryFile = async (file: KbFile) => {
    if (!managed) return;
    try {
      await api.knowledge.files.retry(managed.id, file.id);
      message.success(`${file.file_name} 已重新排队`);
      await refreshSilent(managed.id);
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const rechunkFile = async (file: KbFile) => {
    if (!managed) return;
    try {
      await api.knowledge.files.rechunk(managed.id, file.id);
      message.success(`${file.file_name} 已重新排队，将重新规划切片方案`);
      await refreshSilent(managed.id);
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const removeFile = async (file: KbFile) => {
    if (!managed) return;
    try {
      await api.knowledge.files.remove(managed.id, file.id);
      message.success("已删除");
      await refreshSilent(managed.id);
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const reindex = async () => {
    if (!managed) return;
    try {
      const updated = await api.knowledge.reindex(managed.id);
      setManaged(updated);
      message.success("已发起重建，全部文件会重新切分并向量化");
      await refreshSilent(managed.id);
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const saveSettings = async () => {
    if (!managed) return;
    setSavingSettings(true);
    try {
      const updated = await api.knowledge.bases.update(managed.id, {
        top_k: topK,
        semantic_ratio: ratio,
      });
      setManaged(updated);
      setBases((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      message.success("已保存为该知识库默认值");
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setSavingSettings(false);
    }
  };

  const saveModels = async () => {
    if (!managed) return;
    setSavingModels(true);
    try {
      const updated = await api.knowledge.bases.update(managed.id, {
        rerank_provider_key: rerankKey,
        llm_provider_key: llmKey,
        chunk_llm_provider_key: chunkLlmKey,
      });
      setManaged(updated);
      setBases((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      if (!updated.chunk_llm_provider_key) setSmartChunk(false);
      message.success("模型配置已保存");
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setSavingModels(false);
    }
  };

  const saveEmbeddings = async () => {
    if (!managed) return;
    setSavingEmbeddings(true);
    try {
      const updated = await api.knowledge.bases.embeddings(managed.id, {
        primary_provider_key: primaryEmbeddingKey,
        secondary_provider_key: secondaryAllowed ? secondaryEmbeddingKey : "",
      });
      setManaged(updated);
      setBases((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      message.success(
        updated.reindex_status === "processing"
          ? "向量模型已保存，正在重建索引"
          : "向量模型已保存",
      );
      await refreshSilent(managed.id);
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setSavingEmbeddings(false);
    }
  };

  const confirmModality = async (discard: Array<"text" | "images">) => {
    if (!managed || !confirmTarget) return;
    setConfirmSaving(true);
    try {
      await api.knowledge.files.confirm(managed.id, confirmTarget.id, discard);
      message.success(`${confirmTarget.file_name} 已继续解析`);
      setConfirmTarget(null);
      await refreshSilent(managed.id);
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setConfirmSaving(false);
    }
  };

  const runSearch = async () => {
    if (!managed) return;
    const text = query.trim();
    if (!text) {
      message.warning("请输入检索问题");
      return;
    }
    setSearching(true);
    try {
      const result = await api.knowledge.search(managed.id, {
        query: text,
        top_k: topK,
        semantic_ratio: ratio,
      });
      setSearchResult(result);
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setSearching(false);
    }
  };

  const loadChunks = async (file: KbFile, page: number) => {
    if (!managed) return;
    setChunkLoading(true);
    try {
      const result = await api.knowledge.files.chunks(
        managed.id,
        file.id,
        (page - 1) * CHUNK_PAGE_SIZE,
        CHUNK_PAGE_SIZE,
      );
      setChunks(result.items);
      setChunkTotal(result.total);
      setChunkPage(page);
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setChunkLoading(false);
    }
  };

  const openChunks = (file: KbFile) => {
    setChunkFile(file);
    setChunks([]);
    void loadChunks(file, 1);
  };

  const openChunksByFileId = (fileId: string) => {
    const target = files.find((item) => item.id === fileId);
    if (!target) {
      message.info("该片段所属文件不在当前列表，可能已被删除");
      return;
    }
    openChunks(target);
  };

  return (
    <div>
      <PageHeader
        title="知识库"
        subtitle="开启「暴露为 MCP 工具」后自动生成 kb_xxx 工具；可在场景装配绑定，或在 API Key 中授权给工作台启用"
        extra={
          canManage ? (
            <Button type="primary" icon={<PlusOutlined />} onClick={() => openForm(null)}>
              新建知识库
            </Button>
          ) : null
        }
      />
      {embeddingChecked && !embeddingReady ? (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message="尚未配置默认向量模型，上传会被拒绝。请先到『模型配置 → 默认向量模型』配置。"
          action={
            can(P.MODEL_VIEW) ? (
              <Button size="small" onClick={() => navigate("/models")}>
                去配置
              </Button>
            ) : null
          }
        />
      ) : null}
      <div className="toolbar-row">
        <Input.Search
          allowClear
          placeholder="搜索知识库名称/描述"
          style={{ width: 340 }}
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
          onSearch={(value) => void load(value)}
        />
        <Typography.Text className="toolbar-note">共 {bases.length} 个知识库</Typography.Text>
      </div>
      <Card className="section-card">
        <Table<KnowledgeBase>
          rowKey="id"
          loading={loading}
          dataSource={bases}
          pagination={{ pageSize: 20, hideOnSinglePage: true }}
          scroll={{ x: 1120 }}
          columns={[
            {
              title: "名称",
              dataIndex: "name",
              width: 220,
              render: (value: string, row) => (
                <Space direction="vertical" size={0}>
                  <Typography.Text strong>{value}</Typography.Text>
                  {row.description ? (
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      {row.description}
                    </Typography.Text>
                  ) : null}
                </Space>
              ),
            },
            {
              title: "MCP 工具",
              dataIndex: "mcp_exposed",
              width: 170,
              render: (value: boolean, row) =>
                value ? (
                  <Space direction="vertical" size={0}>
                    <Tag color="blue">已暴露</Tag>
                    <Typography.Text code>{row.tool_id}</Typography.Text>
                  </Space>
                ) : (
                  <Tag>未暴露</Tag>
                ),
            },
            { title: "文件数", dataIndex: "file_count", width: 90 },
            { title: "切片数", dataIndex: "chunk_count", width: 90 },
            {
              title: "模型",
              dataIndex: "embedding_provider_key",
              width: 240,
              render: (_value: string, row) => (
                <Space direction="vertical" size={2}>
                  <Typography.Text type={row.embedding_provider_key ? undefined : "secondary"}>
                    {modelSummary(row)}
                  </Typography.Text>
                  {row.rerank_provider_key || row.llm_provider_key || row.chunk_llm_provider_key ? (
                    <Space size={4} wrap>
                      {row.rerank_provider_key ? <Tag color="purple">重排</Tag> : null}
                      {row.llm_provider_key ? <Tag color="cyan">回答</Tag> : null}
                      {row.chunk_llm_provider_key ? <Tag color="geekblue">拆分</Tag> : null}
                    </Space>
                  ) : null}
                </Space>
              ),
            },
            {
              title: "默认召回",
              width: 140,
              render: (_, row) => (
                <Typography.Text type="secondary">
                  Top {row.top_k} · 语义 {row.semantic_ratio.toFixed(2)}
                </Typography.Text>
              ),
            },
            {
              title: "状态",
              dataIndex: "is_active",
              width: 110,
              render: (value: boolean, row) => {
                if (row.reindex_status === "processing") return <Tag color="blue">重建中</Tag>;
                if (row.reindex_status === "failed") {
                  return (
                    <Tooltip title={row.reindex_error || "上次重建索引失败"}>
                      <Tag color="orange">重建失败</Tag>
                    </Tooltip>
                  );
                }
                return value ? <Tag color="green">启用</Tag> : <Tag>停用</Tag>;
              },
            },
            {
              title: "操作",
              width: 220,
              render: (_, row) =>
                canManage ? (
                  <Space split={<Divider type="vertical" />} size={0}>
                    <Button type="link" size="small" icon={<SettingOutlined />} onClick={() => openManage(row)}>
                      管理
                    </Button>
                    <Button type="link" size="small" onClick={() => openForm(row)}>
                      编辑
                    </Button>
                    <Popconfirm
                      title="删除该知识库？"
                      description="索引、原文件与场景绑定都会被清理。"
                      onConfirm={() => void removeBase(row)}
                    >
                      <Button type="link" size="small" danger>
                        删除
                      </Button>
                    </Popconfirm>
                  </Space>
                ) : null,
            },
          ]}
        />
      </Card>

      <Modal
        open={formOpen}
        title={editing ? "编辑知识库" : "新建知识库"}
        onCancel={() => setFormOpen(false)}
        onOk={submitForm}
        confirmLoading={saving}
        width={620}
        destroyOnHidden
      >
        <Form form={form} layout="vertical">
          <Form.Item
            name="name"
            label="名称"
            rules={[
              { required: true, message: "请输入知识库名称" },
              { max: 80, message: "名称不超过 80 字" },
            ]}
          >
            <Input placeholder="例如：harness问答知识库" />
          </Form.Item>
          <Form.Item name="description" label="描述">
            <Input.TextArea rows={3} maxLength={500} placeholder="这段描述会作为知识库介绍提供给模型，并拼进 MCP 工具说明" />
          </Form.Item>
          <Form.Item
            name="mcp_exposed"
            label="暴露为 MCP 工具"
            valuePropName="checked"
            extra="开启后生成 kb_xxx MCP 工具，并可在 API Key 中单独授权给工作台启用"
          >
            <Switch />
          </Form.Item>
          {editing ? (
            <Form.Item name="is_active" label="启用" valuePropName="checked">
              <Switch />
            </Form.Item>
          ) : null}
        </Form>
      </Modal>

      <Drawer
        open={managed != null}
        width="min(1040px, 94vw)"
        title={managed ? `管理：${managed.name}` : "管理知识库"}
        onClose={() => setManaged(null)}
      >
        {managed ? (
          <>
            <Descriptions column={1} size="small" bordered style={{ marginBottom: 16 }}>
              <Descriptions.Item label="MCP 工具">
                {managed.mcp_exposed ? (
                  <CopyableId value={managed.tool_id} />
                ) : (
                  <Typography.Text type="secondary">未暴露（编辑知识库开启「暴露为 MCP 工具」后生成）</Typography.Text>
                )}
              </Descriptions.Item>
              <Descriptions.Item label="索引名称">
                <CopyableId value={managed.index_uid} head={10} tail={8} />
              </Descriptions.Item>
              <Descriptions.Item label="向量模型">{modelSummary(managed)}</Descriptions.Item>
              <Descriptions.Item label="重排序模型">
                {managed.rerank_provider_key || "未启用"}
              </Descriptions.Item>
              <Descriptions.Item label="智能回答 LLM">
                {managed.llm_provider_key || "未启用"}
              </Descriptions.Item>
              <Descriptions.Item label="智能拆分">
                {managed.chunk_llm_provider_key || "未启用"}
              </Descriptions.Item>
            </Descriptions>

            <Card
              className="section-card"
              size="small"
              title="检索、回答与拆分模型"
              style={{ marginBottom: 16 }}
            >
              <Space wrap size={12} align="end" style={{ marginBottom: 12 }}>
                <Space direction="vertical" size={4}>
                  <Typography.Text>主向量模型</Typography.Text>
                  <Select
                    style={{ width: 300 }}
                    showSearch
                    optionFilterProp="label"
                    value={primaryEmbeddingKey}
                    placeholder="未选择时跟随全局默认向量模型"
                    allowClear
                    onChange={(value) => {
                      setPrimaryEmbeddingKey(value || "");
                      const picked = providers.find(
                        (provider) => provider.provider_key === value,
                      );
                      if (picked?.embedding_modality === "multimodal") {
                        setSecondaryEmbeddingKey("");
                      }
                    }}
                    options={embeddingProviders.map((provider) => ({
                      value: provider.provider_key,
                      label: `${provider.provider_key} · ${
                        provider.embedding_modality === "image"
                          ? "图片"
                          : provider.embedding_modality === "multimodal"
                            ? "多模态"
                            : "文字"
                      }${provider.embedding_dim ? ` · ${provider.embedding_dim} 维` : ""}${
                        provider.is_active ? "" : "（已停用）"
                      }`,
                    }))}
                  />
                </Space>
                <Space direction="vertical" size={4}>
                  <Typography.Text>副向量模型</Typography.Text>
                  <Select
                    style={{ width: 300 }}
                    showSearch
                    optionFilterProp="label"
                    value={secondaryEmbeddingKey}
                    placeholder={
                      secondaryAllowed
                        ? "可选：配置另一种模态（文字 ↔ 图片）"
                        : "多模态模型不需要副模型"
                    }
                    disabled={!secondaryAllowed}
                    allowClear
                    onChange={(value) => setSecondaryEmbeddingKey(value || "")}
                    options={secondaryEmbeddingProviders.map((provider) => ({
                      value: provider.provider_key,
                      label: `${provider.provider_key} · ${
                        provider.embedding_modality === "image" ? "图片" : "文字"
                      }${provider.embedding_dim ? ` · ${provider.embedding_dim} 维` : ""}${
                        provider.is_active ? "" : "（已停用）"
                      }`,
                    }))}
                  />
                </Space>
                {canManage ? (
                  <Button
                    type="primary"
                    loading={savingEmbeddings}
                    onClick={() => void saveEmbeddings()}
                  >
                    保存向量模型
                  </Button>
                ) : null}
              </Space>
              <Typography.Paragraph type="secondary" style={{ margin: "0 0 12px", fontSize: 12 }}>
                主向量模型：把文字和图片转成向量，检索时按语义找相关内容；留空跟随全局默认。
                切换向量模型会重建索引。
                <br />
                副向量模型：可选。主模型是文字或图片时，再配一个另一种模态的模型，让文字和图片都能被检索；
                多模态模型图文共用同一向量空间，不需要副模型。
              </Typography.Paragraph>
              <Space wrap size={12} align="end">
                <Space direction="vertical" size={4}>
                  <Typography.Text>重排序模型</Typography.Text>
                  <Select
                    style={{ width: 280 }}
                    value={rerankKey}
                    onChange={(value) => setRerankKey(value)}
                    options={[
                      { value: "", label: "不使用" },
                      ...rerankProviders.map((provider) => ({
                        value: provider.provider_key,
                        label: providerLabel(provider),
                      })),
                    ]}
                  />
                </Space>
                <Space direction="vertical" size={4}>
                  <Typography.Text>智能回答 LLM</Typography.Text>
                  <Select
                    style={{ width: 260 }}
                    value={llmKey}
                    onChange={(value) => setLlmKey(value)}
                    options={[
                      { value: "", label: "不使用" },
                      ...taskProviders.map((provider) => ({
                        value: provider.provider_key,
                        label: providerLabel(provider),
                      })),
                    ]}
                  />
                </Space>
                <Space direction="vertical" size={4}>
                  <Typography.Text>智能拆分</Typography.Text>
                  <Select
                    style={{ width: 260 }}
                    value={chunkLlmKey}
                    onChange={(value) => setChunkLlmKey(value)}
                    options={[
                      { value: "", label: "不使用" },
                      ...chunkTaskProviders.map((provider) => ({
                        value: provider.provider_key,
                        label: providerLabel(provider),
                      })),
                    ]}
                  />
                </Space>
                {canManage ? (
                  <Button type="primary" loading={savingModels} onClick={() => void saveModels()}>
                    保存模型配置
                  </Button>
                ) : null}
              </Space>
              <Typography.Paragraph type="secondary" style={{ margin: "10px 0 0", fontSize: 12 }}>
                重排序模型：对召回的候选片段重新打分排序，让最相关的排在前面。
                <br />
                智能回答：检索完成后先把片段整理成一段回答，再返回给调用方。
                <br />
                智能拆分：规划文件怎么切成片段（按页、按段落、每 N 行表格），配置后才能使用智能拆分器与智能重切。
                <br />
                三项独立配置，按需选择。
                {rerankProviders.length === 0 || taskProviders.length === 0
                  ? " 暂无可用模型时，请先到「模型配置」新增对应类型。"
                  : ""}
              </Typography.Paragraph>
            </Card>

            {reindexing ? (
              <Alert
                type="info"
                showIcon
                style={{ marginBottom: 12 }}
                message="正在重建索引：全部文件会重新切分并向量化，完成前不能上传或删除文件。"
              />
            ) : null}
            {managed.reindex_status === "failed" ? (
              <Alert
                type="error"
                showIcon
                style={{ marginBottom: 12 }}
                message={`上次重建中断：${managed.reindex_error || "原因见下方失败文件"}`}
              />
            ) : null}
            {processingCount > 0 ? (
              <Alert
                type="info"
                showIcon
                style={{ marginBottom: 12 }}
                message={`有 ${processingCount} 个文件正在后台入库，进度会自动刷新，可以关掉抽屉稍后再看。`}
              />
            ) : null}

            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 12,
              }}
            >
              <Typography.Text strong>
                文件（{managed.file_count}）· 片段（{managed.chunk_count}）
              </Typography.Text>
              <Popconfirm
                title="重建索引？"
                description="会重新解析并向量化全部文件；已有智能切片方案会被复用。需要重新规划请用文件行的「智能重切」。"
                onConfirm={() => void reindex()}
                disabled={reindexing}
              >
                {canManage ? (
                  <Button icon={<ReloadOutlined />} loading={reindexing} disabled={reindexing}>
                    重建索引
                  </Button>
                ) : null}
              </Popconfirm>
            </div>
            <Space direction="vertical" size={4} style={{ marginBottom: 10 }}>
              <Tooltip
                title={
                  managed.chunk_llm_provider_key
                    ? undefined
                    : "请先在「检索、回答与拆分模型」中为该知识库配置智能拆分"
                }
              >
                <Checkbox
                  checked={smartChunk}
                  disabled={!managed.chunk_llm_provider_key || reindexing}
                  onChange={(event) => setSmartChunk(event.target.checked)}
                >
                  使用智能拆分器（由 LLM 规划切片）
                </Checkbox>
              </Tooltip>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                默认关闭；勾选后先解析文件结构，再由 LLM 决定按页、按段落或每 N 行表格切片。
              </Typography.Text>
            </Space>
            <Upload.Dragger
              {...uploadProps}
              style={{ marginBottom: 16 }}
            >
              <div className="kb-upload-hint" style={{ width: "100%" }}>
                <p className="ant-upload-drag-icon" style={{ marginBottom: 4 }}>
                  <InboxOutlined />
                </p>
                <p className="ant-upload-text" style={{ marginBottom: 2 }}>
                  点击或拖拽文件到此区域上传（可多选）
                </p>
                <p className="ant-upload-hint" style={{ marginBottom: 0 }}>
                  支持 PDF / DOCX / XLSX / MD / TXT，单文件不超过 30MB；提交后在后台切分并向量化，进度见下表
                </p>
              </div>
            </Upload.Dragger>
            <Table<KbFile>
              rowKey="id"
              size="small"
              loading={filesLoading}
              dataSource={files}
              pagination={{ pageSize: 10, hideOnSinglePage: true }}
              scroll={{ x: 1120 }}
              columns={[
                {
                  title: "文件名",
                  dataIndex: "file_name",
                  width: 220,
                  ellipsis: true,
                  render: (value: string, row) => (
                    <Tooltip title="点击预览文件内容">
                      <Typography.Link
                        ellipsis
                        onClick={(event) => {
                          event.stopPropagation();
                          setPreviewFile(row);
                        }}
                      >
                        {value}
                      </Typography.Link>
                    </Tooltip>
                  ),
                },
                { title: "类型", dataIndex: "ext", width: 70 },
                {
                  title: "大小",
                  dataIndex: "size_bytes",
                  width: 90,
                  render: (value: number) => fileSize(value),
                },
                {
                  title: "状态",
                  dataIndex: "status",
                  width: 190,
                  render: (_, row) => <FileStatusCell file={row} />,
                },
                { title: "切片数", dataIndex: "chunk_count", width: 80 },
                {
                  title: "切片策略",
                  width: 120,
                  render: (_, row) => {
                    if (!row.smart_chunk) return <Tag>固定</Tag>;
                    const strategy = row.chunk_plan?.strategy;
                    const label = strategy ? STRATEGY_LABEL[strategy] ?? strategy : "智能";
                    const fallback = row.chunk_plan?.source === "fallback";
                    return (
                      <Tooltip title={row.plan_error || row.chunk_plan?.reason || undefined}>
                        <Tag color={fallback ? "orange" : "geekblue"}>
                          {fallback ? `${label}（回退）` : label}
                        </Tag>
                      </Tooltip>
                    );
                  },
                },
                {
                  title: "上传时间",
                  dataIndex: "created_at",
                  width: 130,
                  render: (value: string) => formatTime(value, "YYYY-MM-DD HH:mm"),
                },
                {
                  title: "操作",
                  width: 270,
                  render: (_, row) => (
                    <Space split={<Divider type="vertical" />} size={0}>
                      {canManage && row.status === "awaiting_confirmation" ? (
                        <Button
                          type="link"
                          size="small"
                          onClick={() => setConfirmTarget(row)}
                        >
                          处理确认
                        </Button>
                      ) : null}
                      <Button
                        type="link"
                        size="small"
                        disabled={row.status !== "ready"}
                        onClick={() => openChunks(row)}
                      >
                        切片
                      </Button>
                      {canManage && row.status === "failed" ? (
                        <Button type="link" size="small" onClick={() => void retryFile(row)}>
                          重试
                        </Button>
                      ) : null}
                      {canManage ? (
                        <Popconfirm
                          title="重新智能切片？"
                          description="会清空当前切片方案，重新调用 LLM 规划并重新向量化该文件。"
                          onConfirm={() => void rechunkFile(row)}
                          disabled={isInFlight(row) || !managed.chunk_llm_provider_key}
                        >
                          <Tooltip
                            title={
                              !managed.chunk_llm_provider_key
                                ? "请先为该知识库配置智能拆分"
                                : isInFlight(row)
                                  ? "文件正在入库，稍后再试"
                                  : undefined
                            }
                          >
                            <Button
                              type="link"
                              size="small"
                              disabled={isInFlight(row) || !managed.chunk_llm_provider_key}
                            >
                              智能重切
                            </Button>
                          </Tooltip>
                        </Popconfirm>
                      ) : null}
                      {canManage ? (
                        <Popconfirm
                          title="删除该文件？"
                          description="会同时清理已入库的切片与原文件。"
                          onConfirm={() => void removeFile(row)}
                          disabled={isInFlight(row)}
                        >
                          <Tooltip title={isInFlight(row) ? "文件正在入库，稍后再删" : undefined}>
                            <Button type="link" size="small" danger disabled={isInFlight(row)}>
                              删除
                            </Button>
                          </Tooltip>
                        </Popconfirm>
                      ) : null}
                    </Space>
                  ),
                },
              ]}
            />

            <Card
              className="section-card"
              style={{ marginTop: 24 }}
              title="检索设置与召回测试"
              size="small"
            >
              <Space wrap size={12} style={{ marginBottom: 12 }}>
                <Space size={6}>
                  <Typography.Text>返回片段数 Top K</Typography.Text>
                  <InputNumber
                    min={1}
                    max={TOP_K_TEST_MAX}
                    value={topK}
                    onChange={(value) => setTopK(typeof value === "number" ? value : 5)}
                  />
                </Space>
                <Space size={6}>
                  <Tooltip title="0 = 偏关键词匹配，1 = 偏语义向量">
                    <Typography.Text>语义权重</Typography.Text>
                  </Tooltip>
                  <InputNumber
                    min={0}
                    max={1}
                    step={0.05}
                    value={ratio}
                    onChange={(value) => setRatio(typeof value === "number" ? value : 0.7)}
                  />
                </Space>
                {canManage ? (
                  <Button onClick={() => void saveSettings()} loading={savingSettings}>
                    保存为默认
                  </Button>
                ) : null}
              </Space>
              <Typography.Text type="secondary" style={{ fontSize: 12, display: "block" }}>
                Top K 保存为默认时上限 {TOP_K_STORE_MAX} 条，测试召回时可临时放到 {TOP_K_TEST_MAX}{" "}
                条多看候选；默认值同时作用于该知识库自动生成的 MCP 工具。
              </Typography.Text>
              <Divider style={{ margin: "12px 0" }} />
              <Space.Compact style={{ width: "100%" }}>
                <Input
                  placeholder="输入问题，看这个知识库实际召回哪些片段"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  onPressEnter={() => void runSearch()}
                />
                <Button
                  type="primary"
                  icon={<SearchOutlined />}
                  loading={searching}
                  onClick={() => void runSearch()}
                >
                  测试召回
                </Button>
              </Space.Compact>
              {searchResult ? (
                <div style={{ marginTop: 16 }}>
                  {searchResult.index_ready ? null : (
                    <Alert
                      type="warning"
                      showIcon
                      style={{ marginBottom: 12 }}
                      message="该知识库还没有可用索引，上传文件或重建索引完成后再测试。"
                    />
                  )}
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    命中 {searchResult.count} 条 · 用时 {searchResult.took_ms} ms · 本次参数 Top
                    {searchResult.top_k} / 语义 {searchResult.semantic_ratio.toFixed(2)} · 模型{" "}
                    {searchResult.embedding_model || "—"}
                  </Typography.Text>
                  {searchResult.rerank?.configured ? (
                    <Space size={8} wrap style={{ marginTop: 6 }}>
                      <Tag
                        color={
                          searchResult.rerank.degraded
                            ? "orange"
                            : searchResult.rerank.applied
                              ? "purple"
                              : "default"
                        }
                      >
                        {searchResult.rerank.degraded
                          ? "重排降级"
                          : searchResult.rerank.applied
                            ? "已重排"
                            : "未重排"}
                      </Tag>
                      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                        候选 {searchResult.rerank.candidate_count} 条 · 重排{" "}
                        {searchResult.rerank.took_ms} ms · {searchResult.rerank.model || "—"}
                      </Typography.Text>
                      {searchResult.rerank.degraded && searchResult.rerank.error ? (
                        <Typography.Text type="danger" style={{ fontSize: 12 }}>
                          {searchResult.rerank.error}
                        </Typography.Text>
                      ) : null}
                    </Space>
                  ) : (
                    <Typography.Text type="secondary" style={{ display: "block", fontSize: 12, marginTop: 4 }}>
                      未配置重排序模型，直接使用混合检索结果。
                    </Typography.Text>
                  )}
                  {searchResult.llm_model ? (
                    <Alert
                      showIcon
                      style={{ marginTop: 12 }}
                      type={
                        searchResult.answer_missing || searchResult.answer_fallback
                          ? "warning"
                          : "success"
                      }
                      message={
                        searchResult.answer_missing
                          ? "知识库缺少相关信息"
                          : searchResult.answer_fallback
                            ? "LLM 总结失败，已回退为原始片段"
                            : `LLM 回答 · ${searchResult.llm_model}`
                      }
                      description={
                        searchResult.answer ? (
                          <Typography.Paragraph
                            style={{ whiteSpace: "pre-wrap", marginBottom: 0 }}
                          >
                            {searchResult.answer}
                          </Typography.Paragraph>
                        ) : searchResult.answer_error ? (
                          <Typography.Text type="secondary">
                            {searchResult.answer_error}
                          </Typography.Text>
                        ) : undefined
                      }
                    />
                  ) : (
                    <Typography.Text type="secondary" style={{ display: "block", fontSize: 12, marginTop: 6 }}>
                      未配置智能回答 LLM，直接返回检索片段。
                    </Typography.Text>
                  )}
                  {searchResult.count === 0 ? (
                    <Empty
                      image={Empty.PRESENTED_IMAGE_SIMPLE}
                      description="没有命中，可换关键词或调高语义权重再试"
                      style={{ margin: "16px 0" }}
                    />
                  ) : (
                    <List
                      size="small"
                      style={{ marginTop: 8 }}
                      dataSource={searchResult.items}
                      renderItem={(hit) => (
                        <List.Item
                          actions={[
                            <Button
                              key="chunks"
                              type="link"
                              size="small"
                              onClick={() => openChunksByFileId(hit.file_id)}
                            >
                              查看切片
                            </Button>,
                          ]}
                        >
                          <List.Item.Meta
                            title={
                              <Space size={8} wrap>
                                <Tooltip title="最终排序分">
                                  <Tag color="blue">{hit.score.toFixed(3)}</Tag>
                                </Tooltip>
                                {hit.rerank_score != null ? (
                                  <Tooltip
                                    title={`原始检索分 ${(hit.retrieval_score ?? hit.score).toFixed(3)}，原始第 ${hit.original_rank} 名`}
                                  >
                                    <Tag color="purple">
                                      重排 {hit.original_rank}→{hit.rank}
                                    </Tag>
                                  </Tooltip>
                                ) : (
                                  <Tooltip title="Meilisearch 混合排序相对分，不代表相似度">
                                    <Tag>检索 {(hit.retrieval_score ?? hit.score).toFixed(3)}</Tag>
                                  </Tooltip>
                                )}
                                {hit.modality === "image" ? (
                                  <Tag color="orange">图片</Tag>
                                ) : null}
                                <Typography.Text strong>
                                  {hit.file_name}
                                  {hit.modality === "image"
                                    ? hit.page
                                      ? ` 第${hit.page}页`
                                      : ` 第${hit.chunk_index + 1}张`
                                    : ` #${hit.chunk_index}`}
                                </Typography.Text>
                              </Space>
                            }
                            description={
                              <Space direction="vertical" size={6} style={{ width: "100%" }}>
                                {hit.modality === "image" && hit.image_url ? (
                                  <Image
                                    src={hit.image_url}
                                    width={140}
                                    style={{ borderRadius: 6 }}
                                  />
                                ) : null}
                                <Typography.Paragraph
                                  style={{ whiteSpace: "pre-wrap", marginBottom: 0, fontSize: 12 }}
                                  ellipsis={{ rows: 3, expandable: true, symbol: "展开" }}
                                >
                                  {hit.content}
                                </Typography.Paragraph>
                              </Space>
                            }
                          />
                        </List.Item>
                      )}
                    />
                  )}
                </div>
              ) : null}
            </Card>
          </>
        ) : null}
      </Drawer>

      <KbFilePreviewModal
        kbId={managed?.id || ""}
        file={previewFile}
        onClose={() => setPreviewFile(null)}
      />

      <Modal
        open={chunkFile != null}
        width={860}
        footer={null}
        title={chunkFile ? `切片预览：${chunkFile.file_name}` : "切片预览"}
        onCancel={() => setChunkFile(null)}
      >
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          共 {chunkTotal} 个切片，按切片序号排列
        </Typography.Text>
        <List
          size="small"
          loading={chunkLoading}
          style={{ marginTop: 8 }}
          dataSource={chunks}
          pagination={{
            current: chunkPage,
            pageSize: CHUNK_PAGE_SIZE,
            total: chunkTotal,
            showSizeChanger: false,
            onChange: (page) => {
              if (chunkFile) void loadChunks(chunkFile, page);
            },
          }}
          renderItem={(item) => (
            <List.Item key={item.chunk_index}>
              <div style={{ width: "100%" }}>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  #{item.chunk_index}
                </Typography.Text>
                <Typography.Paragraph
                  style={{ whiteSpace: "pre-wrap", marginBottom: 0, fontSize: 12 }}
                  ellipsis={{ rows: 4, expandable: true, symbol: "展开" }}
                >
                  {item.modality === "image" && item.image_url ? (
                    <Image
                      src={item.image_url}
                      width={140}
                      style={{ borderRadius: 6, marginTop: 6 }}
                    />
                  ) : null}
                  {item.content}
                </Typography.Paragraph>
              </div>
            </List.Item>
          )}
        />
      </Modal>

      <Modal
        open={confirmTarget !== null}
        title={confirmTarget ? `解析确认：${confirmTarget.file_name}` : "解析确认"}
        onCancel={() => setConfirmTarget(null)}
        footer={
          <Space wrap>
            <Button onClick={() => setConfirmTarget(null)}>去配置模型</Button>
            {(confirmTarget?.parse_stats?.can_discard || []).includes("images") ? (
              <Button
                danger
                loading={confirmSaving}
                onClick={() => void confirmModality(["images"])}
              >
                丢弃图片继续
              </Button>
            ) : null}
            {(confirmTarget?.parse_stats?.can_discard || []).includes("text") ? (
              <Button
                danger
                loading={confirmSaving}
                onClick={() => void confirmModality(["text"])}
              >
                丢弃文字继续
              </Button>
            ) : null}
          </Space>
        }
        width={560}
      >
        {(() => {
          const stats = confirmTarget?.parse_stats;
          const missing = stats?.missing || [];
          const missingText = missing
            .map((item) => (item === "images" ? "图片" : "文字"))
            .join("、");
          return (
            <Space direction="vertical" size={12} style={{ width: "100%" }}>
              <Alert
                type="info"
                showIcon
                message={`检测到 ${stats?.text_chunks || 0} 段文字、${stats?.images || 0} 张图片`}
                description={
                  stats?.skipped_images
                    ? `另有 ${stats.skipped_images} 张图片因过小、重复或格式不支持被跳过。`
                    : undefined
                }
              />
              <Alert
                type="warning"
                showIcon
                message={
                  missing.length
                    ? `当前知识库没有可编码${missingText}的向量模型`
                    : "模态检查未通过"
                }
                description={
                  (stats?.can_discard || []).length
                    ? `继续解析将丢弃${missingText}信息；也可以先去「模型配置」补齐模型，再回来点「重试」。`
                    : "当前内容丢弃后没有可入库的部分，请先配置对应向量模型，再回来点「重试」。"
                }
              />
            </Space>
          );
        })()}
      </Modal>
    </div>
  );
}
