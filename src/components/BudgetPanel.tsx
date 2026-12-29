import { useEffect, useState } from "react";
import {
  Button,
  Card,
  Divider,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Progress,
  Radio,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Typography,
  message,
} from "antd";
import { PlusOutlined } from "@ant-design/icons";
import { api, getErrorMessage } from "../api";
import { useAuth } from "../auth/AuthContext";
import { P } from "../auth/permissions";
import type { Budget, BudgetPayload, BudgetStatus } from "../api/types";
import { CopyableId } from "./CopyableId";
import { formatBudgetAmount } from "../utils/format";

const SCOPE_LABEL: Record<string, string> = {
  global: "全局",
  agent: "Agent",
  scenario: "场景",
  relay: "模型转发",
};

const PERIOD_LABEL: Record<string, string> = { day: "按日", month: "按月" };

const TOKEN_UNIT_VALUE: Record<string, number> = { k: 1_000, M: 1_000_000 };
// Token 预算最小监控粒度 1k。
const MIN_LIMIT_TOKENS = 1_000;

type BudgetKind = "agent" | "relay";
type Metric = "amount" | "tokens";

interface BudgetPanelProps {
  kind: BudgetKind;
  agents?: { id: string; name: string }[];
  scenarios?: { id: string; name: string }[];
  refreshKey?: number;
}

