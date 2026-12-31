import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  Alert,
  Button,
  Card,
  Col,
  Collapse,
  Input,
  Row,
  Space,
  Steps,
  Table,
  Tag,
  Typography,
} from "antd";
import {
  ApiOutlined,
  BarChartOutlined,
  BookOutlined,
  CheckCircleFilled,
  ExperimentOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  PaperClipOutlined,
  RobotOutlined,
  RocketOutlined,
  SafetyCertificateOutlined,
  SearchOutlined,
  ThunderboltOutlined,
  UserOutlined,
} from "@ant-design/icons";
import { PageHeader } from "../components/PageHeader";

interface ConceptCard {
  title: string;
  summary: string;
  points: string[];
}

interface PipelineStage {
  key: string;
  no: string;
  name: string;
  duty: string;
  assembly: string;
}

interface MenuGuide {
  key: string;
  title: string;
  badge?: string;
  purpose: string;
  actions: string[];
  note?: string;
}

interface Workflow {
  key: string;
  title: string;
  audience: string;
  steps: string[];
  outcome: string;
}

interface FaqItem {
  key: string;
  question: string;
  answer: ReactNode;
}

interface SearchEntry {
  key: string;
  title: string;
  sectionTitle: string;
  sectionId: string;
  targetId: string;
  menuKey?: string;
  faqKey?: string;
  text: string;
}

interface GlossaryRow {
  key: string;
  term: string;
  meaning: string;
}

export const HELP_UPDATED_AT = "2026-12-17";

const TOC = [
  { key: "overview", title: "平台简介" },
  { key: "clients", title: "三端总览" },
  { key: "concepts", title: "核心概念" },
  { key: "quick-start", title: "快速开始" },
  { key: "menus", title: "功能指南" },
  { key: "workflows", title: "典型使用方案" },
  { key: "apps", title: "场景应用" },
  { key: "resources", title: "可导入与分发资源" },
  { key: "developers", title: "开发者接入" },
  { key: "permissions", title: "权限与数据范围" },
  { key: "security", title: "安全与合规建议" },
  { key: "faq", title: "常见问题" },
  { key: "glossary", title: "术语表" },
  { key: "audit", title: "文档核对记录" },
];

const tocByKeys = (keys: string[]) =>
  keys
    .map((key) => TOC.find((entry) => entry.key === key))
    .filter((item): item is { key: string; title: string } => Boolean(item));

const TOC_GROUPS = [
  {
    key: "start",
    title: "开始使用",
    items: tocByKeys(["overview", "clients", "concepts", "quick-start"]),
  },
  { key: "guide", title: "功能与方案", items: tocByKeys(["menus", "workflows"]) },
  { key: "apps", title: "应用与资源", items: tocByKeys(["apps", "resources"]) },
  {
    key: "ops",
    title: "接入与治理",
    items: tocByKeys(["developers", "permissions", "security"]),
  },
  { key: "reference", title: "参考", items: tocByKeys(["faq", "glossary", "audit"]) },
];

const OVERVIEW_DESCRIPTION =
  "Ocean Harness 是一个装配式 Agent 编排平台，每轮场景对话由六段 ReAct 管道驱动。它把一次智能对话需要的要素拆成可配置资源：Agent、场景、MCP 工具（内置、MCP Hub、外部服务与 MCP 工具包）、场景应用、①⑥ 管道插件（含扩展插件包）、知识库与模型路由；技能包则以 SKILL.md 形式经 API Key 授权分发给 PC 工作站。管理员无需修改代码，即可组合出面向具体业务的智能助手，并在后台完成调试、观测、用量核算与对外发布，同时管理 Android App 与 PC 工作站的 API Key 与终端应用安装包。";

const CAPABILITIES = [
  {
    title: "多场景助手",
    description: "一个 Agent 下可以挂多个场景，共用基础设定，各自定义职责、提示词与话术。",
    icon: <RobotOutlined />,
  },
  {
    title: "六段可控编排",
    description: "守门、筛选、计划、执行、审查、收口六段协作，复杂任务支持分阶段规划与重试，执行过程可实时查看。",
    icon: <ThunderboltOutlined />,
  },
  {
    title: "工具与知识",
    description: "内置 MCP 工具、MCP Hub（搜索/地图/出行/购物/主机监控）、外部 MCP 工具、MCP 工具包与知识库检索统一纳入候选池，由场景按需绑定。",
    icon: <ApiOutlined />,
  },
  {
    title: "模型分级路由",
    description: "系统默认、阶段、插件、场景分层覆盖，支持文字、向量（文字/图片/多模态）与专用模型。",
    icon: <ExperimentOutlined />,
  },
  {
    title: "用户记忆",
    description: "跨轮自动抽取并合并用户画像，注入对话实现个性化回复，抽取范围按场景控制。",
    icon: <UserOutlined />,
  },
  {
    title: "对话附件",
    description: "支持图片与文档附件上传，视觉模型直接读图，文件链接可重签续用。",
    icon: <PaperClipOutlined />,
  },
  {
    title: "可观测运营",
    description: "每轮对话可回放执行链路，Token 与费用可统计，支持预算告警与质量评分。",
    icon: <BarChartOutlined />,
  },
  {
    title: "安全与权限",
    description: "后台账号按权限点授权、按 Agent 隔离数据范围，外部访问使用独立 API Key。",
    icon: <SafetyCertificateOutlined />,
  },
];

const CONCEPTS: ConceptCard[] = [
  {
    title: "Agent（助手容器）",
    summary: "最外层的助手定义，决定“这个助手是谁”。",
    points: [
      "承载 Agent 级系统提示词、温度与可选的模型覆盖。",
      "一个 Agent 下可以创建多个场景，多个场景共享 Agent 级设定。",
      "删除 Agent 会连带删除其下所有场景与绑定关系。",
    ],
  },
  {
    title: "场景（Scenario）",
    summary: "真正承载一次对话职责与全部装配关系的单元。",
    points: [
      "定义场景提示词、欢迎语、优先级与启用状态。",
      "工具、场景应用与 ①⑥ 管道插件装配在场景上；技能包不再绑定场景。",
      "可按场景开启用户记忆抽取、勾选允许的画像类别，并控制是否向用户展示执行过程。",
      "用户对话时实际选择的是场景，场景权限跟随所属 Agent。",
    ],
  },
  {
    title: "MCP 工具",
    summary: "模型在对话中可以调用的具体能力。",
    points: [
      "来源包括内置 MCP 工具（运营、用量、文件、网页抓取、定时任务等）、MCP Hub（搜索、地图、出行、购物、主机监控）、外部 MCP 工具、MCP 工具包与知识库自动生成的检索工具。",
      "结果模式分为“需大模型整理”和“可直接返回”；知识库生成的检索工具默认“需大模型整理”。",
      "在「MCP 工具」列表点开工具详情后，可直接切换结果模式并点「保存」生效；不改直接关闭则不保存。",
      "每个工具可标记是否并行安全，互不依赖的只读步骤可以并行执行。",
      "标签只用于后台检索与筛选，不会进入模型可见的工具说明。",
    ],
  },
  {
    title: "技能包（Skill Package）",
    summary: "以 SKILL.md 压缩包分发的可复用能力，由工作站下载到本地按需读取。",
    points: [
      "后台「技能」菜单负责上传 zip 技能包、校验、上架/下架、删除、查看内容与下载；技能标识取自 SKILL.md 的 name，展示名唯一。",
      "校验在后台异步完成：核对 zip 结构与大小、解析 SKILL.md 的 YAML 头与正文、确认标识/版本规则，状态分为校验中、可用、校验失败。",
      "更新需要包内 name 与当前技能标识一致、version 严格高于当前版本；未填 version 或版本不升会被拒绝。",
      "技能包不再绑定到场景、也不注入后台对话链路；它通过 API Key 的「可下载技能授权」授权给工作站，在「技能 · 工具 → 技能市场」安装/更新。",
    ],
  },
  {
    title: "场景应用（场景编排）",
    summary: "面向 App 对话的场景定制包：一段编排规则 + 一组 MCP 工具。",
    points: [
      "规则正文直接存表，不产生文件；安装到场景时把声明的工具补齐到该场景。",
      "规则只注入计划器，用于引导“先调什么、怎么传参、何时放弃”，不改变候选工具范围。",
      "守门员与回复收口器不受应用影响，保证可替换插件的稳定性。",
      "由应用带入的工具在场景中归属该应用，需先停用或卸载应用才能调整。",
    ],
  },
  {
    title: "知识库",
    summary: "面向业务文档的检索增强能力。",
    points: [
      "支持 PDF、DOCX、XLSX、MD、TXT 与 PNG/JPG/JPEG/WEBP 图片，单文件不超过 30MB；文档内嵌图片也会被抽取。",
      "向量模型分文字、图片、多模态三类；多模态让图文共用向量空间，无需再配副图片模型，文字/图片模型可互补配置。",
      "缺少对应模态模型时，解析会暂停并提示继续解析将丢弃哪些信息，确认后才会入库。",
      "文档经解析、切片、向量化写入索引后，开启「暴露为 MCP 工具」才会生成检索工具，可在场景中绑定或经 API Key 知识库授权给工作台启用。",
      "可为知识库单独配置重排序模型、智能回答 LLM 与智能拆分 LLM，并调节召回数量（默认保存上限 Top K=10、测试可临时 20）与语义权重。",
      "智能回答与智能拆分是两项独立配置：智能回答 LLM 用于把检索结果整理成回答，智能拆分 LLM 用于切片规划与智能重切；默认召回数与语义权重会同步作用于该知识库生成的 MCP 工具。",
    ],
  },
  {
    title: "MCP 工具包（zipkit）",
    summary: "以 zip 分发的 Python MCP 工具包，独立进程 + 独立 venv 运行。",
    points: [
      "zip 根目录放 manifest.yaml，可选 requirements.txt 与工具代码；宿主 upsert 依赖后为每个包启动独立子进程并通过既有外部 MCP 链路接入工具池。",
      "工具标识统一为 ext_<slug>_<工具名>，升级/回滚/启停不改变工具身份与场景绑定。",
      "上传时先做 zip 安全校验、manifest 校验与 requirements 白名单检查；安装是异步任务，完成后自动注册工具并探测。",
      "支持版本切换、启停、重启、日志、导出与卸载（保留绑定）或清除（需先改绑场景）。",
      "信任边界是后台管理员：非安全沙箱，仅允许上传可信代码。",
    ],
  },
  {
    title: "扩展插件包（租户定制插件）",
    summary: "按 Agent 隔离上传的 ①⑥ 槽位插件 zip 包，免重启热更。",
    points: [
      "插件包以 zip 平铺上传，含 manifest.yaml，可选 rules.yaml 与 <入口>.py；hook 只能是 gatekeeper（①）或 reply_finalizer（⑥）。",
      "manifest 必填 id（[a-z0-9_]{1,24}）、version（x.y.z）、name（≤40）、description（≤200）、requires_core（^x.y.z）、hook、fail_mode（open|close）；可选 timeout_ms（100..10000）、entry（<文件名>.py:<async 函数名>）。",
      "纯 rules 包不含 .py 时不能写 entry，必须带 rules.yaml；含 .py 时必须声明 entry，代码静态 lint 仅允许白名单标准库与插件 SDK，禁止 eval/open 等调用与模块级可变状态。",
      "工具标识为 tp_<agent_id>_<plugin_id>；安装后需到场景「插件」页签把 ①⑥ 槽位替换为该插件。",
      "支持多版本共存、切换当前版本、启停、导出、执行日志、卸载；存在场景绑定时禁止卸载。",
    ],
  },
  {
    title: "终端应用与安装包",
    summary: "面向用户分发的客户端应用及其多系统安装包。",
    points: [
      "每个终端应用有唯一 slug（小写字母/数字/连字符，2–63 位），支持的操作系统为 android / mac / win，可按需勾选。",
      "安装包按应用 + 平台 + 架构 + 整数 version_code 唯一管理，平台对应扩展名固定：android→apk（架构 any）、mac→dmg、win→exe（架构 any/arm64/x64）。",
      "版本发布走 OSS 直传，服务端回查大小与 SHA-256；version_code 只能持平或上升（低于当前最新返回 409），同版本号重传覆盖。",
      "应用下架后下载与版本查询返回不可用；版本下架后不再作为最新版本但 OSS 文件保留，可重新上架。",
      "对外的固定下载地址与最新版本查询无需 API Key：/open/v1/download/apps/{slug}/{platform}/{arch}/latest 与 /open/v1/apps/{slug}/{platform}/latest；旧路径 /open/v1/download/{platform}/{arch}/latest 仍对应默认应用 haiyu。",
    ],
  },
  {
    title: "模型配置",
    summary: "决定每一段链路使用哪个模型。",
    points: [
      "系统默认必须配置。插件未指定模型时，依次使用场景专属阶段、整个场景、全局阶段、系统默认。",
      "向量模型可选文字、图片、多模态三种模态，并支持 OpenAI 风格与百炼原生两种协议；多模态/图片模型会做文本与图片双探针。",
      "知识库可显式选择主向量模型，文字/图片模型还能再配另一种；切换模型会触发重建索引。",
      "重排序需要专用重排序模型。",
      "文本模型可标记视觉能力，收口器据此决定是否直接读图。",
      "支持连通性测试、思考强度设置与模型价格维护，价格优先按官方价目表自动带出。",
    ],
  },
  {
    title: "用户记忆",
    summary: "平台跨轮自动记住用户信息，实现个性化回复。",
    points: [
      "每轮结束后异步抽取基本信息与画像条目，自动合并去重，注入后续对话。",
      "场景可开关记忆抽取并勾选允许类别；身份、健康、财务、凭证、敏感属性五类敏感信息默认全部拒抽。",
      "用户管理可查看并维护基本信息与画像；对外接口支持按用户查看记忆、按字段/条目删除或清空。",
    ],
  },
  {
    title: "对话附件",
    summary: "用户可以把图片与文件带进对话。",
    points: [
      "支持 PNG/JPG/JPEG/WEBP/GIF 图片与 PDF/DOCX/XLSX/CSV/TXT/MD/JSON 文档；单文件不超过 10MB，单条消息最多 6 个附件，其中图片最多 3 张。",
      "回复模型具备视觉能力时直接读图，否则只传递文件链接。",
      "附件存储依赖平台对象存储配置，未开启时上传不可用；历史附件为签名链接，过期可通过对外接口重签。",
    ],
  },
];

const PIPELINE_STAGES: PipelineStage[] = [
  {
    key: "gatekeeper",
    no: "①",
    name: "守门员",
    duty: "在进入规划前做前置判断：拦截无需处理的问题、处理等待补充的信息。",
    assembly: "可装配",
  },
  {
    key: "selector",
    no: "②",
    name: "工具与技能筛选",
    duty: "确定性前置筛选：在规划前把场景绑定的大量候选收敛为与当前任务相关的子集；本版默认全量直通，无需 LLM。",
    assembly: "内置阶段",
  },
  {
    key: "planner",
    no: "③",
    name: "计划器",
    duty: "拆解任务并安排步骤；复杂任务可分阶段规划，执行不顺利时重新规划。",
    assembly: "内置阶段",
  },
  {
    key: "executor",
    no: "④",
    name: "执行器",
    duty: "按依赖关系执行步骤；互不依赖且标记并行安全的只读步骤可以并行，需要工具时自动整理入参，参数错误自动重试。",
    assembly: "内置阶段",
  },
  {
    key: "reviewer",
    no: "⑤",
    name: "审查器",
    duty: "检查每一步的结果与整体完成度，决定继续执行、补充信息还是收口回复。",
    assembly: "内置阶段",
  },
  {
    key: "finalizer",
    no: "⑥",
    name: "回复收口器",
    duty: "把计划、执行结果与审查结论整理成用户可见的最终回复，并按需选择交付通道。",
    assembly: "可装配",
  },
];

const QUICK_START = [
  {
    title: "配置模型",
    description:
      "进入「模型配置 → 模型管理」新增一个文本模型并完成连通测试，再到「路由与默认模型 → 系统默认」设为默认。若要使用知识库，还需要配置默认向量模型。",
    check: "系统默认显示已配置，测试结果为连通正常；知识库场景下默认向量模型也已配置。",
  },
  {
    title: "创建 Agent",
    description:
      "进入「Agents → 新建」，填写名称、描述与 Agent 级系统提示词，按需设置模型覆盖与温度。",
    check: "Agent 出现在列表中且状态为启用。",
  },
  {
    title: "创建场景",
    description:
      "在 Agent 行点击「场景」进入场景列表，新建场景并填写场景提示词与欢迎语，按需开启用户记忆与执行过程展示。保存后会自动进入插件装配页。",
    check: "场景出现在列表中，并且可以进入详情。",
  },
  {
    title: "装配管道",
    description:
      "在装配页确认 ① 守门员与 ⑥ 回复收口器都已经绑定实现（新建场景时已自动绑定默认插件），也可以替换为自定义插件。",
    check: "装配页顶部显示“可装配槽位已装配完成”。",
  },
  {
    title: "绑定能力",
    description:
      "进入场景详情，在「工具」页签绑定该场景需要的工具或知识库工具；需要编排已有工具时，到「场景应用」安装场景应用。",
    check: "场景列表的“装配”列显示工具、插件与应用数量。",
  },
  {
    title: "对话验证",
    description:
      "进入「对话调试」，选择带“管道”标记的场景，发送典型问题，观察执行过程、工具调用与最终回复；可上传图片附件验证看图问答。",
    check: "对话可以稳定返回，运行状态最终回到空闲，没有报错。",
  },
  {
    title: "观测与发布",
    description:
      "在「对话记录 → 详情 / Trace」回放执行链路，在「Trace 评分」查看质量分；需要对外提供能力时，在「API Key」创建凭证并授权 Agent 与场景。",
    check: "内部质量符合预期，外部凭证的接口、Agent、场景授权均按最小范围配置。",
  },
];

