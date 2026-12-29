import { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Button,
  Card,
  Col,
  Collapse,
  Descriptions,
  Empty,
  Input,
  Row,
  Space,
  Spin,
  Table,
  Tag,
  Typography,
  message,
} from "antd";
import { ReloadOutlined } from "@ant-design/icons";
import { api, getErrorMessage } from "../api";
import type { ApiDocsBundle, ApiOperation, ApiWebSocketOperation } from "../api/types";
import { PageHeader } from "../components/PageHeader";
import {
  curlExample,
  displayBase,
  errorResponses,
  jsonText,
  openapiOperation,
  paramRows,
  requestBodySchema,
  responseSchema,
  sampleFromSchema,
  schemaRows,
  type ParamRow,
  type SchemaRow,
} from "../components/apiDocMeta";

function methodClass(method: string): string {
  return `api-docs-method is-${method.toLowerCase()}`;
}

function NavItem({
  op,
  active,
  onSelect,
}: {
  op: ApiOperation;
  active: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      className={`api-docs-nav-item${active ? " is-active" : ""}`}
      onClick={onSelect}
      title={`${op.method} ${op.path}`}
    >
      <span className={methodClass(op.method)}>{op.method}</span>
      <span className="api-docs-nav-label">{op.summary || op.operationId}</span>
    </button>
  );
}

function JsonBlock({ value }: { value: unknown }) {
  return <pre className="code-block">{jsonText(value)}</pre>;
}

function SchemaTable({ rows }: { rows: SchemaRow[] }) {
  return (
    <Table<SchemaRow>
      rowKey="name"
      size="small"
      pagination={false}
      dataSource={rows}
      columns={[
        {
          title: "字段",
          dataIndex: "name",
          width: 220,
          render: (value: string) => <span className="mono">{value}</span>,
        },
        { title: "类型", dataIndex: "type", width: 150 },
        {
          title: "必填",
          dataIndex: "required",
          width: 70,
          render: (value: boolean) =>
            value ? <Tag color="red">是</Tag> : <Tag>否</Tag>,
        },
        { title: "说明", dataIndex: "description" },
        { title: "示例", dataIndex: "example", width: 200 },
      ]}
    />
  );
}

