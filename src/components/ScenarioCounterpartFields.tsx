import { useEffect, useState } from "react";
import { Form, Input, Select } from "antd";
import type { FormInstance } from "antd";
import { api, getErrorMessage } from "../api";
import type { Enterprise, ScenarioCounterpartConfig } from "../api/types";

const COUNTERPART_TYPES = [
  { value: "person", label: "个人用户（默认，保持现状）" },
  { value: "organization", label: "企业客户（对话对面为企业/机构）" },
  { value: "any", label: "两者皆可（按会话决定）" },
] as const;

const ORG_SOURCES = [
  { value: "scenario_default", label: "场景预先关联默认企业（新用户自动绑定，可直接会话）" },
  { value: "init_api", label: "初始化接口（未初始化时拦截会话并提示先初始化）" },
] as const;

const RESERVED_ORG_SOURCES = new Set(["request", "dialogue"]);

const ORG_SOURCE_VALUES: ScenarioCounterpartConfig["organization_source"][] = [
  "scenario_default",
  "init_api",
  "request",
  "dialogue",
];

export const ORGANIZATION_SOURCE_LABELS: Record<string, string> = {
  person: "个人用户",
  scenario_default: "场景默认企业",
  init_api: "初始化接口",
  request: "请求参数指定",
  dialogue: "对话中确定",
};

export function buildCounterpartPayload(
  counterpart?: Partial<ScenarioCounterpartConfig>,
): ScenarioCounterpartConfig {
  const type = counterpart?.type ?? "person";
  if (type === "person") {
    return {
      type: "person",
      organization_source: "person",
      default_enterprise_id: "",
    };
  }
  const rawSource = counterpart?.organization_source;
  const organization_source =
    rawSource && ORG_SOURCE_VALUES.includes(rawSource) ? rawSource : "init_api";
  return {
    type,
    organization_source,
    default_enterprise_id:
      organization_source === "scenario_default"
        ? counterpart?.default_enterprise_id ?? ""
        : "",
  };
}

export function ScenarioCounterpartFields({
  form,
  open,
}: {
  form: FormInstance;
  open: boolean;
}) {
  const [enterprises, setEnterprises] = useState<Enterprise[]>([]);
  const [loading, setLoading] = useState(false);
  const ctype = Form.useWatch(["counterpart", "type"], form);
  const source = Form.useWatch(["counterpart", "organization_source"], form);

  useEffect(() => {
    if (!open) return;
    if (ctype !== "organization" && ctype !== "any") return;
    if (!source || source === "person") {
      form.setFieldValue(["counterpart", "organization_source"], "init_api");
    }
  }, [open, ctype, source, form]);

  useEffect(() => {
    if (!open) return;
    if (source === "scenario_default") return;
    if (form.getFieldValue(["counterpart", "default_enterprise_id"])) {
      form.setFieldValue(["counterpart", "default_enterprise_id"], "");
    }
  }, [open, source, form]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    api.enterprises
      .list({ limit: 100 })
      .then((result) => {
        if (!cancelled) setEnterprises(result.items);
      })
      .catch((error) => {
        if (!cancelled) console.error(getErrorMessage(error));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const isOrganization = ctype === "organization" || ctype === "any";

  return (
    <>
      <Form.Item
        name={["counterpart", "type"]}
        label="会话对面主体类型"
        extra="个人用户保持现有画像与记忆；企业客户会在回复前注入企业档案和联系人在企业中的角色"
      >
        <Select options={COUNTERPART_TYPES as unknown as { value: string; label: string }[]} />
      </Form.Item>
      {isOrganization ? (
        <>
          <Form.Item
            name={["counterpart", "organization_source"]}
            label="组织信息来源"
            extra="场景默认：场景下新用户自动绑定到默认企业；初始化接口：业务方先调用初始化接口，未初始化直接会话返回 409"
          >
            <Select
              options={[
                ...ORG_SOURCES,
                ...(source && RESERVED_ORG_SOURCES.has(source)
                  ? [
                      {
                        value: source,
                        label: `${ORGANIZATION_SOURCE_LABELS[source] ?? source}（预留，暂未启用）`,
                        disabled: true,
                      },
                    ]
                  : []),
              ]}
            />
          </Form.Item>
          {source === "scenario_default" ? (
            <Form.Item
              name={["counterpart", "default_enterprise_id"]}
              label="默认企业"
              rules={[{ required: true, message: "请选择默认企业" }]}
              extra="选择后该场景下的新联系人会自动绑定到该企业"
            >
              <Select
                showSearch
                loading={loading}
                allowClear={false}
                optionFilterProp="label"
                placeholder="选择企业"
                options={enterprises.map((item) => ({ value: item.id, label: `${item.name}（${item.id}）` }))}
              />
            </Form.Item>
          ) : (
            <Form.Item hidden name={["counterpart", "default_enterprise_id"]}>
              <Input />
            </Form.Item>
          )}
        </>
      ) : null}
    </>
  );
}