const MENU_GUIDE: MenuGuide[] = [
  {
    key: "dashboard",
    title: "概览",
    purpose:
      "平台首页，用于快速了解当前规模与运行状况，并提供从零搭建的快捷入口。",
    actions: [
      "查看 Agents、场景、注册工具、管道插件、场景应用、会话、消息与管道运行数量。",
      "查看今日与本月 Token、本月估算金额以及预算告警数量。",
      "从最近会话直接进入会话详情，或使用快捷入口新建 Agent、进入对话调试。",
      "点击刷新重新加载统计数据。",
    ],
    note: "统计卡片与最近会话会按当前账号的权限和 Agent 范围过滤。",
  },
  {
    key: "usage",
    title: "Agent 统计",
    purpose:
      "按请求与调用记录 Agent 链路的模型用量，用于成本分析、预算控制与异常排查；模型转发用量不计入本页。",
    actions: [
      "按日期区间、Agent、场景筛选；超级管理员还可以按 API Key 查看。",
      "查看总 Token、输入、输出、成功请求数、模型调用数与估算金额。",
      "在趋势图与排行中按 Agent、场景、调用点、模型、用户分析消耗占比。",
      "展开请求明细，查看该次请求下每次模型调用的用量、金额与耗时。",
      "创建全局、按 Agent 或按场景的日/月预算（只计 Agent 链路），设置告警邮箱并发送测试邮件。",
    ],
    note: "金额按维护的模型单价估算，单位为人民币；上游未返回用量时会标记为缺失，不做字符估算。通过 /v1 转发接口产生的用量请在「转发统计」查看。",
  },
  {
    key: "relay",
    title: "转发统计",
    badge: "仅超级管理员",
    purpose:
      "记录后台 API Key 通过 /v1 转发接口（OpenAI / Anthropic 兼容）调用模型产生的用量，与 Agent 统计口径分离，用于对外接入的成本核算与限额管理。",
    actions: [
      "按日期区间筛选，查看请求数、总 Token、输入 / 输出与估算费用。",
      "在按日趋势中观察用量波动，在按模型排行中查看各模型的请求、Token 与费用占比。",
      "在最近请求中查看时间、协议（OpenAI 或 Anthropic）、状态、Token、耗时与费用。",
      "在「转发预算管理」新增按日或按月的预算，计量单位可选金额或 Token（最小监控 1k），配置告警邮箱并发送测试邮件。",
      "预算超限时页面顶部会标红提示，并按配置发送告警邮件。",
    ],
    note: "本页只统计已在「模型配置」开启转发、且 API Key 勾选「可转发的模型」的调用；客户端模型 ID 填 Ocean标识。转发预算只做站内提示与邮件告警，不拦截请求；真正拦截的是 API Key 的「转发每日 Token 限额」，超限后新请求返回 429。",
  },
  {
    key: "agents",
    title: "Agents",
    purpose: "管理助手容器及其基础设定。",
    actions: [
      "新建、编辑、启用或停用 Agent。",
      "维护 Agent 级系统提示词、模型覆盖与温度；Agent 提示词位于场景提示词之前。",
      "进入某个 Agent 的场景列表，或删除 Agent。",
    ],
    note: "删除 Agent 会连带删除其下场景与绑定关系，操作前请确认。",
  },
  {
    key: "scenarios",
    title: "场景与装配",
    badge: "含插件装配与场景详情",
    purpose:
      "场景承载提示词、欢迎语与全部装配关系，是实际对话与调试的对象。",
    actions: [
      "在 Agent 下新建、编辑、启用或停用场景；新建后自动进入插件装配页，①⑥ 自动绑定默认实现。",
      "在装配页可替换 ①⑥ 两个可装配槽位的实现；②③④⑤ 为内置阶段，只做展示。",
      "在场景表单维护名称、描述、场景提示词（支持提示词优化）、欢迎语、启用、展示执行过程、用户记忆抽取与敏感类别勾选；启用时还可把场景「暴露为 MCP 工具」（生成 ag_<slug>_run / ag_<slug>_submit 与 ag_task_status），生成的工具既可被其他场景绑定，也可加入 MCP 发布组对外发布。",
      "在场景详情「工具」页签绑定或解绑工具，在「插件」页签查看/替换槽位绑定，在「应用」页签安装/启停/卸载场景应用。",
      "槽位实现缺失时，可使用「安装默认插件」补齐默认实现。",
    ],
    note: "①⑥ 必须全部装配后才能对话；每个槽位只能绑定一个实现，绑定自定义插件会顶掉默认插件。场景详情不再单独编辑技能绑定；应用带入的工具归属该应用，不能手动解绑。",
  },
  {
    key: "tools",
    title: "MCP 工具",
    purpose:
      "查看平台可用的全部工具并绑定到场景；工具来源分为内置 MCP 工具、MCP Hub、外部 MCP 工具与 MCP 工具包（zipkit）四类。",
    actions: [
      "按名称、标识、用途或标签搜索工具；标签筛选支持多选，可编辑工具标签与全局重命名。",
      "查看工具详情、入参定义、结果模式、来源与交付通道；点开详情后可直接修改结果模式，点击「保存」才生效，未保存关闭则不变。",
      "在场景上下文中直接绑定或解绑工具。",
      "为需要凭据的工具填写运行配置；密钥类字段按 config_schema 的 secret 标记加密保存，掩码不回显，再次编辑留空表示保留原凭据。",
      "「内置 MCP 工具」筛选代码内置的工具（运营、用量、文件、网页抓取、定时任务等）。",
      "「MCP Hub」展示平台自带的 OH Hub，可同步工具、启停单个工具与并行开关。",
      "「外部 MCP 工具」粘贴 JSON 配置接入外部服务（支持 Streamable HTTP 与老式 SSE，兼容 mcpServers、映射、单对象三种格式），确定时解析并探测连通性；支持 OAuth 服务授权，可填备注名用于后台展示。",
      "「MCP 工具包」上传 zip 工具包（含 manifest.yaml），查看版本、启停、重启、日志、导出、卸载（保留绑定）或清除（先改绑场景）。",
      "超级管理员可进入「MCP 分组发布管理」：把工具编成发布组，启用后通过 /v1/mcp/{组 ID} 对外提供 MCP 服务，并可按 Key 在 API Key 中勾选「可调用 MCP 工具」。",
    ],
    note: "外部服务保存前会先探测连通性；远端工具默认不启用，需要逐个勾选；远端已下线的工具会自动停用。外部服务、MCP Hub 与工具包工具标识带 ext_ 前缀（ext_<slug>_<工具名>）；MCP 工具包以独立进程与独立 venv 运行，升级/回滚不改变工具身份与绑定。",
  },
  {
    key: "plugins",
    title: "管道插件",
    badge: "含扩展插件包",
    purpose: "查看可装配的管道插件实现，维护插件级模型设置，并按 Agent 上传扩展插件包。",
    actions: [
      "按关键字与所属槽位筛选插件。",
      "查看插件归属槽位（① 守门员 / ⑥ 回复收口）、交付通道、默认标记与当前生效模型。",
      "为 ①⑥ 插件单独指定模型，或恢复为继承所在场景的阶段路由。",
      "在「扩展插件包」区选择 Agent，上传 zip 插件包；可切换当前版本、启停、导出、查看执行日志、卸载。",
    ],
    note: "只有 ① 守门员与 ⑥ 回复收口器为可装配槽位，且支持插件级模型；②③④⑤ 为内置阶段。扩展插件包按 Agent 隔离、免重启热更，zip 仅允许平铺文件且最大 2MB，插件标识为 tp_<agent_id>_<plugin_id>，存在场景绑定时不能卸载；它不是安全沙箱，仅管理员可上传可信代码。",
  },
  {
    key: "models",
    title: "模型配置",
    purpose:
      "管理可用的模型端点与路由，决定不同链路实际调用哪个模型。",
    actions: [
      "在「模型管理」新增文字、向量或专用（重排序 / 文字生图片）模型，完成连通测试，维护单价、上下文窗口、思考控制与视觉能力标记。",
      "设置系统默认模型，保证未单独配置的调用都有兜底；支持从环境变量导入默认路由。",
      "设置默认向量模型（文字、图片或多模态），供未显式选择模型的知识库使用。",
      "为阶段或具体场景配置覆盖；插件级模型在「管道插件」中维护。",
      "查看路由快照加载状态并手动刷新。",
    ],
    note: "系统默认必须配置；价格优先按官方价目表自动带出（含订阅套餐）；更换向量模型后，已有知识库需要重建索引才会使用新模型。",
  },
  {
    key: "knowledge",
    title: "知识库",
    purpose:
      "管理业务文档的入库、切片、检索与问答配置。开启「暴露为 MCP 工具」后生成 kb_xxx 工具，可到场景绑定或在 API Key 中单独授权给工作台启用。",
    actions: [
      "新建知识库，维护名称、描述、启用状态与「暴露为 MCP 工具」开关；描述会作为知识库介绍提供给模型并进入工具说明，建议写清适用范围。",
      "上传 PDF、DOCX、XLSX、MD、TXT（markdown）或 PNG/JPG/JPEG/WEBP 图片，单文件不超过 30MB；查看排队、解析、待确认、规划切片、向量化、写入索引进度。",
      "为知识库配置主/副向量模型（主模态为文字或图片时可再配另一种，多模态模型图文共用空间）、重排序模型、智能回答 LLM 与智能拆分 LLM。",
      "开启「使用智能拆分器」由智能拆分 LLM 规划按页、按段落或每 N 行表格切片；可勾选是否对支持的文件类型启用。",
      "检索命中图片时会展示缩略图，回复模型支持视觉时会直接读图。",
      "调整返回片段数 Top K（保存默认上限 10，测试可临时 20）与语义权重（0 偏关键词、1 偏语义），召回测试后保存为默认。",
      "预览切片、重试失败文件、智能重切、重建索引（全部文件重建，期间不能上传或删除）或删除文件。",
    ],
    note: "上传前必须至少有一个可用向量模型，否则上传被拒；缺失模态会暂停待确认，可丢弃或补齐模型后重试；智能回答与智能拆分需分别配置各自 LLM，智能拆分与智能重切依赖智能拆分 LLM；配置重排序后先取 Top K×5 候选再重排；切换向量模型会触发重建索引；删除知识库会同时清理索引、原文件、图片与场景绑定。",
  },
  {
    key: "skills",
    title: "技能",
    purpose:
      "上传 SKILL.md 技能包（zip）并授权给 API Key，供工作站下载安装。",
    actions: [
      "点击「上传技能包」选择 zip，填写版本号；提交后立即进入校验中，完成后变为可用或校验失败并显示原因。",
      "查看技能名、标识、版本、大小、校验状态、文件名、SHA-256、描述与 SKILL.md 内容。",
      "点击「更新」上传新包：会校验压缩结构、SKILL.md、技能标识一致且版本号严格高于当前版本。",
      "点击「下载」获取技能包签名链接；可上架/下架上架状态控制工作站是否可见。",
      "校验失败或已下架的技能包可点击「删除」永久移除，同时清理各 API Key 的可下载授权与 OSS 上的 zip 文件；启用中的需先下架。",
    ],
    note: "技能包 zip 最大 25MB，展开后总量不超过 100MB、单文件不超过 10MB、条目不超过 500、压缩比不超过 200；SKILL.md 必须唯一且位于根目录或一层目录内，不超过 512KB，YAML 头不超过 16KB；name 为 1–64 位小写字母/数字/连字符，description 1–1024 字符；标识与展示名均唯一。技能包不绑定场景，只通过 API Key 的「可下载技能授权」下发给工作站。",
  },
  {
    key: "apps",
    title: "场景应用",
    purpose:
      "管理面向 App 场景的定制包：一段编排规则 + 一组声明工具，安装到场景后引导计划器编排已有工具。",
    actions: [
      "新建、编辑、删除应用，维护名称（唯一）、描述、计划器规则（不超过 4096 字符）与声明的工具（仅业务工具）。",
      "声明工具不能是管道插件、租户插件或场景生成的工具，且必须已注册可用。",
      "在场景上下文（场景详情「应用」页签或带场景参数进入）安装、启用、停用或卸载应用；同一场景不建议超过 3 个。",
    ],
    note: "应用规则只注入计划器，不改变候选工具范围；安装是幂等追加：原本手动绑定的工具会改为归属应用，新增工具补齐到场景；停用/卸载会释放应用带入的工具，原本手动绑定的还原为手动；应用带入的工具不能在场景工具页手动解绑；同一场景两个应用声明同一工具会报 409 冲突；删除应用会解除所有场景安装。",
  },
  {
    key: "terminals",
    title: "终端应用",
    purpose:
      "管理可分发安装包的客户端应用（Android App、PC 工作站等），按运行系统维护版本记录与下载地址。",
    actions: [
      "新建终端应用，填写名称与应用标识（slug）、简介/长描述、包名或 bundle id、支持的操作系统（android / mac / win）、版本号来源说明，可上传图标（png/jpg/webp/svg，≤1MB）。",
      "进入应用详情，按平台与架构（android 仅 any；mac/win 可选 any/arm64/x64）发布新版本：填写展示版本号、整数 version_code、更新内容并选择对应扩展名安装包（apk/dmg/exe，单个≤1GB）。",
      "查看最新版本与固定下载地址，按版本记录下架/重新上架某个版本。",
      "对应用上架/下架；下架后的应用下载与版本查询返回不可用。",
      "清理应用：需先下架并二次确认，会永久删除全部版本记录与 OSS 安装包，不可恢复。",
    ],
    note: "version_code 是唯一比较依据且只能持平或上升，低于当前最新返回 409；同版本号重传覆盖；应用标识唯一且创建后不可改；插件权限：查看需 terminal:view，管理需 terminal:manage。",
  },
  {
    key: "users",
    title: "用户管理",
    purpose:
      "查看终端用户及其画像、使用过的 Agent 与会话，辅助运营和分析。",
    actions: [
      "按用户 ID（内部 u_/x_ 或业务 ID）或画像搜索用户。",
      "查看用户基本信息、画像、使用过的 Agent 与会话数量。",
      "编辑用户基本信息（JSON 对象）与画像文本；用户 ID 创建后不可修改。",
      "打开该用户的会话列表并进入会话详情。",
    ],
    note: "终端用户会在对话时自动创建，不属于后台管理员；仍有会话的用户需要先删除会话才能删除用户；普通管理员只能看到使用过其范围内 Agent 的用户。",
  },
  {
    key: "chat",
    title: "对话调试",
    purpose: "在后台直接与场景对话，验证提示词、工具、知识库与整条管道的行为。",
    actions: [
      "选择 Agent 与场景；带“管道”标记的场景表示 ①⑥ 已装配，可以对话。",
      "调试用户固定为当前登录管理员，无需填写用户 ID；可在 API Key 作用域中选择后台调试（内部）或某个真实 Key。",
      "上传图片/文件附件（单条最多 6 个、单个不超过 10MB、图片最多 3 张），支持粘贴与拖拽。",
      "发送消息并实时查看执行过程面板（阶段步骤与思考块）、增量文本与最终回复；回复按 Markdown 渲染。",
      "运行中停止本轮；离开页面不会中止后台运行，返回后会自动恢复状态并续看。",
      "新建会话、保存会话 ID，或跳转查看该会话的 Trace。",
    ],
    note: "会话创建后不能切换 Agent 或场景，需要切换时请新建会话；修改会话 ID 后必须先保存再发送；附件功能依赖平台对象存储配置。",
  },
  {
    key: "sessions",
    title: "对话记录与 Trace",
    purpose:
      "回放历史对话，查看每一轮的消息、耗时与执行链路。",
    actions: [
      "按 Agent、会话 ID、用户筛选会话，查看会话 ID、场景、状态、消息数与最近活动。",
      "进入会话详情，按轮次查看消息、状态、耗时与 trace 标识。",
      "进入单轮 Trace，查看执行状态、耗时、执行节点、模型调用、工具调用与 Token 消耗。",
      "删除不需要的会话及其消息。",
    ],
    note: "运行中的轮次需要等待结束后才能查看 Trace；开启链路追踪之前产生的历史轮次没有 Trace。",
  },
  {
    key: "trace-scores",
    title: "Trace 评分",
    purpose:
      "汇总场景对话的质量评分，快速定位失败、超时、重规划与低分链路。",
    actions: [
      "按日期区间、状态、最低分/最高分与关键字筛选评分记录。",
      "查看总分、结果分、重试分、时长分、审查分、重规划次数与步骤成功情况。",
      "打开评分详情，查看失败步骤、审查结论与重规划历史。",
      "从评分记录直达对应轮次的 Trace。",
    ],
    note: "评分仅覆盖场景对话；更完整的链路明细请在会话 Trace 中查看。",
  },
  {
    key: "admin-users",
    title: "管理员",
    badge: "仅超级管理员",
    purpose: "管理后台账号、权限点与可访问的 Agent 范围。",
    actions: [
      "新建、编辑、启用或停用管理员账号，重置密码。",
      "为普通管理员按分组勾选查看与操作权限。",
      "为需要数据范围的权限选择可访问 Agent，场景权限自动跟随。",
    ],
    note: "超级管理员拥有全部权限与全部 Agent 范围；账号不能删除自己，也不能取消自己的超级管理员身份。",
  },
  {
    key: "api-keys",
    title: "API Key",
    badge: "仅超级管理员",
    purpose:
      "为外部业务方、移动端与工作站发放访问凭证，并控制其可调用的接口、Agent、场景、模型、工具、技能与每日用量。",
    actions: [
      "在列表顶部编辑带「系统默认 Key」标记的记录，设置官网、App 和工作台可用的接口、Agent 和场景，以及 App 和工作台可转发的模型。账号单独配置的 Agent、场景或模型权限优先。默认 Key 可重置，不能吊销。",
      "新建 Key，设置名称、可调用接口、可对话 Agent 与场景、可转发的模型、可调用 MCP 工具（按发布组勾选）、可下载技能授权、知识库授权（仅可选已暴露为 MCP 工具的知识库），并分别设置 Agent 对话与模型转发的每日 Token 限额（单位 k / M，0 表示不限制）。",
      "按需开启「允许控制思考强度」：开启后调用对话接口可用 reasoningLevel（off / low / medium / high）覆盖本轮思考强度。",
      "按需开启「允许工作站使用」：开启后该 Key 才能用于工作站登录与 /v1 工作站接口，否则返回 403。",
      "创建后立即保存明文 Key；关闭弹窗后无法再次查看；可重置密钥。",
      "查看 Key 的前缀、状态、今日用量、授权范围与最近使用时间；编辑授权范围，吊销或重新启用 Key。",
    ],
    note: "Key 吊销后立即失效；Agent 限额只计 Agent 对话、转发限额只计 /v1 模型转发，均按输入与输出 Token 合计，各自超限后对应的新请求返回 429；对话类授权至少选择一个 Agent 与场景。未开启思考控制的 Key 传入 reasoningLevel 会返回 403「思考模式不可变」。",
  },
  {
    key: "api-docs",
    title: "API 文档",
    badge: "仅超级管理员",
    purpose:
      "查看对外接口的实时契约，包括路径、参数、请求体、响应、SSE 事件、WebSocket 帧与错误码。",
    actions: [
      "按分组浏览或搜索接口。",
      "查看调用示例并复制 curl。",
      "查看字段表、示例、错误码与原始接口定义。",
    ],
    note: "文档根据当前对外路由实时生成；接口调整后刷新页面即可看到最新内容。",
  },
];