function OperationDetail({ bundle, op }: { bundle: ApiDocsBundle; op: ApiOperation }) {
  const operation = openapiOperation(bundle, op);
  const params = paramRows(bundle, operation);
  const bodySchema = requestBodySchema(operation);
  const bodyRows = bodySchema ? schemaRows(bundle.openapi, bodySchema) : [];
  const response = responseSchema(operation);
  const responseRows = response ? schemaRows(bundle.openapi, response) : [];
  const errors = errorResponses(operation);
  const curl = curlExample(bundle, op, operation);
  const isBearer = op.authScheme === "bearer";
  const isPublic = op.authScheme === "none";

  return (
    <Card className="section-card">
      <div className="api-op-head">
        <span className={methodClass(op.method)}>{op.method}</span>
        <Typography.Text className="mono" copyable={{ text: op.path }}>
          {op.path}
        </Typography.Text>
        <Typography.Text strong>{op.summary}</Typography.Text>
      </div>
      {op.description ? (
        <Typography.Paragraph type="secondary" style={{ marginTop: 12, marginBottom: 12 }}>
          {op.description}
        </Typography.Paragraph>
      ) : null}

      <Descriptions
        size="small"
        column={{ xs: 1, sm: 2, lg: 3 }}
        style={{ marginBottom: 12 }}
      >
        <Descriptions.Item label="鉴权">
          {isPublic ? (
            <Tag>无需 API Key</Tag>
          ) : isBearer ? (
            <Typography.Text code>Authorization: Bearer &lt;API Key&gt;</Typography.Text>
          ) : (
            <Typography.Text code>X-API-Key</Typography.Text>
          )}
        </Descriptions.Item>
        <Descriptions.Item label="需要 Agent">
          {op.requiresAgent ? <Tag color="blue">是</Tag> : <Tag>否</Tag>}
        </Descriptions.Item>
        <Descriptions.Item label="需要角色（场景）">
          {op.requiresRole ? <Tag color="blue">是</Tag> : <Tag>否</Tag>}
        </Descriptions.Item>
        <Descriptions.Item label="协议">
          {op.streaming ? <Tag color="purple">SSE</Tag> : <Tag>JSON</Tag>}
        </Descriptions.Item>
        <Descriptions.Item label="operationId">
          <span className="mono">{op.operationId}</span>
        </Descriptions.Item>
      </Descriptions>

      <Typography.Title level={5}>调用示例</Typography.Title>
      <Typography.Text copyable={{ text: curl }} type="secondary">
        复制 curl
      </Typography.Text>
      <pre className="code-block">{curl}</pre>

      {params.length ? (
        <>
          <Typography.Title level={5}>路径 / 查询参数</Typography.Title>
          <Table<ParamRow>
            rowKey={(row) => `${row.location}:${row.name}`}
            size="small"
            pagination={false}
            dataSource={params}
            columns={[
              {
                title: "参数",
                dataIndex: "name",
                width: 180,
                render: (value: string) => <span className="mono">{value}</span>,
              },
              { title: "位置", dataIndex: "location", width: 80 },
              { title: "类型", dataIndex: "type", width: 120 },
              {
                title: "必填",
                dataIndex: "required",
                width: 70,
                render: (value: boolean) =>
                  value ? <Tag color="red">是</Tag> : <Tag>否</Tag>,
              },
              { title: "说明", dataIndex: "description" },
              { title: "示例", dataIndex: "example", width: 150 },
            ]}
          />
        </>
      ) : null}

      {bodyRows.length ? (
        <>
          <Typography.Title level={5}>请求体字段</Typography.Title>
          <SchemaTable rows={bodyRows} />
          <Typography.Title level={5} style={{ marginTop: 14 }}>
            请求体示例
          </Typography.Title>
          <JsonBlock value={sampleFromSchema(bundle.openapi, bodySchema)} />
        </>
      ) : null}

      {op.streaming && op.sseEvents.length ? (
        <>
          <Typography.Title level={5}>SSE 事件</Typography.Title>
          <Table
            rowKey="event"
            size="small"
            pagination={false}
            dataSource={op.sseEvents}
            columns={[
              {
                title: "event",
                dataIndex: "event",
                width: 140,
                render: (value: string) => <Tag color="purple">{value}</Tag>,
              },
              { title: "说明", dataIndex: "description" },
              {
                title: "data 示例",
                dataIndex: "data",
                render: (value: unknown) =>
                  value ? (
                    <pre className="code-block" style={{ margin: 0, maxHeight: 220 }}>
                      {jsonText(value)}
                    </pre>
                  ) : (
                    "-"
                  ),
              },
            ]}
          />
        </>
      ) : responseRows.length ? (
        <>
          <Typography.Title level={5}>响应字段</Typography.Title>
          <SchemaTable rows={responseRows} />
          <Typography.Title level={5} style={{ marginTop: 14 }}>
            响应示例
          </Typography.Title>
          <JsonBlock value={sampleFromSchema(bundle.openapi, response)} />
        </>
      ) : null}

      {errors.length ? (
        <>
          <Typography.Title level={5}>错误码</Typography.Title>
          <Table
            rowKey="status"
            size="small"
            pagination={false}
            dataSource={errors}
            columns={[
              {
                title: "HTTP",
                dataIndex: "status",
                width: 90,
                render: (value: string) => <Tag color="red">{value}</Tag>,
              },
              { title: "说明", dataIndex: "description" },
            ]}
          />
        </>
      ) : null}

      <Collapse
        ghost
        size="small"
        style={{ marginTop: 12 }}
        items={[
          {
            key: "raw",
            label: (
              <Typography.Text type="secondary">查看原始 OpenAPI 定义</Typography.Text>
            ),
            children: <JsonBlock value={operation} />,
          },
        ]}
      />
    </Card>
  );
}