export function BudgetPanel({ kind, agents = [], scenarios = [], refreshKey = 0 }: BudgetPanelProps) {
  const { can, isSuperuser } = useAuth();
  const canManage = can(P.USAGE_MANAGE);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [statusMap, setStatusMap] = useState<Record<number, BudgetStatus>>({});
  const [budgetOpen, setBudgetOpen] = useState(false);
  const [editingBudget, setEditingBudget] = useState<Budget | null>(null);
  const [budgetSaving, setBudgetSaving] = useState(false);
  const [testingId, setTestingId] = useState<number | null>(null);
  const [budgetForm] = Form.useForm();
  const budgetScope = Form.useWatch("scope", budgetForm) as string | undefined;
  const budgetMetric = (Form.useWatch("metric", budgetForm) as Metric | undefined) ?? "amount";
  const tokenUnit = (Form.useWatch("token_unit", budgetForm) as string | undefined) ?? "k";
  const isRelay = kind === "relay";

  const loadBudgets = async () => {
    try {
      const [listResult, statusResult] = await Promise.all([
        api.usage.budgets.list(kind),
        api.usage.budgets.status(kind),
      ]);
      setBudgets(listResult.items);
      setStatusMap(
        Object.fromEntries(statusResult.items.map((item) => [item.budget_id, item])),
      );
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  useEffect(() => {
    void loadBudgets();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, refreshKey]);

  const openBudget = (budget: Budget | null) => {
    setEditingBudget(budget);
    setBudgetOpen(true);
    budgetForm.resetFields();
    if (budget) {
      const isTokens = budget.metric === "tokens";
      const tokenUnit = budget.limit_tokens % 1_000_000 === 0 ? "M" : "k";
      budgetForm.setFieldsValue({
        scope: budget.scope,
        agent_id: budget.agent_id || undefined,
        scenario_id: budget.scenario_id || undefined,
        period: budget.period,
        metric: budget.metric,
        limit: isTokens ? undefined : budget.limit,
        token_amount: isTokens
          ? budget.limit_tokens / TOKEN_UNIT_VALUE[tokenUnit]
          : undefined,
        token_unit: tokenUnit,
        notify_emails: budget.notify_emails,
        is_active: budget.is_active,
      });
    } else {
      budgetForm.setFieldsValue({
        scope: isRelay ? "relay" : isSuperuser ? "global" : "agent",
        period: "day",
        metric: "amount",
        limit: 1,
        token_amount: 100,
        token_unit: "k",
        is_active: true,
      });
    }
  };

  const submitBudget = async () => {
    const values = await budgetForm.validateFields();
    const scope = values.scope as BudgetPayload["scope"];
    if (scope === "agent" && !values.agent_id) {
      message.error("请选择 Agent");
      return;
    }
    if (scope === "scenario" && !values.scenario_id) {
      message.error("请选择场景");
      return;
    }
    const metric: Metric = values.metric === "tokens" ? "tokens" : "amount";
    const payload: BudgetPayload = {
      scope,
      period: values.period,
      metric,
      notify_emails: String(values.notify_emails || ""),
      is_active: Boolean(values.is_active),
      agent_id: scope === "agent" ? values.agent_id : "",
      scenario_id: scope === "scenario" ? values.scenario_id : "",
    };
    if (metric === "tokens") {
      const unit = String(values.token_unit || "k");
      const limitTokens = Math.round(
        Number(values.token_amount) * (TOKEN_UNIT_VALUE[unit] ?? 1_000),
      );
      if (limitTokens < MIN_LIMIT_TOKENS) {
        message.error("Token 预算最小为 1k");
        return;
      }
      payload.limit_tokens = limitTokens;
    } else {
      payload.limit = Number(values.limit);
    }
    setBudgetSaving(true);
    try {
      if (editingBudget) {
        await api.usage.budgets.update(editingBudget.id, payload);
      } else {
        await api.usage.budgets.create(payload);
      }
      message.success("预算已保存");
      setBudgetOpen(false);
      await loadBudgets();
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setBudgetSaving(false);
    }
  };

  const removeBudget = async (id: number) => {
    try {
      await api.usage.budgets.remove(id);
      message.success("已删除");
      await loadBudgets();
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const sendTestEmail = async (id: number) => {
    if (testingId !== null) return;
    setTestingId(id);
    try {
      await api.usage.budgets.testEmail(id);
      message.success("SMTP 已受理，请查收；退信会回到发件邮箱");
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setTestingId(null);
    }
  };

  return (
    <>
      <Card
        className="section-card"
        title={isRelay ? "转发预算管理" : "预算管理"}
        extra={
          canManage ? (
            <Button type="primary" size="small" icon={<PlusOutlined />} onClick={() => openBudget(null)}>
              新增预算
            </Button>
          ) : null
        }
      >
        <Table<Budget>
          rowKey="id"
          size="middle"
          dataSource={budgets}
          pagination={false}
          scroll={{ x: 900 }}
          locale={{
            emptyText: isRelay
              ? "还没有转发预算；新增后达到上限会站内标红并按配置发邮件"
              : "还没有预算；新增后达到上限会站内标红并按配置发邮件",
          }}
          columns={[
            {
              title: "范围",
              width: 180,
              render: (_, row) => (
                <div>
                  <Tag color={row.scope === "relay" ? "purple" : "blue"}>
                    {SCOPE_LABEL[row.scope] || row.scope}
                  </Tag>
                  {row.scope === "agent" ? (
                    <div className="cell-sub">
                      <CopyableId value={row.agent_id} />
                    </div>
                  ) : null}
                  {row.scope === "scenario" ? (
                    <div className="cell-sub">
                      <CopyableId value={row.scenario_id} />
                    </div>
                  ) : null}
                </div>
              ),
            },
            {
              title: "周期",
              dataIndex: "period",
              width: 80,
              render: (value: string) => PERIOD_LABEL[value] || value,
            },
            {
              title: "本期用量",
              width: 260,
              render: (_, row) => {
                const status = statusMap[row.id];
                if (!status) return <Typography.Text type="secondary">-</Typography.Text>;
                return (
                  <div>
                    <Progress
                      percent={Math.min(100, Math.round(status.ratio * 1000) / 10)}
                      status={status.threshold_reached ? "exception" : "normal"}
                      size="small"
                    />
                    <div className="cell-sub">
                      {formatBudgetAmount(status.metric, status.used)} /{" "}
                      {formatBudgetAmount(status.metric, status.limit)} · {status.period_key}
                    </div>
                  </div>
                );
              },
            },
            {
              title: "上限",
              dataIndex: "limit",
              width: 110,
              render: (value: number, row) => formatBudgetAmount(row.metric, value),
            },
            {
              title: "邮件",
              dataIndex: "notify_emails",
              width: 200,
              ellipsis: true,
              render: (value: string) =>
                value || <Typography.Text type="secondary">仅站内</Typography.Text>,
            },
            {
              title: "状态",
              width: 150,
              render: (_, row) => {
                const status = statusMap[row.id];
                return (
                  <Space size={2} wrap>
                    {row.is_active ? <Tag color="success">启用</Tag> : <Tag>停用</Tag>}
                    {status?.threshold_reached ? <Tag color="red">超限</Tag> : null}
                    {status?.alerted ? <Tag color="orange">已告警</Tag> : null}
                  </Space>
                );
              },
            },
            {
              title: "操作",
              width: 220,
              render: (_, row) =>
                canManage ? (
                  <Space split={<Divider type="vertical" />} size={0}>
                    <Button type="link" size="small" onClick={() => openBudget(row)}>
                      编辑
                    </Button>
                    <Button
                      type="link"
                      size="small"
                      loading={testingId === row.id}
                      disabled={testingId !== null && testingId !== row.id}
                      onClick={() => void sendTestEmail(row.id)}
                    >
                      测试发信
                    </Button>
                    <Popconfirm title="删除该预算？" onConfirm={() => void removeBudget(row.id)}>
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
        open={budgetOpen}
        title={editingBudget ? "编辑预算" : "新增预算"}
        onCancel={() => setBudgetOpen(false)}
        onOk={() => void submitBudget()}
        confirmLoading={budgetSaving}
        width={560}
        destroyOnHidden
      >
        <Form form={budgetForm} layout="vertical">
          {isRelay ? (
            <Form.Item name="scope" hidden>
              <Input />
            </Form.Item>
          ) : (
            <Form.Item name="scope" label="预算范围" rules={[{ required: true }]}>
              <Select
                options={[
                  ...(isSuperuser ? [{ value: "global", label: "全局" }] : []),
                  { value: "agent", label: "按 Agent" },
                  { value: "scenario", label: "按场景" },
                ]}
              />
            </Form.Item>
          )}
          {budgetScope === "agent" ? (
            <Form.Item name="agent_id" label="Agent" rules={[{ required: true, message: "请选择 Agent" }]}>
              <Select
                placeholder="选择 Agent"
                options={agents.map((agent) => ({ value: agent.id, label: agent.name }))}
              />
            </Form.Item>
          ) : null}
          {budgetScope === "scenario" ? (
            <Form.Item name="scenario_id" label="场景" rules={[{ required: true, message: "请选择场景" }]}>
              <Select
                placeholder="选择场景"
                options={scenarios.map((scenario) => ({
                  value: scenario.id,
                  label: scenario.name,
                }))}
              />
            </Form.Item>
          ) : null}
          <Form.Item name="period" label="统计周期" rules={[{ required: true }]}>
            <Select
              options={[
                { value: "day", label: "按日" },
                { value: "month", label: "按月" },
              ]}
            />
          </Form.Item>
          <Form.Item name="metric" label="计量单位" initialValue="amount">
            <Radio.Group
              optionType="button"
              buttonStyle="solid"
              options={[
                { value: "amount", label: "金额" },
                { value: "tokens", label: "Token" },
              ]}
            />
          </Form.Item>
          {budgetMetric === "tokens" ? (
            <Form.Item label="预算上限" required>
              <Space.Compact style={{ width: "100%" }}>
                <Form.Item
                  name="token_amount"
                  noStyle
                  rules={[{ required: true, message: "请输入 Token 预算上限" }]}
                >
                  <InputNumber
                    min={tokenUnit === "M" ? 0.001 : 1}
                    step={tokenUnit === "M" ? 0.1 : 1}
                    style={{ width: "100%" }}
                  />
                </Form.Item>
                <Form.Item name="token_unit" noStyle initialValue="k">
                  <Select
                    style={{ width: 80 }}
                    options={[
                      { value: "k", label: "k" },
                      { value: "M", label: "M" },
                    ]}
                  />
                </Form.Item>
              </Space.Compact>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                Token 预算最小监控 1k
              </Typography.Text>
            </Form.Item>
          ) : (
            <Form.Item
              name="limit"
              label="预算上限（元）"
              rules={[{ required: true, message: "请输入预算上限" }]}
            >
              <InputNumber min={0.000001} max={100000} step={0.01} style={{ width: "100%" }} addonAfter="CNY" />
            </Form.Item>
          )}
          <Form.Item name="notify_emails" label="告警邮箱（逗号分隔，可留空只站内标红）">
            <Input placeholder="ops@example.com" />
          </Form.Item>
          <Form.Item name="is_active" label="启用" valuePropName="checked">
            <Switch />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}