const WORKFLOWS: Workflow[] = [
  {
    key: "assistant",
    title: "从零搭建一个业务助手",
    audience: "首次接入、无知识库",
    steps: [
      "配置系统默认文本模型，并完成连通测试。",
      "创建 Agent，写清助手的角色、边界与总体风格。",
      "在 Agent 下创建场景，补充该场景的职责、话术与欢迎语。",
      "确认 ①⑥ 已装配，按需绑定 1 至 3 个与业务最相关的工具。",
      "在对话调试中用真实问题验证，观察工具是否被正确调用、回复是否符合预期。",
      "确认效果后，在对话记录与 Trace 评分中持续观察质量。",
    ],
    outcome: "得到一个可以稳定对话、可追踪、可继续迭代的业务助手。",
  },
  {
    key: "knowledge",
    title: "搭建文档知识库助手",
    audience: "需要基于内部文档回答",
    steps: [
      "在模型配置中设置默认向量模型；如需重排序、智能回答或智能拆分，再配置相应模型。",
      "创建知识库并填写清晰的描述，说明文档覆盖范围与使用边界。",
      "上传文档，等待解析、切片与入库完成；失败文件可按提示重试。",
      "在检索设置中调整召回数量与语义权重，用真实问题做召回测试。",
      "回到目标场景，绑定该知识库暴露为 MCP 工具后生成的检索工具。",
      "在对话调试中验证回答是否引用正确片段；如效果不佳，再调整切片、召回或提示词。",
    ],
    outcome: "助手可以基于知识库内容回答问题，并在信息不足时明确说明。",
  },
  {
    key: "integration",
    title: "把对话能力接入外部业务系统",
    audience: "开发者 / 业务接入方",
    steps: [
      "明确业务需要的能力：普通问答、流式对话、可断线续看的运行任务、WebSocket 长连接，还是图片/文件附件问答。",
      "在 API Key 中创建凭证，只勾选业务真正需要的接口、Agent 与场景。",
      "在业务服务端安全保存 Key，不要放入前端代码、日志或代码仓库。",
      "调用目录能力获取可用 Agent 与场景，确定业务路由规则。",
      "携带用户标识发起对话；多轮对话复用同一会话 ID；业务 userId 可通过用户解析接口显式映射为平台用户。需要按轮调整推理强度时，在 Key 中开启思考控制并在对话请求里传 reasoningLevel。",
      "需要图片/文件问答时，先调用附件上传取得 key，再在对话请求中携带；过期链接可调用重签接口刷新。",
      "按接口文档处理流式事件、错误码与分页；上线前验证超限、权限不足和断线恢复。",
    ],
    outcome: "外部业务可以按最小权限稳定调用指定场景，并具备可恢复、可排查的接入链路。",
  },
  {
    key: "governance",
    title: "上线后的质量与成本治理",
    audience: "运营 / 平台管理员",
    steps: [
      "在 Agent 统计中按 Agent、场景、模型查看消耗，找出成本集中点。",
      "为关键范围设置日或月预算，配置告警邮箱并发送测试邮件确认通道可用。",
      "在 Trace 评分中关注失败、超时、重规划与低分链路，定位提示词或工具问题。",
      "在会话 Trace 中查看具体节点，判断是模型选择、工具调用还是知识召回的问题。",
      "调整模型路由、提示词、工具绑定或知识库配置后，再次用同一批问题回归验证。",
    ],
    outcome: "质量、成本与稳定性形成可持续的观测和优化闭环。",
  },
  {
    key: "memory",
    title: "为助手开启用户记忆",
    audience: "运营 / 客服场景",
    steps: [
      "在场景表单开启「启用用户记忆抽取」，只勾选业务需要的画像类别；五类敏感信息默认拒抽。",
      "在对话调试中验证：用户提供姓名、偏好等信息后，到用户管理查看画像是否已沉淀。",
      "在后续对话中验证助手能自然使用已知信息，无需用户重复提供。",
      "处理用户删除请求时，通过对外记忆接口删除对应记忆，或在用户管理中维护画像。",
      "定期审视画像内容，确保没有记录超出允许类别的敏感信息。",
    ],
    outcome: "助手在允许类别内提供连续的个性化服务，记忆可查看、可维护、可删除。",
  },
  {
    key: "ops",
    title: "让助手协助平台运营巡检",
    audience: "平台运营 / 管理员",
    steps: [
      "在 Agent 下创建专用运营场景，在提示词中写清运营职责与操作边界。",
      "在「MCP 工具」中按「OH运营」标签筛选，绑定需要的只读统计与巡检工具，写操作工具谨慎绑定。",
      "在对话调试中提出真实运营问题，如查询今日消耗、检查最近失败的运行。",
      "验证工具调用与数据范围符合预期，写操作有明确授权。",
      "通过会话 Trace 复核工具调用参数与结果，持续优化提示词与工具绑定。",
    ],
    outcome: "用自然语言完成用量查询、质量巡检与配置核对，运营动作可追溯。",
  },
];

const APP_BOUNDARIES = [
  {
    key: "app",
    aspect: "适合用应用解决",
    detail: "已有 MCP 工具但缺编排：需要固定顺序、参数约定、失败兜底、先确认再执行的业务流。",
  },
  {
    key: "skill",
    aspect: "适合用技能包解决",
    detail: "只需要一段话术、格式或分析规范，并希望分发到 PC 工作站按需读取；技能包不参与后台对话链路。",
  },
  {
    key: "plugin",
    aspect: "适合用插件解决",
    detail: "需要新能力（新接口、新算法、新数据源），或必须硬性保证执行顺序与结果校验。",
  },
  {
    key: "scenario",
    aspect: "适合拆场景解决",
    detail: "流程过长、规则超过 4KB，或不同环节需要使用完全不同的工具与话术。",
  },
];

const APP_WRITING_STEPS = [
  {
    title: "先定工具范围",
    detail:
      "在「MCP 工具」中确认这次要用到的工具已注册可用（含凭据已配置）。应用声明的工具必须已存在且不能是管道插件；依赖缺失的工具请先处理。",
  },
  {
    title: "写清目标与触发边界",
    detail:
      "第一段说明这个应用解决什么问题、什么情况下适用。计划器靠它判断该不该按这套流程走，写得含糊会导致误用或不用。",
  },
  {
    title: "写步骤顺序与参数约定",
    detail:
      "按“先做什么、用哪个工具、上一步的哪个结果填到下一步的哪个参数”来写。工具 ID 必须与候选列表一致，参数名以工具的参数 schema 为准。",
  },
  {
    title: "写失败与放弃条件",
    detail:
      "说明工具返回空、报错、权限不足时应该换哪个工具、重试几次、什么情况直接如实告知用户，避免反复调用同一个失败工具。",
  },
  {
    title: "写交互与确认要求",
    detail:
      "允许写无法用工具表达的要求，例如“下单前必须先向用户复述并确认”。计划器会把这些转成多阶段计划，等待用户回复后继续。",
  },
  {
    title: "控长度并自检",
    detail:
      "规则正文单应用不超过 4KB。保存前自查：是否出现候选工具之外的工具名、是否重复了工具自身的说明、是否有相互矛盾的步骤。",
  },
];

const APP_RULES = [
  "规则是建议性的：它引导计划器怎么编排，但不会扩大候选工具范围，也挡不住模型跳步。需要强约束的逻辑请做成插件。",
  "规则只进计划器。守门员与回复收口器看不到应用规则，替换这两个插件时不会产生行为冲突。",
  "tool_id 必须是已注册、已发布且非管道插件的工具；引用插件会破坏管道装配，保存与安装时都会被拒绝。",
  "同一场景内两个应用不能声明同一个工具，安装时会报冲突；同一应用可以装到多个场景。",
  "安装是幂等的追加：应用声明的手动已绑工具会改为归属该应用（不会重复出现），新增工具会补齐到场景。卸载时应用新建的工具移除，原本手动绑定的还原为手动。",
  "应用带入的工具不能在场景工具页手动解绑；需要调整时先停用或卸载应用。",
  "停用应用等同于卸载其工具（停用 ≠ 保留），确认不再需要时可重新安装。",
  "同一场景不建议同时启用超过 3 个应用，多份规则可能互相干扰；规则写不完通常意味着应拆场景或改用插件。",
];

const APP_EXAMPLE = `【目标】帮用户查快递并给出派送建议。
【适用】用户提供单号或询问包裹进度时。

【步骤】
1. 用 express_track 查询轨迹，参数 mail_no 填用户提供的单号。
2. 若状态为「派送中」，用 weather_now 查收件城市天气，
   city 取用户画像中的城市；取不到时先问用户，不要猜。
3. 下雨或高温时，在回复中给出推迟取件或联系快递员的建议。

【失败处理】
- express_track 返回未找到单号：请用户核对单号，不要换其他工具重试。
- 轨迹超过 30 天未更新：如实说明，不要编造进度。

【交互】
- 涉及代用户联系快递员时，必须先复述要做的事并等用户确认。`;

interface ClientSurface {
  key: string;
  name: string;
  positioning: string;
  features: string[];
  usage: string[];
  boundary: string;
}

const CLIENT_SURFACES: ClientSurface[] = [
  {
    key: "admin",
    name: "后台系统（管理后台）",
    positioning:
      "平台的控制面与运营面：装配 Agent/场景/工具/知识库/模型，调试对话，观测 Trace、用量与评分，管理用户、API Key、技能包与终端应用分发。",
    features: [
      "系统组：概览、管理员（权限点与 Agent 范围）、API 文档（实时契约）、帮助中心。",
      "终端组：用户管理（终端用户与画像）、API Key（业务/App/工作站凭证）、终端应用（多系统安装包分发）。",
      "模型组：Agent 统计（Agent 链路用量与预算）、转发统计（/v1 转发用量与预算）、模型配置（模型管理、路由与默认、阶段/插件/场景覆盖）。",
      "业务组：Agents、MCP 工具（内置/Hub/外部/工具包与分组发布）、技能（技能包）、场景应用、知识库、管道插件（含扩展插件包）、对话调试、对话记录与 Trace、Trace 评分。",
    ],
    usage: [
      "按「快速开始」完成模型 → Agent → 场景 → 装配 → 能力 → 对话验证 → 观测发布。",
      "新场景默认在装配页确认 ①⑥ 已绑定默认插件即可进入对话调试。",
      "对外发布前在 API Key 按最小范围勾选接口、Agent、场景、模型、工具与技能。",
    ],
    boundary:
      "后台不直接执行本地开发任务，也不运行在用户设备上；它提供云端/服务端能力与资源管理，所有客户端都通过同一套对外接口访问。",
  },
  {
    key: "workstation",
    name: "PC 端（Ocean Harness 工作站，Electron）",
    positioning:
      "面向个人的本地 AI 开发工作台：以本地项目目录为工作区，把任务下发给智能体执行，全程可见、可插手、可追溯、可跨天继续。",
    features: [
      "账号：使用后台签发的 API Key 登录（需在 API Key 开启「允许工作站使用」），登录后按 Key 授权拉取默认模型与可用工具/技能。",
      "工作区与会话：左侧新建本地工作区，会话归属工作区；未选工作区的会话进入「最近」。",
      "任务执行：新建任务填目标、选工作区与模型，任务状态为待排队 → 进行中 → 待验收（或等你处理）→ 已验收 / 已取消。",
      "审批与人工交接：工具调用需审批，默认 10 分钟未回应自动拒绝；支持任务排队的插入、调整、取消与继续。",
      "能力中心（技能 · 工具）：技能市场（后台授权的技能包，可安装/更新）、工具市场（按账号授权下发的 MCP 发布组工具）、自定义技能（本地 .skill/.zip 或 HTTPS 包）与自定义 MCP 服务。",
      "插件：查看/启停 DSH 已安装插件、商店插件与社区插件，收藏管理；插件改动在新任务生效，运行中任务拒绝改动。",
      "定时任务：本地计划自动新建会话并执行，关闭窗口后 24 小时内到点补跑，支持立即执行、暂停、编辑与桌面通知。",
      "资料与展示：文件阅读器与交付文件、图片/文件附件、Markdown 与代码高亮渲染、浏览器桥面板（智能体与用户共享同一 pane）、长期记忆同步。",
      "设置：自定义模型（Base URL / 模型 ID / API Key）并测试连接；外观主题、字号、侧栏菜单显示与排序。",
    ],
    usage: [
      "首次打开：在左下账号区用 API Key 登录；或在设置中先添加自定义模型并测试连接。",
      "左侧「新建工作区」选择本地项目目录；点击「＋ 新任务」填写目标、工作区与模型后下发。",
      "在时间线查看思考、工具调用与结果，审批弹窗出现时选择允许一次或拒绝一次。",
      "在「技能 · 工具」的技能市场安装后台授权技能包；在「插件」管理 DSH 插件。",
    ],
    boundary:
      "工作站不是聊天产品：无账号体系、无计费与运营后台；任务状态、工作区、审批与时间线保存在本机（tasks.json、timelines/*.jsonl、secrets.bin）。执行真相在本地 DSH 引擎；与云端只通过 API Key 调用 /v1/me、/v1/models、/v1/chat/completions、/v1/messages、/v1/workstation/skills、/v1/workstation/mcp-tools、/v1/workstation/memory* 与 /open/v1 客户端更新接口，只靠 sessionId ↔ taskId 关联，不复制云端 Agent 会话。",
  },
  {
    key: "app",
    name: "App 端（Android 客户端「海驭」）",
    positioning:
      "Ocean Harness 的 Android 对话客户端：填写一次 API Key 即可切换 Agent/场景、流式聊天、查看历史会话，并支持图片与文件多模态对话及任务组件。",
    features: [
      "API Key 引导与校验：通过 GET /open/v1/agents 校验 Key 并加载可用 Agent/场景；Key 加密存储在本机。",
      "userId 派生规则：userId = ohapp_ + sha256(apiKey.trim()) 前 40 位十六进制，同一 Key 稳定映射同一终端用户。",
      "会话管理：左上角历史抽屉，按 Agent → 场景切换；新建/恢复/重命名/删除历史会话，删除为服务端逻辑删除；断线重连后恢复现场。",
      "流式聊天：SSE 增量文本、执行步骤与状态，可中途停止；断流自动续传；Markdown 渲染。",
      "多模态：拍照、相册多选图片与文件上传（png/jpg/webp/gif、pdf、docx、xlsx、csv、txt、md、json），单条最多 6 个附件 / 3 张图片，单文件 ≤10MB。",
      "媒体与文件：图片点开全屏缩放、长按保存；视频链接内置播放；docx/pdf/xlsx/md/json/txt/csv 可查看/下载。",
      "记忆与「我的」：查看 userId、Key 掩码与服务器地址；记忆页需本机密码解锁；外观主题与背景图；检查更新与关于。",
      "定时任务与任务页：查看/修改/暂停/取消定时任务与执行结果，桌面「任务」小组件展示待做/完成。",
    ],
    usage: [
      "安装后首次打开粘贴后台 API Key（oh_ 开头），点击进入对话。",
      "左上角菜单打开历史抽屉，顶部「我的」查看账号、记忆与退出登录；聊天页右上角新建会话。",
      "底部输入框点「+」选择拍照/相册/文件，上传后随消息发送。",
    ],
    boundary:
      "App 只消费后台的 Open API（/open/v1：health、agents、roles、agent/chat/stream、agent/runs、agent/attachments、sessions、messages、files/sign、vault/reveal、scheduled-tasks、tickets、users/memory、客户端更新接口）。它不包含 Agent/场景/知识库/模型等管理功能，这些都在后台；与 PC 端的主要差异：App 是云端对话客户端（不执行本地代码/工作区任务），而工作站是本地开发工作台（本地任务、工作区、审批与插件，不依赖后台 Agent 会话）。",
  },
];