function WebSocketDetail({ ws }: { ws: ApiWebSocketOperation }) {
  return (
    <Card className="section-card">
      <div className="api-op-head">
        <span className={methodClass("WS")}>WS</span>
        <Typography.Text className="mono" copyable={{ text: ws.path }}>
          {ws.path}
        </Typography.Text>
        <Typography.Text strong>{ws.summary}</Typography.Text>
      </div>
      {ws.description ? (
        <Typography.Paragraph type="secondary" style={{ marginTop: 12, marginBottom: 12 }}>
          {ws.description}
        </Typography.Paragraph>
      ) : null}
      <Descriptions
        size="small"
        column={{ xs: 1, sm: 2, lg: 3 }}
        style={{ marginBottom: 12 }}
      >
        <Descriptions.Item label="鉴权">
          <Typography.Text code>X-API-Key</Typography.Text>
        </Descriptions.Item>
        <Descriptions.Item label="需要 Agent">
          {ws.requiresAgent ? <Tag color="blue">是</Tag> : <Tag>否</Tag>}
        </Descriptions.Item>
        <Descriptions.Item label="需要角色（场景）">
          {ws.requiresRole ? <Tag color="blue">是</Tag> : <Tag>否</Tag>}
        </Descriptions.Item>
        <Descriptions.Item label="协议">
          <Tag color="purple">WebSocket</Tag>
        </Descriptions.Item>
        <Descriptions.Item label="operationId">
          <span className="mono">{ws.operationId}</span>
        </Descriptions.Item>
      </Descriptions>

      <Typography.Title level={5}>握手</Typography.Title>
      <JsonBlock value={ws.handshake} />
      <Typography.Title level={5}>客户端帧</Typography.Title>
      <JsonBlock value={ws.clientFrame} />

      <Typography.Title level={5}>服务端事件</Typography.Title>
      <Table
        rowKey="event"
        size="small"
        pagination={false}
        dataSource={ws.serverEvents}
        columns={[
          {
            title: "event",
            dataIndex: "event",
            width: 120,
            render: (value: string) => <Tag color="purple">{value}</Tag>,
          },
          { title: "说明", dataIndex: "description" },
          {
            title: "data 示例",
            dataIndex: "data",
            render: (value: unknown) => (value ? <span className="mono">{jsonText(value)}</span> : "-"),
          },
        ]}
      />

      <Typography.Title level={5}>关闭码</Typography.Title>
      <Table
        rowKey="code"
        size="small"
        pagination={false}
        dataSource={ws.closeCodes}
        columns={[
          { title: "code", dataIndex: "code", width: 90 },
          { title: "原因", dataIndex: "reason" },
        ]}
      />
    </Card>
  );
}

