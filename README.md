# Ocean Harness Admin

[ocean-harness](https://github.com/zhanghaiyang-cc/ocean-harness) 的运营后台：Agent / 场景装配、六段管道槽位插件装载、MCP 工具与技能绑定、SSE 对话调试、会话与 pipeline trace 查看。

[![CI](https://github.com/zhanghaiyang-cc/ocean-harness-admin/actions/workflows/ci.yml/badge.svg)](https://github.com/zhanghaiyang-cc/ocean-harness-admin/actions/workflows/ci.yml)
[![Demo](https://img.shields.io/badge/Demo-www.zhanghy.cc-0e7490)](https://www.zhanghy.cc/)
[![Backend](https://img.shields.io/badge/Backend-ocean--harness-2f6f8f)](https://github.com/zhanghaiyang-cc/ocean-harness)
[![License](https://img.shields.io/badge/License-Apache%202.0-blue.svg)](LICENSE)

在线体验：[https://www.zhanghy.cc/](https://www.zhanghy.cc/) · 后端仓库：[zhanghaiyang-cc/ocean-harness](https://github.com/zhanghaiyang-cc/ocean-harness) · Android 客户端：[ocean-harness-app](https://github.com/zhanghaiyang-cc/ocean-harness-app) · 桌面工作站：[ocean-harness-workstation](https://github.com/zhanghaiyang-cc/ocean-harness-workstation)

## 启动

```bash
npm install
npm run dev          # http://localhost:5173
```

默认把 `/api` 代理到 `http://localhost:8000`。如后端不在本机：

```bash
VITE_API_TARGET=http://your-host:8000 npm run dev
```

登录账号来自后端 `.env` 的 `OH_ADMIN_USERNAME` / `OH_ADMIN_PASSWORD`（初始化默认 `admin / admin123`）。

## 页面

| 路由 | 作用 |
|---|---|
| `/dashboard` | 规模统计 + 最近会话 |
| `/agents` | Agent 增删改，「场景」进入该 agent 的场景列表 |
| `/agents/:id/scenarios` | 场景列表与编辑 |
| `/scenarios/:id` | 场景装配：概览 / 工具与管道（三个槽位 + 业务工具） / 技能 |
| `/tools` | MCP 工具目录（来源：内置 / 知识库 / 内置 MCP / 外部 MCP，含结果模式、hidden、JSON Schema）；「内置 MCP 服务」抽屉管理平台自带的 OH Hub（端点由 `OH_HUB_MCP_URL` 识别），「外部 MCP 服务」抽屉负责第三方远程服务的接入（可直接粘贴 `mcpServers` JSON 一键导入，多个服务逐个接入，可填备注名）、同步与逐工具放开 |
| `/models` | LLM 厂商、默认模型、场景/插件级路由绑定与生效视图 |
| `/knowledge` | 知识文档 / 标准问答维护（`knowledge_search`、`qa_search` 的数据源） |
| `/skills` | 可复用提示词块 |
| `/chat` | 选择 agent/scenario 发起 SSE 对话，实时展示 status/step/delta/message 与 trace |
| `/sessions` | 会话列表、消息回放、管道运行 trace |

## 装配要点

- ① 守门员与 ⑥ 回复收口器两个槽位可各绑一个插件，缺一不可；绑定场景插件会自动顶掉默认插件，改用「替换」切换实现。
- 「安装默认插件」补齐缺失槽位；槽位不允许清空（解绑返回 409），保证场景始终可对话。

## 许可协议

本项目基于 [Apache License 2.0](LICENSE) 开源。