interface ResourceGuide {
  key: string;
  title: string;
  entry: string;
  what: string;
  why: string;
  steps: string[];
  rules: string[];
  example?: string;
}

const RESOURCE_GUIDES: ResourceGuide[] = [
  {
    key: "skill",
    title: "技能包（SKILL.md zip）",
    entry: "技能",
    what: "以 SKILL.md 压缩包分发的可复用能力包。后台负责上传、校验、上架下架、下载；客户端（工作站）在技能市场下载到本地按需读取。",
    why: "把可复用能力从主服务中解耦，按版本分发到 PC 端，不需要把技能绑定到场景，也不影响后台对话链路；校验在后台异步完成，避免大包阻塞上传请求。",
    steps: [
      "准备 zip，包含 SKILL.md（根目录或一层目录内）；可附带参考文件。",
      "后台「技能 → 上传技能包」选择 zip 并填写版本号（如 1.0.0）。",
      "提交后浏览器直传 OSS，后台异步校验 zip 结构与 SKILL.md；列表状态从「校验中」变为「可用」或「校验失败」并显示原因。",
      "需要升级时点「更新」上传新包：必须 name 一致且 version 高于当前版本。",
      "在「API Key → 可下载技能授权」勾选该技能；工作站登录后在「技能 · 工具 → 技能市场」安装或更新。",
      "可随时上架/下架；下载获取签名链接查看内容。",
    ],
    rules: [
      "zip 最大 25MB；展开总量 ≤100MB；单文件 ≤10MB；条目 ≤500；压缩比 ≤200；禁止符号链接、加密条目与非 store/deflate 压缩。",
      "SKILL.md 必须唯一且位于根目录或一层目录；≤512KB；YAML 头 ≤16KB；必须同时有 YAML 头与正文。",
      "SKILL.md YAML 字段：name（1–64 位 [a-z0-9-]，标识）、description（1–1024 字符）、version（可选，更新时必填且需 x.y.z）、displayName/title（展示名，唯一）。",
      "路径禁止 ..、绝对路径、反斜杠、超 24 层及 Windows 设备名；SKILL.md 必须 UTF-8。",
      "校验失败不会变成可用状态；重新上传或更新会覆盖 pending 记录；服务重启后 pending 行在状态查询时自动重排校验。",
    ],
    example: `skill/
├── SKILL.md      # 唯一，根目录或一层目录
└── reference.md  # 可选

---
name: order-refund-helper
description: 订单退款流程与话术规范
version: 1.0.1
displayName: 订单退款助手
---
（正文：技能说明与使用时机）`,
  },
  {
    key: "app",
    title: "场景应用（规则 + 工具）",
    entry: "场景应用 / 场景详情「应用」页签",
    what: "面向场景的轻量编排包：一段写入数据库的编排规则 + 一组声明的业务工具。安装到场景后补齐工具，规则仅注入计划器。",
    why: "已有 MCP 工具但缺少编排顺序时，用规则引导计划器，无需改代码；规则只影响计划器，不改变守门员与回复收口器，保证可替换插件的稳定性；需要强约束时改用管道插件。",
    steps: [
      "在「MCP 工具」确认要用的工具已注册可用，凭据已配置。",
      "在「场景应用」新建应用：填写名称（唯一）、描述、计划器规则（≤4096 字符）、勾选声明工具。",
      "到场景详情「应用」页签（或应用菜单带场景参数）安装应用，按需启用/停用/卸载。",
      "在「对话调试」验证计划器是否按预期编排。",
    ],
    rules: [
      "规则 ≤4096 字符；是建议性的，不能扩大候选工具范围，也挡不住模型跳步；强约束逻辑做成管道插件。",
      "声明工具必须是已注册可用的业务工具，不能是管道插件、扩展插件包工具或场景暴露生成的工具；保存与安装时都会拒绝。",
      "同一场景内两个应用声明同一工具会 409 冲突；同一应用可安装到多个场景。",
      "安装是幂等追加：手动已绑工具改为归属该应用，新增工具补齐；停用/卸载时释放应用带入工具，原手动绑定还原；应用带入工具不能手动解绑。",
      "同一场景不建议超过 3 个应用；删除应用会解除所有场景的安装。",
    ],
  },
  {
    key: "plugin",
    title: "管道插件（①⑥ 槽位、含扩展插件包）",
    entry: "管道插件",
    what: "六段管道中仅 ① 守门员与 ⑥ 回复收口器可装配实现；管道插件即这两个槽位的可替换实现。平台内置默认插件，管理员也可按 Agent 上传扩展插件包（zip）。",
    why: "②③④⑤ 是平台固定的 ReAct 阶段，保证编排一致性；①⑥ 与业务强相关（前置判断、最终话术/合规），做成可装配槽位并支持按 Agent 上传插件包，客户定制代码无需进主干仓库、免重启热更。",
    steps: [
      "在「管道插件」查看插件归属槽位、交付通道、默认标记与当前生效模型；可为 ①⑥ 插件设置插件级模型。",
      "在同一页「扩展插件包」选择 Agent，上传 zip（含 manifest.yaml，可选 rules.yaml 与入口 .py）。",
      "上传后在列表查看当前版本，可切换版本、启停、导出、查看执行日志、卸载。",
      "到目标场景的「插件」页签或装配页，把对应槽位替换为该插件。",
    ],
    rules: [
      "扩展插件包按 Agent 隔离：目录 <agent_id>/<plugin_id>/<version>/，工具标识 tp_<agent_id>_<plugin_id>，场景绑定只能使用本 Agent 的插件。",
      "zip 只允许平铺文件（禁止子目录）、最大 2MB、单文件 ≤256KB、文件数 ≤20；必须含 manifest.yaml。",
      "manifest 必填 id（[a-z0-9_]{1,24}）、version（x.y.z）、name（≤40）、description（≤200）、requires_core（^x.y.z）、hook（gatekeeper|reply_finalizer）、fail_mode（open|close）；可选 timeout_ms（100..10000）、entry（<纯文件名.py>:<async 函数名>）、config_schema。",
      "含 .py 必须声明 entry；纯 rules 包（无 .py）禁止 entry 且必须带 rules.yaml。",
      "代码只允许导入白名单标准库与插件 SDK（app.tenant_plugins.sdk）；禁止 eval/exec/open/getattr 等调用、模块级可变容器与模块级自启后台任务；函数必须 async，IO 走 ctx.http。",
      "返回值 Pass / Warn(code,message) / Reject(code,message)；Reject 不触发重规划，直接按 code/message 收口；异常/超时按 fail_mode 分流，连续故障触发熔断。",
      "存在场景绑定时不能卸载；卸载后包目录删除，现役版本不受旧上传失败影响。",
      "机制不是安全沙箱，信任边界是后台管理员（需 mcp:manage 权限），只能上传可信代码。",
    ],
    example: `manifest.yaml
id: order_guard
version: 1.0.0
name: 订单守门员
description: 拦截与订单无关的问题
requires_core: "^1.0.0"
hook: gatekeeper
fail_mode: open
timeout_ms: 3000
entry: handler.py:handle

handler.py
from app.tenant_plugins.sdk import Pass, Reject
async def handle(ctx) -> "Pass | Reject":
    if "退款" in ctx.user_message:
        return Pass()
    return Reject(code="OUT_OF_SCOPE", message="仅处理退款问题")`,
  },
  {
    key: "zipkit",
    title: "MCP 工具包（zipkit）",
    entry: "MCP 工具 → MCP 工具包",
    what: "把若干 MCP 工具及依赖打成 zip，由独立 zipkit 服务为每个包创建独立 venv 并拉起子进程，经既有外部 MCP 链路接入全局工具池。",
    why: "包可依赖任意 PyPI 且彼此隔离，崩溃只影响该包；升级、回滚、启停、卸载免重启主服务，工具身份与场景绑定不变；做成可导入形式让运营无需改代码即可扩展工具。",
    steps: [
      "准备包目录：manifest.yaml（必须在根）、可选 requirements.txt、tools/ 等任意子目录与代码。",
      "可选：使用打包脚本按宿主同规则校验并生成 zip；或直接压缩目录（单一外层目录壳会被自动剥离，__MACOSX/.DS_Store 等会被忽略）。",
      "后台「MCP 工具 → MCP 工具包 → 上传工具包」选择 zip 并填备注；上传后返回任务并异步安装（安装、依赖安装、健康探测）。",
      "安装完成后自动以独立进程运行并注册工具；在列表中可启停、重启、切换版本、查看日志、导出、卸载（保留绑定/配置/版本）或清除（需先改绑场景）。",
      "在场景工具页绑定工具标识（ext_<slug>_<工具名>）；若 manifest 声明 config_schema，在工具「配置」中填写密钥（secret 字段加密保存）。",
    ],
    rules: [
      "zip 最大 10MB；单文件 ≤2MB；文件数 ≤50；禁止符号链接、绝对路径、.. 穿越、反斜杠；禁止打入 venv/、__pycache__、.git、node_modules、.staging-*、package.json、state.json。",
      "manifest 必填：id（[a-z0-9_]{1,24}，与包目录一致）、slug（[a-z0-9]{4,8}，全局唯一，安装后永不改）、version（严格 x.y.z）、name（≤40）、description（≤200）、requires_host（^x.y.z，与宿主 CORE_VERSION 兼容）。可选 timeout_ms（1000..60000，默认 15000）、auto_enable（默认 true）、config_schema（type=object 的 JSON Schema）、tools（非空数组）。",
      "每个工具必填：name（[A-Za-z0-9_]{1,60}，包内唯一）、description（≤500）、entry（<模块路径>:<函数名>，即 <模块>:<async 函数名>）、input_schema（type=object 的 JSON Schema）；可选 title、read_only、parallel_safe、result_mode（reference|passthrough，默认 reference）；禁止 crossScenario 字段。",
      "运行契约：async def run(args: dict, secrets: dict) -> dict，返回 {content:[{type:'text',text:...}], structuredContent:{...}, isError:false}；异常或抛错会封装为 isError 信封并写日志。",
      "requirements.txt 受白名单约束：只允许普通包名与版本约束（==/>=/<=/~=/!=/>/< 或逗号分隔），拒绝 git+/http/file:/@/路径，不允许以 - 开头的选项，禁止覆盖运行时依赖（fastmcp、pyyaml）。",
      "工具标识 ext_<slug>_<工具名>；slug 被其他包或外部服务占用会报 409；同一 pkg_id 换 slug 视为新包并被拒绝。",
      "工具包与主服务同属一个系统用户，不是安全沙箱，仅上传可信代码。",
    ],
    example: `my_pkg/
├── manifest.yaml        # 必需，必须在根
├── requirements.txt     # 可选，受白名单约束
└── tools/
    ├── __init__.py
    └── search.py

manifest.yaml
id: my_pkg
slug: mysrch
version: 1.0.0
name: 搜索工具包
description: 示例：keyword 搜索
requires_host: "^1.0.0"
timeout_ms: 15000
config_schema:
  type: object
  required: [api_token]
  properties:
    api_token: {type: string, title: 令牌, secret: true}
tools:
  - name: keyword_search
    title: 关键词搜索
    description: 按关键词搜索文档
    entry: tools.search:run
    input_schema: {type: object, required: [keyword], properties: {keyword: {type: string}}}
    read_only: true
    parallel_safe: true
    result_mode: reference`,
  },
  {
    key: "kb",
    title: "知识库",
    entry: "知识库",
    what: "业务文档的解析、切片、向量化与检索问答；每个知识库自动生成一个 MCP 检索工具，需在场景中绑定。",
    why: "统一处理多种文档与图片，支持多模态向量空间与重排序；入库与重建在后台异步执行并可按阶段查看进度，缺模态时暂停避免静默丢弃信息。",
    steps: [
      "在「模型配置」配置默认向量模型（或为知识库单独选主/副向量模型）。",
      "新建知识库，填写名称、描述、启用状态；描述会进入工具说明。",
      "上传文件（PDF/DOCX/XLSX/MD/TXT 或 PNG/JPG/JPEG/WEBP 图片），后台依次解析、规划切片（智能拆分可选）、向量化、写入索引。",
      "缺模态的图片/文本会暂停待确认，选择丢弃或补齐模型后重试。",
      "配置重排序模型、智能回答 LLM 与智能拆分 LLM，调整 Top K 与语义权重并做召回测试。",
      "到目标场景「工具」页签绑定该知识库自动生成的工具。",
    ],
    rules: [
      "单文件 ≤30MB；文本类缺向量模型会上传被拒；配置主副模型时，主模态为文字或图片才可再配另一种；多模态模型让图文共享空间。",
      "默认 Top K 保存上限 10，测试可临时到 20；语义权重 0 偏关键词、1 偏语义；配置重排序后先取 Top K×5 候选。",
      "智能拆分/智能重切依赖知识库的智能拆分 LLM，需先配置；切换向量模型会触发全部重建索引，重建期间不能上传或删除文件。",
      "PDF 文字基于文本层解析、不做 OCR；文档内嵌图片会抽取向量化；回复模型支持视觉时检索命中图片会直接读图。",
      "删除知识库会清理索引、原文件、图片与场景绑定；删除文件会清理切片与原文件；入库中的文件不能删除。",
    ],
  },
  {
    key: "route",
    title: "模型路由与默认模型",
    entry: "模型配置",
    what: "管理模型端点与调用路由：系统默认、阶段覆盖、插件覆盖（①⑥）、场景覆盖，并支持向量模型与重排序/专用模型。",
    why: "不同阶段对能力/成本要求不同，分层覆盖让未单独配置的调用总有兜底，又可按阶段或场景精确切换；OpenAI 兼容与 Anthropic 兼容协议可同时接入。",
    steps: [
      "「模型管理 → 新增模型」选择厂商/套餐或自定义，填写 Base URL、模型 ID、API Key，按需标记视觉能力、思考控制与单价，执行连通测试。",
      "「路由与默认模型」设置系统默认文本模型与默认向量模型；可选从环境变量导入默认路由。",
      "在「模型配置 → 阶段配置」切换全局或具体场景，可查看各阶段使用的模型和来源。选择场景后，可设置整个场景的模型，也可以单独设置某个阶段。插件模型在「管道插件」维护。",
      "查看路由快照加载状态并手动刷新（刷新会顺带做连通性测试）。",
    ],
    rules: [
      "插件覆盖 > 场景专属阶段 > 整个场景 > 全局阶段 > 系统默认。停用场景专属阶段后，该阶段恢复继承。② 不调用模型，无需配置。",
      "向量模型有文字/图片/多模态三种模态，协议支持 OpenAI 风格 /embeddings 与百炼原生多模态；多模态/图片模型可做双探针。",
      "文本模型可标记视觉能力，收口器据此决定是否传图；思考控制支持 off/low/medium/high 与厂商参数格式。",
      "改模型标识（provider_key）会同步更新路由绑定、知识库、Agent 覆盖与 API Key 白名单；价格优先按官方价目表或环境变量带出，未命中需手动填写或按 0 计。",
      "文本模型和向量模型可开启转发。在 API Key 管理中勾选模型，客户端使用 Ocean 标识。向量请求发送到 /v1/embeddings，用量计入转发统计。",
    ],
  },
  {
    key: "terminal",
    title: "终端应用安装包",
    entry: "终端应用",
    what: "面向终端用户的应用及其多系统安装包分发：每个应用可支持 android / mac / win，按平台+架构管理版本记录与固定下载地址。",
    why: "把客户端更新与安装包托管独立于主服务；固定下载地址与最新版查询无需 API Key，版本以整数 version_code 比较，避免客户端误判。",
    steps: [
      "「终端应用 → 新建应用」填写名称、slug、简介/长描述、包名或 bundle id、支持的操作系统、版本号来源说明，可上传图标。",
      "进入应用详情，按平台与架构「发布新版本」：填展示版本号、version_code、更新内容，并选择对应扩展名安装包。",
      "在详情查看最新版本、固定下载地址（/open/v1/download/apps/{slug}/{platform}/{arch}/latest）与最新版查询接口（/open/v1/apps/{slug}/{platform}/latest）。",
      "需要撤回时对版本下架；重新上架后恢复；对应用整体上架/下架控制对外可用性。",
      "清理应用：完成下架并确认后永久删除版本记录与 OSS 安装包。",
    ],
    rules: [
      "slug 仅小写字母/数字/连字符，2–63 位，以字母或数字开头，唯一且创建后不可修改；应用名称唯一。",
      "支持操作系统 android/mac/win；平台扩展名固定：android→apk、mac→dmg、win→exe；架构：android 仅 any，mac/win 为 any/arm64/x64。",
      "安装包单个 ≤1GB；上传走 OSS 直传并在发布时核对大小与 SHA-256；version_code 唯一比较依据，低于当前最新返回 409，同版本号重传覆盖并重新上架。",
      "版本下架后不再作为最新版本，OSS 文件保留；应用下架后下载与版本查询返回不可用；清理应用不可恢复。",
      "权限：查看 terminal:view，管理 terminal:manage；旧下载路径 /open/v1/download/{platform}/{arch}/latest 仍映射默认应用 haiyu。",
    ],
  },
];