export function ApiDocsPage() {
  const [bundle, setBundle] = useState<ApiDocsBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [keyword, setKeyword] = useState("");
  const [activeId, setActiveId] = useState("");
  const [openGroups, setOpenGroups] = useState<string[]>([]);
  const detailRef = useRef<HTMLDivElement>(null);

  const load = async () => {
    setLoading(true);
    try {
      const result = await api.apiDocs.get();
      setBundle(result);
      const first = result.operations[0] || result.relayOperations[0];
      if (!activeId && first) {
        setActiveId(first.operationId);
      }
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const allOperations = useMemo(
    () => [...(bundle?.operations || []), ...(bundle?.relayOperations || [])],
    [bundle],
  );

  const groups = useMemo(() => {
    const filtered = allOperations.filter(
      (op) =>
        !keyword ||
        op.summary.includes(keyword) ||
        op.path.includes(keyword) ||
        op.operationId.includes(keyword),
    );
    const map = new Map<string, ApiOperation[]>();
    for (const op of filtered) {
      const tag = op.tags[0] || "其他";
      map.set(tag, [...(map.get(tag) || []), op]);
    }
    return [...map.entries()];
  }, [allOperations, keyword]);

  // Keep every group expanded so search results are never hidden behind a
  // collapsed section.
  useEffect(() => {
    setOpenGroups(groups.map(([tag]) => tag));
  }, [groups]);

  const active =
    allOperations.find((op) => op.operationId === activeId) ||
    groups[0]?.[1][0] ||
    null;

  const activeWs =
    active?.method === "WS"
      ? bundle?.websockets.find((ws) => ws.operationId === active.operationId)
      : undefined;

  const selectOperation = (operationId: string) => {
    setActiveId(operationId);
    requestAnimationFrame(() => {
      const node = detailRef.current;
      if (!node) return;
      const { top } = node.getBoundingClientRect();
      if (top < 88 || top > window.innerHeight - 160) {
        node.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });
  };

  return (
    <div>
      <PageHeader
        title="API 文档"
        subtitle="对外接口文档由后端实时扫描 /open/v1 与 /v1 路由生成，新增、删除或修改接口后刷新即可看到变化"
        extra={
          <Button icon={<ReloadOutlined />} onClick={() => void load()} loading={loading}>
            刷新
          </Button>
        }
      />

      {loading && !bundle ? (
        <div style={{ minHeight: 320, display: "grid", placeItems: "center" }}>
          <Spin />
        </div>
      ) : !bundle ? (
        <Empty description="暂时无法加载 API 文档" />
      ) : (
        <>
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 18 }}
            message={`Base URL：${displayBase(bundle)}`}
            description={
              <Space direction="vertical" size={2}>
                <span>
                  对话 / 查询接口（/open/v1）：<Typography.Text code>X-API-Key: oh_xxx</Typography.Text>
                </span>
                <span>
                  模型转发接口（/v1）：<Typography.Text code>Authorization: Bearer oh_xxx</Typography.Text>
                  （兼容 <Typography.Text code>x-api-key</Typography.Text>）
                </span>
                <span>
                  WebSocket 鉴权：<Typography.Text code>X-API-Key</Typography.Text> Header，
                  或 <Typography.Text code>?apiKey=oh_xxx</Typography.Text> 兜底
                </span>
                <span>错误格式：HTTP 状态码 + {"{\"detail\": \"...\"}"}</span>
              </Space>
            }
          />

          <Row gutter={[18, 18]}>
            <Col xs={24} lg={7} xl={6}>
              <Card className="section-card api-docs-nav" styles={{ body: { padding: 12 } }}>
                <Input.Search
                  allowClear
                  placeholder="搜索接口"
                  value={keyword}
                  onChange={(event) => setKeyword(event.target.value)}
                  style={{ marginBottom: 10 }}
                />
                {groups.length ? (
                  <Collapse
                    ghost
                    size="small"
                    activeKey={openGroups}
                    onChange={(keys) =>
                      setOpenGroups(Array.isArray(keys) ? keys.map(String) : [String(keys)])
                    }
                    items={groups.map(([tag, ops]) => ({
                      key: tag,
                      label: (
                        <span className="api-docs-group-label">
                          <span>{tag}</span>
                          <span className="api-docs-group-count">{ops.length}</span>
                        </span>
                      ),
                      children: (
                        <div className="api-docs-nav-group">
                          {ops.map((op) => (
                            <NavItem
                              key={op.operationId}
                              op={op}
                              active={op.operationId === active?.operationId}
                              onSelect={() => selectOperation(op.operationId)}
                            />
                          ))}
                        </div>
                      ),
                    }))}
                  />
                ) : (
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    没有匹配的接口
                  </Typography.Text>
                )}
              </Card>
            </Col>
            <Col xs={24} lg={17} xl={18}>
              <div ref={detailRef} className="api-docs-detail">
                {active ? (
                  activeWs ? (
                    <WebSocketDetail ws={activeWs} />
                  ) : (
                    <OperationDetail bundle={bundle} op={active} />
                  )
                ) : (
                  <Empty description="没有匹配的接口" />
                )}
              </div>
            </Col>
          </Row>

          <Typography.Text type="secondary" style={{ display: "block", marginTop: 12, fontSize: 12 }}>
            生成时间：{bundle.generatedAt} · 共 {bundle.operations.length} 个接口
          </Typography.Text>
        </>
      )}
    </div>
  );
}