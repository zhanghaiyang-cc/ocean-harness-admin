import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Button,
  Card,
  Col,
  Row,
  Select,
  Space,
  Tag,
  Typography,
  message,
} from "antd";
import { ArrowLeftOutlined, MessageOutlined, ProfileOutlined } from "@ant-design/icons";
import { useNavigate, useParams } from "react-router-dom";
import { api, getErrorMessage } from "../api";
import type { Binding, Scenario, SlotInfo, ToolInfo } from "../api/types";
import { PageHeader } from "../components/PageHeader";
import { CopyableId } from "../components/CopyableId";
import { BuiltinStageCard } from "../components/BuiltinStageCard";
import { SlotIndex } from "../components/SlotIndex";
import { useAuth } from "../auth/AuthContext";
import { P } from "../auth/permissions";

export function ScenarioAssemblePage() {
  const { scenarioId = "" } = useParams();
  const navigate = useNavigate();
  const { can } = useAuth();
  const canManage = can(P.AGENT_MANAGE) && can(P.MCP_VIEW);
  const canDebug = can(P.CHAT_DEBUG);
  const [scenario, setScenario] = useState<Scenario | null>(null);
  const [bindings, setBindings] = useState<Binding[]>([]);
  const [slots, setSlots] = useState<SlotInfo[]>([]);
  const [tools, setTools] = useState<ToolInfo[]>([]);
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [savingSlot, setSavingSlot] = useState("");
  const [loading, setLoading] = useState(true);

  const load = async () => {
    if (!scenarioId) return;
    setLoading(true);
    try {
      const [scenarioData, bindingData, catalog] = await Promise.all([
        api.scenarios.get(scenarioId),
        api.tools.listBindings(scenarioId),
        api.tools.catalog(),
      ]);
      setScenario(scenarioData);
      setBindings(bindingData.items);
      setSlots(catalog.slots);
      setTools(catalog.items);
      const current: Record<string, string> = {};
      bindingData.items.forEach((binding) => {
        if (binding.slot) current[binding.slot] = binding.tool_id;
      });
      setSelected(current);
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scenarioId]);

  const toolMap = useMemo(() => new Map(tools.map((tool) => [tool.id, tool])), [tools]);

  const bind = async (slot: string, toolId: string) => {
    if (!toolId) return;
    setSavingSlot(slot);
    try {
      await api.tools.bind(scenarioId, { tool_id: toolId, slot });
      message.success("已装配");
      await load();
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setSavingSlot("");
    }
  };

  const backToList = () => {
    if (scenario) navigate(`/agents/${scenario.agent_id}/scenarios`);
    else navigate(-1);
  };

  const missing = slots.filter(
    (slot) => !slot.built_in && !bindings.some((binding) => binding.slot === slot.key),
  );

  return (
    <div>
      <PageHeader
        title={scenario ? `${scenario.name} · 插件装配` : "插件装配"}
        subtitle="场景已创建，①⑥ 默认插件已自动绑定；②③④⑤ 为内置阶段，无需装配"
        extra={
          <>
            <Button icon={<ArrowLeftOutlined />} onClick={backToList}>
              返回场景列表
            </Button>
            {canDebug ? (
              <Button
                icon={<MessageOutlined />}
                disabled={!scenario}
                onClick={() =>
                  scenario &&
                  navigate(`/chat?agent_id=${scenario.agent_id}&scenario_id=${scenario.id}`)
                }
              >
                去对话调试
              </Button>
            ) : null}
          </>
        }
      />

      <Alert
        type={missing.length ? "warning" : "success"}
        showIcon
        style={{ marginBottom: 18 }}
        message={missing.length ? "还有槽位未装配" : "可装配槽位已装配完成"}
        description={
          missing.length
            ? `缺少：${missing.map((slot) => slot.title).join("、")}。①⑥ 装配完成后才能对话；②③④⑤ 为内置阶段，无需装配。`
            : "现在可以到「对话调试」验证该场景，或进入场景详情绑定业务工具与技能。"
        }
      />

      <Space direction="vertical" size={14} style={{ width: "100%" }}>
        {slots.map((slot) => {
          if (slot.built_in) {
            return <BuiltinStageCard key={slot.key} slot={slot} />;
          }
          const binding = bindings.find((item) => item.slot === slot.key);
          const value = selected[slot.key] ?? binding?.tool_id ?? "";
          const options = slot.plugin_ids.map((id) => {
            const tool = toolMap.get(id);
            return { value: id, label: tool?.name || id };
          });
          return (
            <Card
              key={slot.key}
              size="small"
              className={`slot-card ${binding ? (binding.is_pipeline_default ? "is-default" : "is-bound") : ""}`}
              title={
                <span className="slot-title">
                  <SlotIndex slot={slot} />
                  {slot.title.replace(/^[①②③④⑤⑥]\s*/, "")}
                </span>
              }
              extra={
                binding ? (
                  <Tag color={binding.is_pipeline_default ? "cyan" : "blue"}>
                    {binding.is_pipeline_default ? "默认实现" : "自定义"}
                  </Tag>
                ) : (
                  <Tag>未绑定</Tag>
                )
              }
              loading={loading}
            >
              <Row gutter={16} align="middle">
                <Col flex="auto">
                  <Typography.Paragraph className="slot-desc" style={{ marginBottom: 6 }}>
                    {slot.description}
                  </Typography.Paragraph>
                  {binding ? (
                    <CopyableId value={binding.tool_id} className="slot-code" />
                  ) : null}
                </Col>
                <Col xs={24} md={10} lg={8}>
                  <Select
                    style={{ width: "100%" }}
                    value={value || undefined}
                    disabled={!canManage}
                    onChange={(next) => setSelected((prev) => ({ ...prev, [slot.key]: next }))}
                    options={options}
                  />
                </Col>
                {canManage ? (
                  <Col>
                    <Button
                      type="primary"
                      disabled={!value || value === binding?.tool_id}
                      loading={savingSlot === slot.key}
                      onClick={() => void bind(slot.key, value)}
                    >
                      {binding ? "替换" : "装载"}
                    </Button>
                  </Col>
                ) : null}
              </Row>
            </Card>
          );
        })}
      </Space>

      <div className="toolbar-row" style={{ marginTop: 18 }}>
        <Space wrap>
          {scenario ? (
            <Button
              icon={<ProfileOutlined />}
              onClick={() => navigate(`/scenarios/${scenario.id}`)}
            >
              进入场景详情
            </Button>
          ) : null}
        </Space>
        <Button type="primary" onClick={backToList}>
          完成
        </Button>
      </div>
    </div>
  );
}