const PERMISSION_ROLES = [
  {
    key: "superuser",
    role: "超级管理员",
    scope: "全部菜单、全部 Agent 与全部数据。",
    note: "管理员账号、API Key 与 API 文档仅超级管理员可见。",
  },
  {
    key: "admin",
    role: "普通管理员",
    scope: "按权限点授权，数据范围限定在分配的 Agent。",
    note: "查看与操作权限分离；场景权限跟随 Agent，越权访问会被拒绝。",
  },
  {
    key: "enduser",
    role: "终端用户",
    scope: "通过业务侧对话产生的使用者，不属于后台账号。",
    note: "对话时自动创建，可维护基本信息与画像，用于运营分析。",
  },
  {
    key: "partner",
    role: "外部业务方",
    scope: "通过 API Key 访问对外接口。",
    note: "可调用接口、可对话 Agent 与场景、Agent 与转发两类每日 Token 限额共同决定其能力边界。",
  },
];

const FAQ: FaqItem[] = [
  {
    key: "slot",
    question: "对话时提示槽位未装配，无法开始对话",
    answer: (
      <ol className="help-list help-list-ordered">
        <li>进入该场景的「插件装配」或场景详情「插件」页签。</li>
        <li>检查 ① 守门员与 ⑥ 回复收口器是否都已绑定实现（新建场景时会自动绑定默认插件）。</li>
        <li>缺少槽位时点击「装载」，或使用「安装默认插件」一次性补齐。</li>
        <li>确认页面提示“可装配槽位已装配完成”后，重新发起对话。</li>
      </ol>
    ),
  },
  {
    key: "model",
    question: "页面提示没有可用的文本模型",
    answer: (
      <ol className="help-list help-list-ordered">
        <li>进入「模型配置 → 模型管理」新增一个文本模型。</li>
        <li>保存前执行连通测试，确认返回连通正常。</li>
        <li>回到「路由与默认模型」，把系统默认设置为该模型。</li>
      </ol>
    ),
  },
  {
    key: "embedding",
    question: "知识库上传被拒绝，提示缺少向量模型",
    answer:
      "先到「模型配置 → 路由与默认模型 → 默认向量模型」配置一个向量模型。若更换了向量模型，已有知识库需要执行“重建索引”才会使用新模型。",
  },
  {
    key: "ingest",
    question: "文件上传后一直处理中或显示失败",
    answer:
      "文件需要依次完成解析、切片与入库，处理时长取决于文件大小与切片方式。可以在文件行查看当前阶段与进度；失败的文件会保留原因，可直接点击“重试”。入库中的文件不能删除，建议等待当前任务结束。",
  },
  {
    key: "smart-chunk",
    question: "智能拆分器或智能重切不可用",
    answer:
      "这两个能力依赖知识库配置的智能拆分 LLM。请先在知识库「管理 → 检索、回答与拆分模型」中配置智能拆分 LLM，并确认文件类型受支持（PDF、DOCX、XLSX、MD、TXT）。",
  },
  {
    key: "trace-missing",
    question: "会话详情里看不到某一轮的 Trace",
    answer:
      "运行中的轮次需要等待结束；开启链路追踪之前产生的历史轮次不会补录 Trace。若当前轮次已结束仍无数据，可稍后刷新或检查链路追踪服务是否可用。",
  },
  {
    key: "delete-user",
    question: "用户管理里的删除按钮不可用",
    answer:
      "该用户仍有对话记录。请先在「对话记录」中删除其关联会话，再回到用户管理删除用户。",
  },
  {
    key: "key-once",
    question: "API Key 创建后没有保存，还能再看到明文吗",
    answer:
      "不能。明文只在创建成功时展示一次。请吊销该 Key 并重新创建，创建后立即复制到业务侧的密钥管理系统中。",
  },
  {
    key: "rate-limit",
    question: "外部调用返回 429",
    answer:
      "通常是该 API Key 的对应每日 Token 限额（Agent 对话或模型转发）已用完。可等待次日额度重置，或在 API Key 编辑中调高对应限额；同时确认业务侧没有异常重试或循环调用。",
  },
  {
    key: "switch-scene",
    question: "对话调试中不能切换 Agent 或场景",
    answer:
      "会话创建后会固定 Agent 与场景，这是为了保证上下文与权限边界一致。需要切换时点击「新会话」，重新选择后开始对话。",
  },
  {
    key: "session-id",
    question: "修改会话 ID 后没有生效",
    answer:
      "输入框修改后必须点击「保存」才会生效。若会话与当前调试用户不匹配，系统会拒绝加载；需要切换 Agent 时请先新建会话。",
  },
  {
    key: "tool-unavailable",
    question: "工具在目录中可见，但对话时没有被调用",
    answer: (
      <ol className="help-list help-list-ordered">
        <li>确认该工具已经绑定到当前场景。</li>
        <li>检查工具是否需要配置凭据，以及凭据是否已保存。</li>
        <li>外部工具（含 ext_ 前缀的 MCP Hub 与 MCP 工具包）还需确认服务已启用、工具已勾选启用，且远端没有下线。</li>
        <li>知识库工具需要对应知识库已完成入库并可检索。</li>
      </ol>
    ),
  },
  {
    key: "price",
    question: "新增模型后价格没有自动带出",
    answer:
      "只有平台价目表覆盖的模型会自动带出价格；未命中时需要手动填写输入与输出单价。Token Plan、Coding Plan 等订阅套餐按 0 计，不填按量单价。",
  },
  {
    key: "upload-limit",
    question: "知识库支持哪些文件和大小",
    answer:
      "支持 PDF、DOCX、XLSX、MD、TXT 与 PNG/JPG/WEBP 图片，单文件不超过 30MB；PDF/DOCX/XLSX 内嵌图片会抽取后向量化。PDF 文字仍基于文本层解析，不做 OCR；扫描件可走图片向量，但图片里的文字不会被识别成文本。",
  },
  {
    key: "attachment-fail",
    question: "附件上传失败或提示对象存储未配置",
    answer:
      "附件能力依赖平台对象存储配置，未开启时上传会报错，请联系平台管理员开启。同时确认：单文件不超过 10MB，单条消息最多 6 个附件（图片最多 3 张），格式在支持范围内。",
  },
  {
    key: "vision",
    question: "上传了图片，但模型没有读图",
    answer:
      "确认场景实际使用的回复模型已标记视觉能力（模型管理中的「图片」标记），且路由指向该模型。模型不支持视觉时只会传递文件链接，不会读取图片内容。",
  },
  {
    key: "memory",
    question: "助手没有记住用户信息，或想关闭记忆",
    answer:
      "记忆抽取在轮次结束后异步进行，后续轮次才会生效。请在场景表单确认已开启「启用用户记忆抽取」，且所需画像类别已勾选；身份、健康、财务、凭证、敏感属性五类默认拒抽。需要清除时，可在用户管理维护画像，或通过对外记忆接口删除。",
  },
  {
    key: "ws-cancel",
    question: "WebSocket 断线后当前轮次被取消",
    answer:
      "这是 WebSocket 通道的设计：连接断开会取消当前轮次。需要断线续看、弱网长回答的场景，请改用运行任务（先创建运行再订阅 SSE 事件），断线后凭 Last-Event-ID 续订，事件保留 7 天。",
  },
  {
    key: "business-id",
    question: "对话调试提示选择 API Key 作用域",
    answer:
      "后台对话调试的调试用户以业务 ID（admin:管理员 ID）表示，必须选择 API Key 作用域来解析为平台用户；默认使用内置的「后台调试（内部）」，也可切换为某个真实 Key 以复现其下的线上用户。",
  },
  {
    key: "skill-package",
    question: "技能包上传后显示校验失败，或更新被拒绝",
    answer: (
      <ol className="help-list help-list-ordered">
        <li>确认 zip 内含唯一的 SKILL.md（根目录或一层目录内），且同时有 YAML 头（--- 包围）与正文。</li>
        <li>确认 YAML 中 name 符合 [a-z0-9-] 且 1–64 位、description 不为空且 ≤1024 字符；展示名不能与其他技能重复。</li>
        <li>更新已有技能包时，包内 name 必须与当前技能标识一致，version 必须填写为 x.y.z 且严格高于当前版本。</li>
        <li>确认 zip ≤25MB、展开总量 ≤100MB、单文件 ≤10MB、条目 ≤500、无符号链接/加密条目/异常压缩比。</li>
        <li>查看详情里的「校验错误」字段获取具体原因，修正后重新上传即可。</li>
      </ol>
    ),
  },
  {
    key: "skill-invisible",
    question: "工作站技能市场看不到后台的技能包",
    answer:
      "技能包需要同时满足：校验状态为可用、处于上架状态，并且当前登录工作站使用的 API Key 在「可下载技能授权」中勾选了该技能包。修改授权后在工作站重新进入「技能 · 工具 → 技能市场」刷新。",
  },
  {
    key: "zipkit-upload",
    question: "MCP 工具包上传或安装失败",
    answer: (
      <ol className="help-list help-list-ordered">
        <li>确认 zip 根目录存在 manifest.yaml；单一外层目录壳会被自动剥离，__MACOSX、.DS_Store 会被忽略。</li>
        <li>检查 manifest 必填项：id（[a-z0-9_]，1–24 位）、slug（[a-z0-9]，4–8 位）、version（x.y.z）、name（≤40）、description（≤200）、requires_host（^x.y.z）、非空 tools。</li>
        <li>每个工具需 name、description（≤500）、entry（模块:async 函数）、input_schema（type=object）；禁止 crossScenario。</li>
        <li>确认 requirements.txt 只写普通包名和版本约束，不包含 git+/http/file:/路径或以 - 开头的选项，也不要自行声明 fastmcp/pyyaml。</li>
        <li>确认 zip ≤10MB、单文件 ≤2MB、文件数 ≤50，且没有 venv/__pycache__/.git/node_modules 等禁入目录。</li>
        <li>安装是异步任务，可在列表查看状态与错误；若 slug 已被其他包或外部服务占用会返回 409。</li>
      </ol>
    ),
  },
  {
    key: "zipkit-clear",
    question: "MCP 工具包无法清除或卸载后场景绑定异常",
    answer:
      "清除（purge）会删除服务行、工具行与配置，若工具仍被场景绑定会返回 409，请先在相关场景工具页改绑或解绑。普通「卸载」只停用进程并保留绑定、密钥与版本目录，可重新上传恢复。工具包正在被外部独立服务承载时，确认 zipkit 服务已启用。",
  },
  {
    key: "tenant-plugin",
    question: "扩展插件包上传失败或无法卸载",
    answer:
      "扩展插件包 zip 只允许平铺文件（禁止子目录），≤2MB、单文件 ≤256KB、文件数 ≤20，必须含 manifest.yaml；hook 只能是 gatekeeper 或 reply_finalizer；纯 rules 包必须带 rules.yaml 且不能写 entry；含 .py 必须声明 entry，代码只能使用白名单标准库与插件 SDK，且不能有模块级可变容器或自启后台任务。存在场景绑定时不能卸载，请先在场景插件页改绑。",
  },
  {
    key: "terminal-release",
    question: "终端应用版本发布被拒绝，或客户端不提示更新",
    answer:
      "版本号 version_code 是唯一比较依据，只能持平或上升，低于当前最新返回 409（同版本号重传会覆盖）；Android 的 version_code 必须与客户端构建的 versionCode 一致，工作站由 x.y.z 自动换算。平台扩展名需匹配：android→apk（架构 any）、mac→dmg、win→exe（架构 any/arm64/x64）。发布时会核对上传文件大小与 SHA-256，需等待直传完成。应用下架后下载和版本查询返回不可用；版本下架后不再作为最新。",
  },
  {
    key: "terminal-cleanup",
    question: "终端应用无法清理",
    answer:
      "清理是永久删除：会删除该应用全部版本记录与 OSS 安装包，不可恢复。若应用仍在架（is_active=true）会返回 409，需先下架并确认二次提示后才能清理。",
  },
  {
    key: "workstation-login",
    question: "工作站登录提示 403 或拉不到模型",
    answer:
      "工作站的 API Key 必须在后台开启「允许工作站使用」，否则 /v1/me 等接口返回 403；同时确认该 Key 在「可转发的模型」中勾选了模型，工作站登录后会按授权拉取默认模型。若需要下载技能包，还需在「可下载技能授权」勾选技能。",
  },
  {
    key: "app-key",
    question: "Android App 提示无可用 Agent/场景或接口 403",
    answer:
      "App 使用的 API Key 至少需勾选：openListAgents、openListAgentRoles、openStreamAgentReply、openListUserSessions、openListSessionMessages、openDeleteUserSession、openUploadAgentAttachment；会话置顶/重命名/批量删除还需 openPinUserSession、openRenameUserSession、openBatchDeleteUserSessions（工作站 OhChat 同样使用这些接口）。并在「可对话的 Agent」与「可对话的场景」中授权至少一个 Agent 及其场景。Key 的同一份 SHA-256 派生出固定 userId，换 Key 即换终端用户。",
  },
  {
    key: "mcp-group",
    question: "MCP 发布组对外调用返回 403 或工具不可用",
    answer:
      "发布组仅超级管理员可管理；需启用发布组且其中至少绑定一个工具。调用 /v1/mcp/{组 ID} 的 Key 必须在「可调用 MCP 工具」中按发布组勾选对应工具；组被停用或工具被移出授权会返回 403/不可用。",
  },
];

const MENU_DESIGN: Record<string, string> = {
  dashboard: "把平台规模、Token 消耗与最近会话集中在一屏，帮助管理员快速判断是否需要进入各业务模块排查。",
  usage: "Token 成本按 Agent 链路单独核算，并与 /v1 转发口径分离，避免外部业务消耗干扰 Agent 运营分析。",
  relay: "对外模型转发的用量与限额独立成页，便于按 Key / 模型核算成本并设置预算告警，超限拦截交给 API Key 限额。",
  agents: "Agent 作为助手容器统一承载身份与模型覆盖，让多个场景共享基础设定，减少重复配置。",
  scenarios: "场景是真正装配与对话单元；①⑥ 做成可替换槽位、②③④⑤ 固定内置，兼顾业务定制与编排稳定性。",
  tools: "工具来源很多，统一到一张目录并区分内置 / Hub / 外部 / 工具包，避免重复注册；凭据加密与按场景绑定保证最小暴露。",
  plugins: "只有 ①⑥ 与业务强相关，开放为可装配槽位并支持按 Agent 上传扩展插件包，客户定制代码不进主干且免重启热更。",
  models: "系统默认兜底 + 阶段 / 插件 / 场景分层覆盖，既保证任何调用都有模型可用，又允许按环节精确切换成本与能力。",
  knowledge: "文档入库异步执行、缺模态先暂停确认，避免静默丢信息；检索工具自动生成并需显式绑定，保证场景可控。",
  skills: "技能包通过 zip + SKILL.md 标准化分发并异步校验，不参与后台对话链路，把能力供给与运行时解耦。",
  apps: "已有 MCP 工具缺编排时，用规则引导计划器即可，无需改代码；规则只进计划器，不破坏 ①⑥ 可替换性。",
  terminals: "客户端安装包托管独立于主服务，固定下载地址与整数版本号让客户端稳定判断更新，上下架可随时撤回。",
  users: "终端用户由对话自动创建并按 Agent 范围隔离可见性，画像查看与维护用于个性化服务与合规删除。",
  chat: "在后台直接验证整条管道、工具与知识库效果；会话创建后固定 Agent/场景保证上下文与权限边界一致。",
  sessions: "每轮消息与 Trace 可回放，把模型选择、工具调用与耗时问题定位到具体节点。",
  "trace-scores": "用量化评分汇总失败、超时、重规划与低分链路，帮助运营快速定位需要回归的问题。",
  "admin-users": "权限点与 Agent 范围分离管理，查看与操作权限联动收敛，避免越权访问数据。",
  "api-keys": "外部业务、移动端与工作站统一用 Key 收口鉴权，把接口、Agent、场景、模型、工具、技能与每日限额细化到每把 Key。",
  "api-docs": "契约由当前对外路由实时生成，避免帮助文档与接口实现脱节。",
};

const HELP_AUDIT_LOG = [
  {
    item: "技能",
    verdict: "过时",
    conclusion: "原文称「只读查看提示词块、不再参与对话链路、后续作为工作站技能包」。实际已实现技能包上传（zip + SKILL.md）、异步校验、上架/下架、更新（版本严格递增）、下载与 API Key「可下载技能授权」；工作站技能市场可安装/更新。已按实现重写。",
  },
  {
    item: "管道插件",
    verdict: "过时",
    conclusion: "原文仅描述 ①⑥ 槽位与插件模型。实际新增「扩展插件包」：按 Agent 隔离、zip 平铺、manifest/rules/入口 py、AST 白名单 lint、版本切换/启停/导出/日志/卸载、场景绑定限制。已补充。",
  },
  {
    item: "MCP 工具",
    verdict: "过时",
    conclusion: "原文未覆盖「MCP 分组发布管理」与 /v1/mcp/{组 ID} 对外发布，也未说明工具包（zipkit）的版本/安装状态、OAuth 外部服务与工具标识 ext_<slug>_<工具名>。已补充。",
  },
  {
    item: "终端应用",
    verdict: "缺失",
    conclusion: "侧边栏新增「终端应用」菜单（android/mac/win、安装包 apk/dmg/exe、version_code 只升不降、应用/版本上下架、清理规则、固定下载地址与最新版本查询接口）。已新增菜单说明、概念与资源章节。",
  },
  {
    item: "场景与装配",
    verdict: "错误",
    conclusion: "原文写场景详情有「技能」页签可绑定技能；实际场景详情页签为概览/工具/插件/应用，技能不再绑定场景。场景表单新增「暴露为 MCP 工具」配置（ag_<slug>_run/submit、ag_task_status）。已更正。",
  },
  {
    item: "API Key",
    verdict: "过时",
    conclusion: "原文只列接口/Agent/场景/限额。实际新增：可调用 MCP 工具（按发布组）、可下载技能授权、可转发的模型、允许工作站使用、允许控制思考强度、重置密钥；限额单位 k/M。已补充。",
  },
  {
    item: "知识库",
    verdict: "过时",
    conclusion: "原文缺少图片文件类型补充、Top K 保存上限 10 / 测试 20、重排序 Top K×5 候选、智能拆分开关与重建期间禁上传/删除等规则。已按代码补齐。",
  },
  {
    item: "三端总览",
    verdict: "缺失",
    conclusion: "原文未说明 PC 端（Ocean Harness 工作站，Electron）与 Android App（海驭）的功能、使用方式及与后台边界。已新增独立章节并纳入目录与搜索索引。",
  },
  {
    item: "可导入与分发资源",
    verdict: "缺失",
    conclusion: "原文仅有场景应用章节。已新增技能包、场景应用、管道插件、MCP 工具包、知识库、模型路由、终端应用安装包七类资源的定位/动机/步骤/规则（含 manifest、运行契约与示例）。",
  },
  {
    item: "开发者接入 / 权限",
    verdict: "过时",
    conclusion: "补充 /v1 模型转发、/v1 工作站接口、客户端更新与下载、定时任务/抢票/Vault 能力；权限点按组列出，明确需选择 Agent 范围的权限集合与超级管理员独享能力。",
  },
  {
    item: "更新日期",
    verdict: "缺失",
    conclusion: "原页面无更新日期。已在页面头部与页脚展示更新日期，并在代码中以 HELP_UPDATED_AT 常量维护。",
  },
  {
    item: "其余菜单（概览/统计/Agents/场景应用/用户/对话/记录/评分/管理员/API 文档）",
    verdict: "正确",
    conclusion: "与当前代码实现一致，保留并微调措辞以匹配实际界面标签。",
  },
];

const GLOSSARY: GlossaryRow[] = [
  { key: "agent", term: "Agent", meaning: "助手容器，定义助手的总体身份、提示词与默认模型。" },
  { key: "scenario", term: "场景（Scenario）", meaning: "实际对话单元，承载提示词、欢迎语与全部装配关系。" },
  { key: "slot", term: "槽位", meaning: "管道中可装配插件的位置。① 守门员与 ⑥ 回复收口器为可装配槽位。" },
  { key: "builtin", term: "内置阶段", meaning: "② 筛选、③ 计划、④ 执行、⑤ 审查，由平台固定提供，无需装配。" },
  { key: "assembly", term: "装配", meaning: "把工具、场景应用或 ①⑥ 管道插件绑定到场景，使它们参与该场景的对话；技能包不参与后台装配。" },
  { key: "mcp-tool", term: "MCP 工具", meaning: "模型可调用的能力单元，来源包括内置、知识库与外部服务。" },
  { key: "result-mode", term: "结果模式", meaning: "工具结果的交付方式：需大模型整理，或可直接返回。" },
  { key: "skill", term: "技能包", meaning: "以 SKILL.md zip 分发的可复用能力，由后台校验、上架并经 API Key 授权给工作站下载安装。" },
  { key: "skill-slug", term: "技能标识（slug）", meaning: "取自 SKILL.md 的 name 字段，1–64 位小写字母/数字/连字符；更新技能包时不可改变。" },
  { key: "zipkit", term: "MCP 工具包", meaning: "以 zip 分发的 Python MCP 工具包（manifest.yaml + 代码 + 可选 requirements），独立进程与独立 venv 运行，工具标识 ext_<slug>_<工具名>。" },
  { key: "tenant-plugin", term: "扩展插件包", meaning: "按 Agent 隔离上传的 ①⑥ 槽位插件 zip 包，免重启热更，工具标识 tp_<agent_id>_<plugin_id>。" },
  { key: "terminal-app", term: "终端应用", meaning: "可分发安装包的客户端应用（android/mac/win），按平台、架构与 version_code 管理版本和下载地址。" },
  { key: "version-code", term: "version_code", meaning: "安装包版本的唯一比较依据，整数；只能持平或上升，客户端仅在线上值高于本机时提示更新。" },
  { key: "skill-auth", term: "可下载技能授权", meaning: "API Key 中的技能授权列表，决定工作站技能市场可见并可下载安装的技能包。" },
  { key: "workstation-flag", term: "允许工作站使用", meaning: "API Key 的开关；关闭时工作站登录与 /v1 工作站接口返回 403。" },
  { key: "mcp-group", term: "MCP 发布组", meaning: "超级管理员把工具编组后通过 /v1/mcp/{组 ID} 对外提供的 MCP 服务，可按 Key 勾选授权。" },
  { key: "app", term: "应用（App）", meaning: "面向 App 场景的定制包：一段编排规则 + 一组 MCP 工具，规则只注入计划器引导编排。" },
  { key: "app-rules", term: "应用规则", meaning: "应用注入计划器的编排引导正文，单应用不超过 4KB，属于建议性而非强制约束。" },
  { key: "kb", term: "知识库", meaning: "业务文档的入库、切片与检索配置，自动生成检索工具。" },
  { key: "chunk", term: "切片", meaning: "文档入库时被拆分出的可检索片段。" },
  { key: "recall", term: "召回", meaning: "根据用户问题从知识库中找出相关片段的过程。" },
  { key: "top-k", term: "Top K", meaning: "一次检索返回的片段数量上限。" },
  { key: "semantic", term: "语义权重", meaning: "混合检索中语义匹配所占的比重，越高越偏向语义相似。" },
  { key: "rerank", term: "重排序", meaning: "对初步召回的候选片段再次排序，提高相关性。" },
  { key: "route", term: "模型路由", meaning: "不同调用链路使用哪个模型的规则，支持分层覆盖。" },
  { key: "override", term: "场景覆盖", meaning: "为整个场景指定模型，优先级高于全局阶段，低于该场景单独设置的阶段。" },
  { key: "trace", term: "Trace", meaning: "一轮对话的执行链路记录，包含节点、模型调用、工具调用与耗时。" },
  { key: "token", term: "Token", meaning: "模型处理文本的计量单位，用于用量统计与费用估算。" },
  { key: "api-key", term: "API Key", meaning: "外部业务方访问平台能力的凭证，可限制接口、Agent、场景与每日用量。" },
  { key: "run", term: "运行（Run）", meaning: "一次可订阅、可取消、可断线续看的对话任务。" },
  { key: "user-id", term: "userId", meaning: "业务侧终端用户标识，同一 Key 下稳定映射到同一终端用户。" },
  { key: "role-id", term: "roleId", meaning: "对外接口中的场景标识，对应后台的场景。" },
  { key: "session-id", term: "sessionId", meaning: "多轮对话的会话标识，用于保持上下文与查询历史。" },
  { key: "user-memory", term: "用户记忆", meaning: "平台自动抽取合并的用户基本信息与画像条目，注入对话实现个性化回复，抽取范围按场景控制。" },
  { key: "attachment", term: "对话附件", meaning: "用户在对话中上传的图片/文件，存于对象存储，以 key 携带进对话，过期链接可重签。" },
  { key: "toolpack", term: "MCP Hub", meaning: "搜索、地图、出行、购物、主机监控等平台自带的工具集，以 OH Hub 独立服务接入，工具标识带 ext_ 前缀。" },
  { key: "display", term: "执行过程", meaning: "轮次运行中实时推送的阶段步骤与思考块，需场景开启「展示执行过程」。" },
  { key: "resume", term: "断线续传", meaning: "SSE 携带事件序号，断线后凭 Last-Event-ID 从最后事件继续订阅，运行不中止，事件保留 7 天。" },
  { key: "vision", term: "视觉能力", meaning: "模型直接读取图片内容的能力，收口器按模型标记决定是否传图。" },
  { key: "followup", term: "追问证据", meaning: "用户以序号或指代追问前文时，平台自动解析目标并抓取对应证据的机制。" },
];

const FAQ_SEARCH_TEXT: Record<string, string> = {
  slot: "槽位未装配 守门员 回复收口器 插件装配 安装默认插件 409",
  model: "没有可用文本模型 模型管理 连通测试 系统默认",
  embedding: "向量模型 上传被拒绝 重建索引",
  ingest: "文件处理中 失败 解析 切片 向量化 重试 入库",
  "smart-chunk": "智能拆分 智能重切 智能回答 PDF DOCX XLSX MD TXT",
  "trace-missing": "Trace 看不到 运行中 历史轮次 链路追踪",
  "delete-user": "用户删除 对话记录 关联会话",
  "key-once": "API Key 明文 创建 保存 吊销 重新创建",
  "rate-limit": "429 每日 Token 限额 额度 重试",
  "switch-scene": "切换 Agent 场景 新会话 固定",
  "session-id": "会话 ID 用户 ID 保存 不匹配",
  "tool-unavailable": "工具没有被调用 绑定 凭据 外部工具 ext_ MCP Hub 工具包 下线 知识库入库",
  price: "价格 自动带出 价目表 输入输出单价 订阅套餐",
  "upload-limit": "文件格式 大小 30MB PDF DOCX XLSX MD TXT OCR",
  "attachment-fail": "附件上传失败 对象存储未配置 10MB 6个 图片3张 用户ID",
  vision: "图片没有读图 视觉能力 图片标记 路由",
  memory: "记忆没有记住 抽取 画像类别 敏感拒抽 关闭 清空",
  "ws-cancel": "WebSocket 断线 取消 运行任务 Last-Event-ID 续传 7天",
  "business-id": "业务ID API Key 作用域 解析 u_ x_ 内部ID",
  "skill-package": "技能包 校验失败 更新被拒 SKILL.md name version 版本号 zip 25MB",
  "skill-invisible": "技能市场 看不到 可下载技能授权 上架 校验状态 工作站",
  "zipkit-upload": "MCP 工具包 zipkit 上传失败 安装失败 manifest slug tools requirements 10MB",
  "zipkit-clear": "MCP 工具包 清除 卸载 409 场景绑定 purge",
  "tenant-plugin": "扩展插件包 上传失败 卸载 hook gatekeeper reply_finalizer rules.yaml entry 2MB",
  "terminal-release": "终端应用 版本发布 409 version_code apk dmg exe 不提示更新 架构",
  "terminal-cleanup": "终端应用 清理 无法 在架 下架 409 不可恢复",
  "workstation-login": "工作站 登录 403 允许工作站使用 模型 技能包",
  "app-key": "Android App API Key 权限 openListAgents openStreamAgentReply 403 userId",
  "mcp-group": "MCP 发布组 403 工具不可用 /v1/mcp 授权",
};

function buildSearchIndex(): SearchEntry[] {
  const entries: SearchEntry[] = [];

  entries.push({
    key: "overview",
    title: "平台简介",
    sectionTitle: "平台简介",
    sectionId: "overview",
    targetId: "overview",
    text: [OVERVIEW_DESCRIPTION, ...CAPABILITIES.map((item) => `${item.title} ${item.description}`)].join(
      " ",
    ),
  });

  CLIENT_SURFACES.forEach((item) => {
    entries.push({
      key: `client-${item.key}`,
      title: item.name,
      sectionTitle: "三端总览",
      sectionId: "clients",
      targetId: `client-${item.key}`,
      text: [item.positioning, ...item.features, ...item.usage, item.boundary].join(" "),
    });
  });

  RESOURCE_GUIDES.forEach((item) => {
    entries.push({
      key: `resource-${item.key}`,
      title: item.title,
      sectionTitle: "可导入与分发资源",
      sectionId: "resources",
      targetId: `resource-${item.key}`,
      text: [item.what, item.why, ...item.steps, ...item.rules].join(" "),
    });
  });

  CONCEPTS.forEach((item, index) => {
    entries.push({
      key: `concept-${index}`,
      title: item.title,
      sectionTitle: "核心概念",
      sectionId: "concepts",
      targetId: `help-concept-${index}`,
      text: [item.summary, ...item.points].join(" "),
    });
  });

  PIPELINE_STAGES.forEach((stage) => {
    entries.push({
      key: `stage-${stage.key}`,
      title: `${stage.no} ${stage.name}`,
      sectionTitle: "核心概念 · 六段管道",
      sectionId: "concepts",
      targetId: "concepts",
      text: `${stage.duty} ${stage.assembly}`,
    });
  });

  QUICK_START.forEach((step, index) => {
    entries.push({
      key: `quick-${index}`,
      title: step.title,
      sectionTitle: "快速开始",
      sectionId: "quick-start",
      targetId: "quick-start",
      text: `${step.description} ${step.check}`,
    });
  });

  MENU_GUIDE.forEach((menu) => {
    entries.push({
      key: `menu-${menu.key}`,
      title: menu.title,
      sectionTitle: "功能指南",
      sectionId: "menus",
      targetId: `menu-guide-${menu.key}`,
      menuKey: menu.key,
      text: [menu.purpose, MENU_DESIGN[menu.key] ?? "", ...menu.actions, menu.note ?? ""].join(" "),
    });
  });

  WORKFLOWS.forEach((workflow) => {
    entries.push({
      key: `workflow-${workflow.key}`,
      title: workflow.title,
      sectionTitle: "典型使用方案",
      sectionId: "workflows",
      targetId: `workflow-${workflow.key}`,
      text: [workflow.audience, ...workflow.steps, workflow.outcome].join(" "),
    });
  });

  entries.push({
    key: "apps-overview",
    title: "场景应用",
    sectionTitle: "应用",
    sectionId: "apps",
    targetId: "apps",
    text: [
      "应用 规则 工具 计划器 安装 卸载 归属 app planner_rules tool_ids 4KB",
      ...APP_RULES,
      ...APP_BOUNDARIES.map((row) => `${row.aspect} ${row.detail}`),
      ...APP_WRITING_STEPS.map((step) => `${step.title} ${step.detail}`),
    ].join(" "),
  });

  entries.push({
    key: "developers",
    title: "开发者接入",
    sectionTitle: "开发者接入",
    sectionId: "developers",
    targetId: "developers",
    text: "API Key 鉴权 非流式对话 流式对话 运行任务 WebSocket 多轮对话 Agent 场景目录 历史会话 消息 附件上传 重签 用户解析 记忆查看删除 会话删除 健康检查 agentId roleId userId message sessionId runId offset limit total hasMore step thinking Last-Event-ID 断线续传 401 403 404 409 429",
  });

  entries.push({
    key: "permissions",
    title: "权限与数据范围",
    sectionTitle: "权限与数据范围",
    sectionId: "permissions",
    targetId: "permissions",
    text: PERMISSION_ROLES.map((role) => `${role.role} ${role.scope} ${role.note}`).join(" "),
  });

  entries.push({
    key: "security",
    title: "安全与合规建议",
    sectionTitle: "安全与合规建议",
    sectionId: "security",
    targetId: "security",
    text: "一业务一 Key 最小权限 定期轮换 吊销 凭据只留在服务端 数据最小化 权限最小化 预算告警 及时回收 管理员账号",
  });

  FAQ.forEach((item) => {
    entries.push({
      key: `faq-${item.key}`,
      title: item.question,
      sectionTitle: "常见问题",
      sectionId: "faq",
      targetId: `faq-${item.key}`,
      faqKey: item.key,
      text: [item.question, FAQ_SEARCH_TEXT[item.key] ?? ""].join(" "),
    });
  });

  GLOSSARY.forEach((row) => {
    entries.push({
      key: `glossary-${row.key}`,
      title: row.term,
      sectionTitle: "术语表",
      sectionId: "glossary",
      targetId: "glossary",
      text: row.meaning,
    });
  });

  entries.push({
    key: "audit",
    title: "文档核对记录",
    sectionTitle: "文档核对记录",
    sectionId: "audit",
    targetId: "audit",
    text: `更新日期 ${HELP_UPDATED_AT} ` + HELP_AUDIT_LOG.map((row) => `${row.item} ${row.verdict} ${row.conclusion}`).join(" "),
  });

  return entries;
}

const SEARCH_INDEX = buildSearchIndex();

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function Highlight({ text, keyword }: { text: string; keyword: string }) {
  const terms = keyword.trim().split(/\s+/).filter(Boolean);
  if (!terms.length) return <>{text}</>;
  const pattern = new RegExp(`(${terms.map(escapeRegExp).join("|")})`, "gi");
  return (
    <>
      {text.split(pattern).map((part, index) =>
        terms.some((term) => part.toLowerCase() === term.toLowerCase()) ? (
          <mark key={index}>{part}</mark>
        ) : (
          <span key={index}>{part}</span>
        ),
      )}
    </>
  );
}

function makeSnippet(text: string, keyword: string): string {
  const trimmed = text.trim();
  const term = keyword.trim().split(/\s+/).filter(Boolean)[0]?.toLowerCase();
  if (!term) return trimmed.slice(0, 90);
  const index = trimmed.toLowerCase().indexOf(term);
  if (index < 0) return `${trimmed.slice(0, 90)}${trimmed.length > 90 ? "…" : ""}`;
  const start = Math.max(0, index - 24);
  const end = Math.min(trimmed.length, index + term.length + 56);
  return `${start > 0 ? "…" : ""}${trimmed.slice(start, end)}${end < trimmed.length ? "…" : ""}`;
}

function HelpSection({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div id={id} className="help-section">
      <Card className="section-card" title={title}>
        {description ? (
          <Typography.Paragraph className="help-section-desc">{description}</Typography.Paragraph>
        ) : null}
        {children}
      </Card>
    </div>
  );
}

function ActionList({ items }: { items: string[] }) {
  return (
    <ul className="help-list">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

export function HelpPage() {
  const [tocCollapsed, setTocCollapsed] = useState(() =>
    window.matchMedia("(max-width: 991px)").matches,
  );
  const [keyword, setKeyword] = useState("");
  const [activeSection, setActiveSection] = useState("overview");
  const [menuOpenKeys, setMenuOpenKeys] = useState<string[]>([]);
  const [faqOpenKeys, setFaqOpenKeys] = useState<string[]>([]);

  const searchResults = useMemo(() => {
    const terms = keyword.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!terms.length) return [];
    return SEARCH_INDEX.map((entry) => {
      const title = entry.title.toLowerCase();
      const section = entry.sectionTitle.toLowerCase();
      const text = entry.text.toLowerCase();
      const haystack = `${title} ${section} ${text}`;
      if (!terms.every((term) => haystack.includes(term))) return { entry, score: -1 };
      let score = 0;
      for (const term of terms) {
        if (title === term) score += 100;
        else if (title.includes(term)) score += 40;
        if (section.includes(term)) score += 12;
        if (text.includes(term)) score += 4;
      }
      return { entry, score };
    })
      .filter((item) => item.score >= 0)
      .sort((a, b) => b.score - a.score || a.entry.title.length - b.entry.title.length)
      .slice(0, 24)
      .map((item) => item.entry);
  }, [keyword]);

  useEffect(() => {
    const sections = TOC.map((item) => document.getElementById(item.key)).filter(
      (node): node is HTMLElement => node instanceof HTMLElement,
    );
    if (!sections.length) return;
    const observer = new IntersectionObserver(
      (records) => {
        const visible = records
          .filter((record) => record.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActiveSection(visible[0].target.id);
      },
      { rootMargin: "-92px 0px -68% 0px", threshold: [0, 1] },
    );
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const hash = window.location.hash.replace("#", "");
    if (!hash || !TOC.some((item) => item.key === hash)) return;
    const timer = window.setTimeout(() => {
      document.getElementById(hash)?.scrollIntoView({ block: "start" });
      setActiveSection(hash);
    }, 180);
    return () => window.clearTimeout(timer);
  }, []);

  const scrollToSection = (id: string) => {
    const target = document.getElementById(id);
    if (!target) return;
    target.scrollIntoView({ behavior: "smooth", block: "start" });
    window.history.replaceState(null, "", `#${id}`);
    setActiveSection(id);
  };

  const openSearchResult = (entry: SearchEntry) => {
    setKeyword("");
    if (entry.menuKey) {
      const key = entry.menuKey;
      setMenuOpenKeys((prev) => (prev.includes(key) ? prev : [...prev, key]));
    }
    if (entry.faqKey) {
      const key = entry.faqKey;
      setFaqOpenKeys((prev) => (prev.includes(key) ? prev : [...prev, key]));
    }
    window.setTimeout(() => {
      const target =
        document.getElementById(entry.targetId) ?? document.getElementById(entry.sectionId);
      if (!target) return;
      target.scrollIntoView({ behavior: "smooth", block: "start" });
      target.classList.add("help-flash");
      window.setTimeout(() => target.classList.remove("help-flash"), 1800);
      window.history.replaceState(null, "", `#${entry.sectionId}`);
      setActiveSection(entry.sectionId);
    }, 160);
  };

  const heroStats = [
    { label: "章节", value: TOC.length },
    { label: "菜单说明", value: MENU_GUIDE.length },
    { label: "常见问题", value: FAQ.length },
    { label: "术语", value: GLOSSARY.length },
  ];

  return (
    <div className="help-page">
      <PageHeader
        title="帮助中心"
        subtitle={`Ocean Harness 装配式 Agent 编排平台 · 功能说明、操作指南与接入参考 · 更新日期 ${HELP_UPDATED_AT}`}
      />

      <div className="help-hero">
        <div className="help-hero-main">
          <Space size={8} wrap>
            <Tag className="help-hero-tag">使用文档</Tag>
            <Tag color="blue">更新日期：{HELP_UPDATED_AT}</Tag>
          </Space>
          <Typography.Title level={3}>从第一个 Agent 到对外接入</Typography.Title>
          <Typography.Paragraph>
            按“配置模型 → 创建 Agent → 创建场景 → 装配能力 → 对话验证 → 对外发布”的顺序，快速搭建并运营你的智能助手。
          </Typography.Paragraph>
          <Space wrap className="help-hero-actions">
            <Button
              type="primary"
              icon={<RocketOutlined />}
              onClick={() => scrollToSection("quick-start")}
            >
              快速开始
            </Button>
            <Button icon={<BookOutlined />} onClick={() => scrollToSection("menus")}>
              功能指南
            </Button>
            <Button icon={<ApiOutlined />} onClick={() => scrollToSection("developers")}>
              开发者接入
            </Button>
          </Space>
        </div>
        <div className="help-hero-side">
          {heroStats.map((item) => (
            <div className="help-hero-stat" key={item.label}>
              <strong>{item.value}</strong>
              <span>{item.label}</span>
            </div>
          ))}
        </div>
      </div>

      <Alert
        type="info"
        showIcon
        className="help-scope-alert"
        message="文档范围说明"
        description="本页面向平台管理员、运营人员与业务接入开发者。为保护平台安全，不包含任何密钥、账号、内部实现或基础设施信息；对外接口细节请以「API 文档」菜单为准。"
      />

      <Row gutter={[20, 20]}>
        <Col xs={24} lg={6} xl={5}>
          <div className="help-toc">
            <Card
              className="section-card help-toc-card"
              title={
                <span className="help-toc-title">
                  <BookOutlined /> 目录
                </span>
              }
              extra={
                <Button
                  type="text"
                  size="small"
                  className="help-toc-toggle"
                  icon={tocCollapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
                  onClick={() => setTocCollapsed((value) => !value)}
                >
                  {tocCollapsed ? "展开" : "收起"}
                </Button>
              }
              styles={{ body: { padding: tocCollapsed ? 0 : "12px 10px 14px" } }}
            >
              {tocCollapsed ? null : (
                <>
                  <Input
                    allowClear
                    value={keyword}
                    onChange={(event) => setKeyword(event.target.value)}
                    onPressEnter={() => {
                      if (searchResults[0]) openSearchResult(searchResults[0]);
                    }}
                    prefix={<SearchOutlined />}
                    placeholder="搜索功能、问题或术语"
                    className="help-toc-search"
                    aria-label="搜索帮助内容"
                  />

                  {keyword.trim() ? (
                    <div className="help-search-panel">
                      <div className="help-search-count">
                        {searchResults.length
                          ? `找到 ${searchResults.length} 条`
                          : "没有匹配内容"}
                      </div>
                      {searchResults.length ? (
                        searchResults.map((entry) => (
                          <button
                            type="button"
                            key={entry.key}
                            className="help-search-result"
                            onClick={() => openSearchResult(entry)}
                          >
                            <span className="help-search-title">
                              <Highlight text={entry.title} keyword={keyword} />
                            </span>
                            <span className="help-search-meta">{entry.sectionTitle}</span>
                            <span className="help-search-snippet">
                              <Highlight
                                text={makeSnippet(entry.text, keyword)}
                                keyword={keyword}
                              />
                            </span>
                          </button>
                        ))
                      ) : (
                        <div className="help-search-empty">
                          试试“知识库”“槽位”“API Key”“Trace”等关键词。
                        </div>
                      )}
                    </div>
                  ) : (
                    <Collapse
                      ghost
                      size="small"
                      className="help-toc-groups"
                      defaultActiveKey={TOC_GROUPS.map((group) => group.key)}
                      items={TOC_GROUPS.map((group) => ({
                        key: group.key,
                        label: (
                          <span className="help-toc-group-label">
                            {group.title}
                            <span className="help-toc-group-count">{group.items.length}</span>
                          </span>
                        ),
                        children: (
                          <div className="help-toc-links">
                            {group.items.map((item) => (
                              <button
                                type="button"
                                key={item.key}
                                className={`help-toc-link${
                                  activeSection === item.key ? " is-active" : ""
                                }`}
                                onClick={() => scrollToSection(item.key)}
                              >
                                <span className="help-toc-dot" />
                                <span>{item.title}</span>
                              </button>
                            ))}
                          </div>
                        ),
                      }))}
                    />
                  )}
                </>
              )}
            </Card>
          </div>
        </Col>

        <Col xs={24} lg={18} xl={19}>
          <HelpSection
            id="overview"
            title="平台简介"
            description={OVERVIEW_DESCRIPTION}
          >
            <Row gutter={[12, 12]}>
              {CAPABILITIES.map((item) => (
                <Col xs={24} md={12} xl={6} key={item.title}>
                  <Card size="small" className="help-capability">
                    <div className="help-capability-head">
                      <span className="help-capability-icon">{item.icon}</span>
                      <Typography.Title level={5}>{item.title}</Typography.Title>
                    </div>
                    <Typography.Text type="secondary">{item.description}</Typography.Text>
                  </Card>
                </Col>
              ))}
            </Row>

            <div className="help-subtitle">适用角色</div>
            <ul className="help-list">
              <li>
                <Typography.Text strong>平台管理员 / 运营：</Typography.Text>
                配置 Agent、场景、知识库与模型，观察回复质量、执行链路与成本。
              </li>
              <li>
                <Typography.Text strong>业务接入开发者：</Typography.Text>
                申请 API Key，为外部业务接入对话、流式、运行任务与历史查询能力。
              </li>
              <li>
                <Typography.Text strong>超级管理员：</Typography.Text>
                管理后台账号、权限范围、API Key 与对外接口文档。
              </li>
            </ul>
          </HelpSection>

          <HelpSection
            id="clients"
            title="三端总览"
            description="Ocean Harness 由后台系统、PC 端工作站与 Android App 三端组成，三者共享同一套对外接口与 API Key 体系，但定位与功能边界不同。"
          >
            <Row gutter={[12, 12]}>
              {CLIENT_SURFACES.map((item) => (
                <Col xs={24} key={item.key}>
                  <div id={`client-${item.key}`} className="help-anchor-target">
                    <Card size="small" className="help-workflow">
                      <Typography.Title level={5}>{item.name}</Typography.Title>
                      <Typography.Paragraph type="secondary">{item.positioning}</Typography.Paragraph>
                      <div className="help-subtitle" style={{ marginTop: 8 }}>
                        主要功能
                      </div>
                      <ActionList items={item.features} />
                      <div className="help-subtitle" style={{ marginTop: 8 }}>
                        怎么用
                      </div>
                      <ol className="help-list help-list-ordered">
                        {item.usage.map((step) => (
                          <li key={step}>{step}</li>
                        ))}
                      </ol>
                      <Alert
                        type="info"
                        showIcon
                        className="help-inline-alert"
                        message={`边界：${item.boundary}`}
                      />
                    </Card>
                  </div>
                </Col>
              ))}
            </Row>
            <Alert
              className="help-inline-alert"
              type="warning"
              showIcon
              message="三端关系速览"
              description="后台负责配置、观测与发证；PC 工作站用 API Key 登录后在本地执行开发任务、安装后台授权的技能包与发布组工具；Android App 用 API Key 直接消费后台的 Open API 进行对话、历史查询与附件上传。后台不保存工作站的本地任务，工作站与 App 也不继承后台管理权限。"
            />
          </HelpSection>

          <HelpSection
            id="concepts"
            title="核心概念"
            description="理解以下概念后，后台的菜单与操作会更容易对应起来。"
          >
            <Row gutter={[12, 12]}>
              {CONCEPTS.map((item, index) => (
                <Col xs={24} md={12} key={item.title}>
                  <div id={`help-concept-${index}`} className="help-anchor-target">
                    <Card size="small" className="help-concept">
                      <div className="help-concept-head">
                        <span className="help-concept-index">
                          {String(index + 1).padStart(2, "0")}
                        </span>
                        <Typography.Title level={5}>{item.title}</Typography.Title>
                      </div>
                      <Typography.Paragraph type="secondary" className="help-concept-summary">
                        {item.summary}
                      </Typography.Paragraph>
                      <ActionList items={item.points} />
                    </Card>
                  </div>
                </Col>
              ))}
            </Row>

            <div className="help-subtitle">六段管道</div>
            <Typography.Paragraph type="secondary">
              每轮场景对话都会依次经过以下六个阶段。①⑥ 可替换实现，②③④⑤ 由平台内置。
            </Typography.Paragraph>
            <Table<PipelineStage>
              rowKey="key"
              size="small"
              pagination={false}
              scroll={{ x: 760 }}
              dataSource={PIPELINE_STAGES}
              columns={[
                {
                  title: "阶段",
                  dataIndex: "no",
                  width: 70,
                  render: (value: string) => <Tag color="blue">{value}</Tag>,
                },
                { title: "名称", dataIndex: "name", width: 150 },
                { title: "职责", dataIndex: "duty" },
                {
                  title: "装配方式",
                  dataIndex: "assembly",
                  width: 110,
                  render: (value: string) =>
                    value === "可装配" ? <Tag color="cyan">可装配</Tag> : <Tag>内置阶段</Tag>,
                },
              ]}
            />

            <Alert
              className="help-inline-alert"
              type="warning"
              showIcon
              message="①⑥ 是对话的硬性前提"
              description="每个场景必须为 ① 守门员与 ⑥ 回复收口器各绑定一个实现，缺任一槽位都会阻止对话。每个槽位只能绑定一个实现，绑定自定义插件会自动顶掉默认插件。"
            />

            <div className="help-subtitle">平台内置的执行保障</div>
            <ul className="help-list">
              <li>时间上下文：自动注入当前日期，避免模型误判“今天/明天”。</li>
              <li>追问证据：自动解析“第二个”“那个”等序号与指代追问，并抓取对应证据。</li>
              <li>参数保留：对话中已提供的业务参数跨步骤、跨场景保留，无需重复提供。</li>
              <li>执行过程可视化：场景开启“展示执行过程”后，阶段步骤与思考块实时推送。</li>
              <li>保活与续传：SSE 带保活心跳，断线后凭 Last-Event-ID 继续订阅，运行不中止。</li>
            </ul>
          </HelpSection>

          <HelpSection
            id="quick-start"
            title="快速开始"
            description="第一次使用建议按以下顺序完成最小可用配置。每一步都给出了可验证的完成标准。"
          >
            <Steps
              direction="vertical"
              items={QUICK_START.map((step) => ({
                title: step.title,
                status: "process" as const,
                description: (
                  <div className="help-step">
                    <Typography.Paragraph>{step.description}</Typography.Paragraph>
                    <Typography.Text className="help-step-check">
                      <CheckCircleFilled /> 完成标准：{step.check}
                    </Typography.Text>
                  </div>
                ),
              }))}
            />

            <Alert
              className="help-inline-alert"
              type="success"
              showIcon
              message="最小可用检查清单"
              description={
                <ul className="help-list help-list-tight">
                  <li>系统默认文本模型已配置并通过连通测试。</li>
                  <li>目标场景的 ① 与 ⑥ 两个槽位均已装配。</li>
                  <li>至少绑定一个与业务匹配的工具、知识库工具或技能。</li>
                  <li>对话调试可以稳定返回，且没有持续报错。</li>
                  <li>需要对外发布时，API Key 的接口、Agent、场景授权均按最小范围配置。</li>
                </ul>
              }
            />
          </HelpSection>

          <HelpSection
            id="menus"
            title="功能指南"
            description="按菜单逐一说明用途、常用操作与需要特别注意的限制。"
          >
            <Collapse
              className="help-collapse"
              activeKey={menuOpenKeys}
              onChange={(keys) =>
                setMenuOpenKeys(Array.isArray(keys) ? keys.map(String) : [String(keys)])
              }
              items={MENU_GUIDE.map((menu) => ({
                key: menu.key,
                label: (
                  <span className="help-menu-label">
                    <Typography.Text strong>{menu.title}</Typography.Text>
                    {menu.badge ? <Tag color="gold">{menu.badge}</Tag> : null}
                  </span>
                ),
                children: (
                  <div id={`menu-guide-${menu.key}`} className="help-menu-body">
                    <Typography.Paragraph>{menu.purpose}</Typography.Paragraph>
                    {MENU_DESIGN[menu.key] ? (
                      <Typography.Paragraph type="secondary">
                        设计动机：{MENU_DESIGN[menu.key]}
                      </Typography.Paragraph>
                    ) : null}
                    <Typography.Text strong>常用操作</Typography.Text>
                    <ActionList items={menu.actions} />
                    {menu.note ? (
                      <Alert
                        type="info"
                        showIcon
                        className="help-inline-alert"
                        message={menu.note}
                      />
                    ) : null}
                  </div>
                ),
              }))}
            />
          </HelpSection>

          <HelpSection
            id="workflows"
            title="典型使用方案"
            description="以下流程覆盖最常见的四类目标，可按实际业务组合使用。"
          >
            <Row gutter={[12, 12]}>
              {WORKFLOWS.map((workflow) => (
                <Col xs={24} xl={12} key={workflow.key}>
                  <div id={`workflow-${workflow.key}`} className="help-anchor-target">
                    <Card size="small" className="help-workflow">
                      <Space size={8} wrap>
                        <Typography.Title level={5}>{workflow.title}</Typography.Title>
                        <Tag color="blue">{workflow.audience}</Tag>
                      </Space>
                      <ol className="help-list help-ordered-list">
                        {workflow.steps.map((step) => (
                          <li key={step}>{step}</li>
                        ))}
                      </ol>
                      <Typography.Text type="success">预期结果：{workflow.outcome}</Typography.Text>
                    </Card>
                  </div>
                </Col>
              ))}
            </Row>
          </HelpSection>

          <HelpSection
            id="apps"
            title="应用"
            description="应用是面向 App 对话的场景定制包：一段编排规则 + 一组 MCP 工具。它让已有工具按预期顺序协作，无需修改代码；但规则对计划器是建议性的，不保证严格执行。"
          >
            <div className="help-subtitle">应用的作用</div>
            <Typography.Paragraph>
              应用把「已有 MCP 工具」与「怎么用这些工具」的编排规则打包在一起。安装到场景后，应用声明的工具会补齐到场景绑定，规则仅在计划器阶段注入，用于引导步骤顺序、参数来源、失败兜底与确认交互。
              它不能扩大候选工具范围、不能保证模型严格按顺序执行，也不能替代插件；需要硬性保证的执行逻辑应写成插件。
            </Typography.Paragraph>

            <div className="help-subtitle">如何编写一个应用</div>
            <Steps
              direction="vertical"
              items={APP_WRITING_STEPS.map((step) => ({
                title: step.title,
                status: "process" as const,
                description: <Typography.Paragraph>{step.detail}</Typography.Paragraph>,
              }))}
            />

            <div className="help-subtitle">规则示例</div>
            <pre className="help-code-block">{APP_EXAMPLE}</pre>

            <div className="help-subtitle">应用的制作规则</div>
            <ActionList items={APP_RULES} />

            <div className="help-subtitle">应用、技能、插件与拆场景的边界</div>
            <Table
              rowKey="key"
              size="small"
              pagination={false}
              scroll={{ x: 760 }}
              dataSource={APP_BOUNDARIES}
              columns={[
                { title: "场景", dataIndex: "aspect", width: 180 },
                { title: "说明", dataIndex: "detail" },
              ]}
            />

            <Alert
              className="help-inline-alert"
              type="info"
              showIcon
              message="入口"
              description="在「应用」菜单创建应用；在场景详情「应用」页签或「应用」菜单（带场景参数）安装到场景。应用带入的工具在场景「工具」页签标记为归属应用，需先停用或卸载应用才能调整。"
            />
          </HelpSection>

          <HelpSection
            id="resources"
            title="可导入与分发资源"
            description="以下资源可在后台上传、启用或分发：技能包、场景应用、管道插件、MCP 工具包、知识库、模型路由与终端应用安装包。每项按定位、设计动机、操作步骤与关键规则说明。"
          >
            <Collapse
              className="help-collapse"
              defaultActiveKey={[]}
              items={RESOURCE_GUIDES.map((item) => ({
                key: item.key,
                label: (
                  <span className="help-menu-label">
                    <Typography.Text strong>{item.title}</Typography.Text>
                    <Tag>{item.entry}</Tag>
                  </span>
                ),
                children: (
                  <div id={`resource-${item.key}`} className="help-menu-body">
                    <div className="help-subtitle" style={{ marginTop: 0 }}>
                      是干什么的
                    </div>
                    <Typography.Paragraph>{item.what}</Typography.Paragraph>
                    <div className="help-subtitle">为什么这样设计</div>
                    <Typography.Paragraph>{item.why}</Typography.Paragraph>
                    <div className="help-subtitle">怎么用</div>
                    <ol className="help-list help-list-ordered">
                      {item.steps.map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                    <div className="help-subtitle">关键规则与限制</div>
                    <ActionList items={item.rules} />
                    {item.example ? (
                      <>
                        <div className="help-subtitle">示例</div>
                        <pre className="help-code-block">{item.example}</pre>
                      </>
                    ) : null}
                  </div>
                ),
              }))}
            />
          </HelpSection>

          <HelpSection
            id="developers"
            title="开发者接入"
            description="平台对外提供面向业务系统的 Agent 对话能力。除健康检查外，对外调用均通过 API Key 鉴权，Key 的可调用接口、可对话 Agent 与场景均可在后台随时调整，吊销后立即失效。"
          >
            <div className="help-subtitle">能力概览</div>
            <Table
              rowKey="capability"
              size="small"
              pagination={false}
              scroll={{ x: 760 }}
              dataSource={[
                {
                  capability: "非流式对话",
                  description: "一次请求返回完整回复，适合后台任务与简单问答。",
                },
                {
                  capability: "流式对话",
                  description: "边生成边推送状态与增量文本，适合网页端和移动端的实时体验。",
                },
                {
                  capability: "运行任务",
                  description: "先创建运行再订阅事件，支持断线续看、取消与状态快照，适合长回答和弱网场景。",
                },
                {
                  capability: "WebSocket 多轮对话",
                  description: "通过长连接进行双向通信，适合实时聊天客户端。",
                },
                {
                  capability: "Agent 与场景目录",
                  description: "获取当前 Key 可用的 Agent 与场景，可直接用于端上选择器。",
                },
                {
                  capability: "历史会话与消息",
                  description: "按用户或会话分页查询历史记录，适合客服工作台与记录归档。",
                },
                {
                  capability: "附件上传与重签",
                  description: "上传图片/文件取得附件 key，对话时携带；过期签名链接可重签。",
                },
                {
                  capability: "用户身份解析",
                  description: "把业务 userId 解析为平台终端用户，按 Key 隔离。",
                },
                {
                  capability: "用户记忆管理",
                  description: "查看用户基本信息与画像，按字段、按条目删除或清空。",
                },
                {
                  capability: "会话删除",
                  description: "逻辑删除指定会话及其消息。",
                },
                {
                  capability: "健康检查",
                  description: "免鉴权的接口探活，供负载均衡与监控使用。",
                },
                {
                  capability: "模型转发（/v1）",
                  description: "OpenAI Chat Completions 与 Anthropic Messages 兼容转发，Bearer 或 x-api-key 鉴权，按 Key 的「可转发的模型」与转发限额计量。",
                },
                {
                  capability: "工作站接口（/v1）",
                  description: "工作站登录 /v1/me、模型列表 /v1/models、长期记忆 /v1/workstation/memory* 与技能下载列表 /v1/workstation/skills；需 Key 开启「允许工作站使用」。",
                },
                {
                  capability: "客户端版本与下载",
                  description: "免鉴权查询最新版本与固定下载地址：/open/v1/app/latest、/open/v1/workstation/latest、/open/v1/apps/{slug}/{platform}/latest、/open/v1/download/apps/{slug}/{platform}/{arch}/latest。",
                },
                {
                  capability: "定时任务、抢票与 Vault",
                  description: "定时任务查询/修改/结果与事件订阅；抢票邮件与会话卡片；Vault 按权限揭示敏感信息明文。",
                },
              ]}
              columns={[
                { title: "能力", dataIndex: "capability", width: 190 },
                { title: "说明", dataIndex: "description" },
              ]}
            />

            <div className="help-subtitle">接入步骤</div>
            <ol className="help-list help-list-ordered">
              <li>
                <Typography.Text strong>申请凭证：</Typography.Text>
                在「API Key」中创建，按最小权限勾选接口、Agent 与场景，按需分别设置 Agent 与转发的每日 Token 限额。
              </li>
              <li>
                <Typography.Text strong>安全保存：</Typography.Text>
                明文 Key 只在创建时展示一次，请立即保存到业务侧密钥管理系统，不要写入前端代码、日志或代码仓库。
              </li>
              <li>
                <Typography.Text strong>选择场景：</Typography.Text>
                通过目录能力获取可用的 agentId 与 roleId（场景），由业务侧决定路由规则。
              </li>
              <li>
                <Typography.Text strong>发起对话：</Typography.Text>
                携带 agentId、roleId、userId 与 message；多轮对话复用同一 sessionId。同一个 Key 下，同一 userId 会稳定映射到同一终端用户，也可通过用户解析接口显式映射。需要图片/文件问答时，先上传附件取得 key，再在请求中携带。
              </li>
              <li>
                <Typography.Text strong>处理事件：</Typography.Text>
                流式场景按事件类型（run/status/step/thinking/delta/message/done/error）更新界面；运行任务场景保存 runId，断线后凭 Last-Event-ID 从最后事件继续订阅。
              </li>
              <li>
                <Typography.Text strong>查询历史与记忆：</Typography.Text>
                按 userId 或 sessionId 分页拉取会话与消息；不再需要的会话可逻辑删除；用户记忆可通过记忆接口查看与删除。
              </li>
            </ol>

            <div className="help-subtitle">调用约束</div>
            <ul className="help-list">
              <li>会话创建后固定 Agent 与场景，不能中途切换；需要切换时请新建会话。</li>
              <li>对外分页统一使用 offset 与 limit，单页上限 100（会话默认 20、消息默认 50），响应返回 total 与 hasMore。</li>
              <li>错误统一使用 HTTP 状态码与错误说明：Key 无效或已吊销返回 401，权限不足返回 403，资源不存在返回 404，状态冲突返回 409，Key 用量超限返回 429。</li>
              <li>SSE 带保活心跳，事件保留 7 天；断线不中止运行，可凭 Last-Event-ID 续传；step/thinking 事件仅在场景开启「展示执行过程」时推送。</li>
              <li>WebSocket 断开会取消当前轮次，且不支持附件；需要断线续看的场景请使用运行任务。</li>
              <li>附件上传依赖平台对象存储配置；单文件不超过 10MB，单条消息最多 6 个（图片最多 3 张）。</li>
              <li>接口路径、字段、示例、SSE 事件与 WebSocket 关闭码，请以「API 文档」菜单为准，避免文档与实现不一致。</li>
            </ul>

            <Typography.Paragraph type="secondary">
              平台提供官方 Android 体验客户端「海驭」，基于同一套对外接口（流式对话、运行任务、附件、历史与记忆），可用于快速验证 Key 授权与对话体验。
            </Typography.Paragraph>
          </HelpSection>

          <HelpSection
            id="permissions"
            title="权限与数据范围"
            description="平台同时区分后台账号权限与终端用户数据范围，外部业务方则通过 Key 的授权边界访问。"
          >
            <Table
              rowKey="key"
              size="small"
              pagination={false}
              scroll={{ x: 760 }}
              dataSource={PERMISSION_ROLES}
              columns={[
                { title: "角色", dataIndex: "role", width: 150 },
                { title: "数据范围", dataIndex: "scope" },
                { title: "说明", dataIndex: "note" },
              ]}
            />

            <div className="help-subtitle">关键规则</div>
            <ul className="help-list">
              <li>普通管理员的查看与操作权限分离；勾选“管理”会自动包含“查看”，取消“查看”会连带取消对应的“管理”。</li>
              <li>权限点按组划分：概览、Agent 统计（含管理预算）、Agent 与场景、Agent 调试、对话记录、Trace 评分、MCP 工具、管道插件、模型配置（含分配模型）、知识库、技能、场景应用、用户管理、敏感信息（揭示明文）、工具包（查看/上传管理）、终端应用（查看/管理）。</li>
              <li>可能接触 Agent 数据的权限（Agent、Agent 统计、对话调试、对话记录、Trace 评分、用户管理）必须同时选择可访问 Agent，场景权限完全跟随所属 Agent。</li>
              <li>Agent 范围同时作用于 Agent 列表、场景、对话记录、对话调试、Agent 统计、预算与用户管理。</li>
              <li>普通管理员的用户列表只包含使用过其范围内 Agent 的终端用户；超级管理员独享管理员、API Key、API 文档、转发统计、MCP 发布组与场景暴露等管理能力。</li>
              <li>会话创建后固定 Agent 与场景；越权访问会返回 403。</li>
              <li>建议按职责拆分管理员账号，不使用共享账号，人员变动时及时停用或回收权限。</li>
            </ul>
          </HelpSection>

          <HelpSection
            id="security"
            title="安全与合规建议"
            description="以下建议帮助团队在配置、接入和运营过程中控制暴露面与数据风险。"
          >
            <ul className="help-list">
              <li>
                <Typography.Text strong>一业务一 Key：</Typography.Text>
                不同业务方使用独立 API Key，按最小权限授权，定期轮换；业务下线或合作结束时立即吊销。
              </li>
              <li>
                <Typography.Text strong>凭据只留在服务端：</Typography.Text>
                不要把 API Key、工具凭据或其他敏感信息写入前端代码、日志、截图或代码仓库。
              </li>
              <li>
                <Typography.Text strong>数据最小化：</Typography.Text>
                只绑定业务必需的工具与知识库；上传文档前确认文档权限与敏感内容范围；用户画像只记录服务所需信息。
              </li>
              <li>
                <Typography.Text strong>权限最小化：</Typography.Text>
                管理员只授予当前职责需要的菜单与 Agent 范围，不随意使用超级管理员账号做日常操作。
              </li>
              <li>
                <Typography.Text strong>可观测与告警：</Typography.Text>
                为关键 Agent 或场景配置预算告警，定期查看 Agent 统计、转发统计、对话记录与 Trace 评分，及时发现异常调用或质量回退。
              </li>
              <li>
                <Typography.Text strong>及时回收：</Typography.Text>
                人员离岗、系统下线或供应商变更时，停用管理员账号、吊销 API Key、解绑不再使用的工具与外部服务。
              </li>
            </ul>
          </HelpSection>

          <HelpSection
            id="faq"
            title="常见问题"
            description="按症状查找原因与处理步骤；若仍无法解决，请携带会话 ID 或 Trace 标识联系平台管理员。"
          >
            <Collapse
              className="help-collapse"
              activeKey={faqOpenKeys}
              onChange={(keys) =>
                setFaqOpenKeys(Array.isArray(keys) ? keys.map(String) : [String(keys)])
              }
              items={FAQ.map((item) => ({
                key: item.key,
                label: item.question,
                children: (
                  <div id={`faq-${item.key}`} className="help-faq-answer">
                    {item.answer}
                  </div>
                ),
              }))}
            />
          </HelpSection>

          <HelpSection
            id="glossary"
            title="术语表"
            description="后台与接口文档中常见术语的简明解释。"
          >
            <Table<GlossaryRow>
              rowKey="key"
              size="small"
              pagination={false}
              scroll={{ x: 760 }}
              dataSource={GLOSSARY}
              columns={[
                {
                  title: "术语",
                  dataIndex: "term",
                  width: 170,
                  render: (value: string) => <span className="mono">{value}</span>,
                },
                { title: "说明", dataIndex: "meaning" },
              ]}
            />
          </HelpSection>

          <HelpSection
            id="audit"
            title="文档核对记录"
            description="本次帮助中心对照代码实现逐项核对，结论如下（以代码行为为准）："
          >
            <Table
              rowKey="item"
              size="small"
              pagination={false}
              scroll={{ x: 760 }}
              dataSource={HELP_AUDIT_LOG}
              columns={[
                {
                  title: "项目",
                  dataIndex: "item",
                  width: 180,
                },
                {
                  title: "结论",
                  dataIndex: "verdict",
                  width: 100,
                  render: (value: string) => (
                    <Tag color={value === "正确" ? "green" : value === "缺失" ? "blue" : "orange"}>
                      {value}
                    </Tag>
                  ),
                },
                { title: "修正结论", dataIndex: "conclusion" },
              ]}
            />
          </HelpSection>

          <Typography.Text type="secondary" className="help-footer">
            最近更新：{HELP_UPDATED_AT}。本页描述会随功能迭代更新。如页面实际行为与本页不一致，请以实际界面和「API 文档」菜单为准。
          </Typography.Text>
        </Col>
      </Row>
    </div>
  );
}
