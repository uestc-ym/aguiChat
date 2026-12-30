# AG-UI 聊天浮窗 JSSDK

可嵌入任意网页的聊天浮窗 SDK：宿主页面引入单个 `<script>` 即可在页面右下角出现聊天浮窗，基于 Vue 3 + `@ag-ui/client` 实现，通过 AG-UI 协议（SSE）与后端 Agent 通信。UI 样式运行在 Shadow DOM 中，与宿主页面完全隔离。

## 功能特性

- 流式对话：调用 AG-UI 兼容后端，SSE 事件流逐段渲染（纯文本 + 代码块高亮样式）
- 停止生成、中文输入法回车守卫（IME）、刷新后自动恢复会话（localStorage 保存 threadId 与消息）
- 头部：品牌 logo、新事项（新会话 / 新 threadId）、已办事项（历史会话）
- 已办事项抽屉：左侧滑入 + 遮罩，三行卡片（标题/内容/时间/轮数/消息数/threadId），滚动分页加载
  - 点击卡片进入该历史会话并继续追问
  - 卡片 hover 显示 ⋯ 菜单：置顶 / 取消置顶、删除（删除有二次确认弹窗）
- 技能卡片：底部横向滚动，支持 `init` 传入技能名称列表；点击在输入框填入 `@技能名 `，发送时携带 `forwardedProps.skillId`
- 窗口交互：标题栏拖拽、右下角缩放、全屏切换；宽高支持视口百分比配置
- 身份透传：`userToken` / `agentId` 随所有接口发送（对话走 `forwardedProps`，已办事项走查询参数）
- 数据层可替换：`init` 传入自定义 `createSession` 即可接入自有接口

## 目录结构

```
aguiChat/
├── src/
│   ├── index.js                    # 入口：AguiChat.init()、Shadow DOM 挂载、单例管理
│   ├── config.js                   # 配置默认值/校验（身份、尺寸、技能列表归一化等）
│   ├── skills.js                   # 默认技能卡片配置（也可通过 init.skills 覆盖）
│   ├── widget/                     # Vue 组件（可在此二次开发 UI）
│   │   ├── WidgetApp.vue           # 根组件：悬浮气泡按钮 + 面板
│   │   ├── ChatPanel.vue           # 头部 / 拖拽缩放全屏 / 抽屉组合
│   │   ├── MessageList.vue         # 消息列表、自动滚动、typing
│   │   ├── MessageBubble.vue       # 单条消息（文本 + 代码块）
│   │   ├── Composer.vue            # 输入框、@技能前缀解析、发送/停止
│   │   ├── SkillList.vue           # 技能卡片横向列表
│   │   ├── HistoryDrawer.vue       # 已办事项抽屉、三点菜单、删除确认
│   │   └── styles.css              # 全部样式（构建时注入 Shadow Root）
│   ├── composables/
│   │   ├── useChat.js              # 消息状态编排、持久化、会话切换
│   │   └── useHistory.js           # 已办事项列表/详情/置顶/删除接口调用
│   ├── session/
│   │   └── createAguiSession.js    # 默认数据层（@ag-ui/client HttpAgent 封装 + 契约注释）
│   ├── utils/                      # 文本分段、存储、id、logo/bubble 图片解析
│   └── static/img/                 # logo.js、bubble.js（内嵌 base64 的 img 片段）
├── mock-server/server.mjs          # 零依赖 mock 后端（AG-UI SSE + 已办事项 REST）
├── demo/index.html                 # 模拟客户页面（含激进全局 CSS 验证样式隔离）
├── scripts/
│   ├── e2e.mjs                     # 协议层端到端测试（自动拉起 mock server）
│   └── generate-api-doc.mjs        # 生成《后端接口文档.docx》
├── rollup.config.mjs               # 构建配置（Rollup 3 + unplugin-vue，单文件 IIFE）
├── 后端接口文档.docx                # 给后端同学的 RESTful 接口文档
└── dist/agui-chat.iife.js          # 构建产物
```

## 环境要求

- Node.js 18+（开发使用 v22）
- npm 9+
- 构建工具链为纯 JS 依赖（Rollup 3 + unplugin-vue + terser），macOS 11 等老系统也可正常安装

## 安装与构建

```bash
npm install        # 安装依赖
npm run build      # 构建：rollup 打包 → dist/agui-chat.iife.js（单文件 IIFE，含所有依赖）
npm run dev        # 监听源码变化持续构建（rollup -c -w）
```

> 构建输出中来自第三方库的 `(!) "this" has been rewritten to "undefined"`、`(!) Circular dependency` 为警告而非错误，看到 `created dist/agui-chat.iife.js` 即构建成功。

### npm scripts 一览

| 命令 | 说明 |
| --- | --- |
| `npm run build` | 构建单文件 IIFE 到 `dist/agui-chat.iife.js` |
| `npm run dev` | watch 模式持续构建 |
| `npm run mock` | 仅启动 mock 后端（默认端口 3001，`PORT=xxxx` 可改） |
| `npm run demo` | 构建 + 启动 mock 后端并托管 demo 页面（一条命令联调） |
| `npm run e2e` | 自动在 3101 端口拉起 mock server，验证 AG-UI 流式协议与已办事项接口 |
| `npm run doc` | 重新生成根目录《后端接口文档.docx》 |

## 演示流程

```bash
npm run demo
```

然后打开 <http://localhost:3001>（mock 后端同端口托管 demo 页面与 `dist/agui-chat.iife.js`）。页面右侧会出现白色圆形气泡按钮（bubble.js 的红色气泡图标），点击展开聊天浮窗。

可体验的操作：

1. 发送「你好」→ 看到逐字流式回复（含代码块样式）
2. 点击底部技能卡片（如「会议纪要」）→ 输入框出现 `@会议纪要 `，补充文字后 Enter 发送，mock 回复会回显 `skillId`、`userToken`、`agentId`
3. 点击头部「已办事项」→ 抽屉分页加载列表；hover 卡片出现 ⋯ → 置顶/取消置顶/删除（删除有二次确认）；点击卡片进入历史会话并继续追问（回复轮次连续）
4. 点击「新事项」→ 清空当前会话，开启新 threadId
5. 拖动标题栏移动窗口、拖右下角缩放、点全屏按钮全屏；流式期间点停止按钮可中止
6. 刷新页面 → 当前会话（含历史会话切换后的状态）自动恢复
7. 发送包含「报错」的消息可查看错误态

demo 页面支持查询参数方便联调/自动化：`?open=1` 自动打开浮窗，`?ask=你好` 自动发送一条消息。

### 常见问题排查

- **`EADDRINUSE` 端口 3001 被占用**：`lsof -nP -iTCP:3001 -sTCP:LISTEN` 找到进程结束，或换端口 `PORT=3002 npm run demo`（demo 页会按当前 origin 调接口，换端口可用）。
- **`npm` 报 `EPERM: operation not permitted, uv_cwd`**：终端当前工作目录失效，执行 `cd ~ && cd /Users/.../aguiChat` 或重开终端；若仍出现，检查终端 App 是否有桌面目录访问权限。
- **看到 `npm run demo` 的黄色/红色警告**：见上文「安装与构建」说明，不影响运行。

## SDK 接入

```html
<script src="https://your-cdn.example.com/agui-chat.iife.js"></script>
<script>
  var instance = AguiChat.init({
    agentUrl: "https://api.example.com/agent", // 必填：AG-UI 兼容端点
    userToken: "user-token-xxx",               // 用户身份标识（所有接口携带）
    agentId: "agent-1",                        // 调用的 agent 标识（所有接口携带）
    historyUrl: "/conversations",              // 已办事项接口前缀（不配置则不显示已办事项）
    title: "AI 助手",
    subtitle: "在线",
    welcomeMessage: "你好！有什么可以帮你的吗？", // 传 "" 可隐藏
    placeholder: "输入消息，Enter 发送…",
    primaryColor: "#ef5f50",                   // 主题色
    position: "bottom-right",                  // bottom-right | bottom-left
    width: "30%",                              // 面板宽：支持 "30%" / "420px" / 数字(px)
    height: "80%",                             // 面板高：相对视口
    skills: ["翻译助手", "文档摘要", "会议纪要"], // 技能名称列表（或对象数组 {name, skillId?, icon?}）
    storageKey: "demo",                        // localStorage key 后缀（区分站点/用户）
    headers: {},                               // 附加请求头（如 Authorization）
    forwardedProps: {},                        // 透传给 agent 的自定义参数
    persist: true,                             // 是否持久化会话，默认 true
    historyPageSize: 10,                       // 已办事项每页条数，默认 10
    zIndex: 2147483000,
  });
</script>
```

返回的实例方法：`open()` / `close()` / `toggle()` / `send(text, { skillId }?)` / `newConversation()` / `clearHistory()` / `destroy()`。重复调用 `init` 会先销毁旧实例。

配置项完整说明见 `src/config.js` 顶部 JSDoc。

### 事件/数据约定速览

- 对话请求：`POST {agentUrl}`，请求体为 AG-UI `RunAgentInput`，身份与技能放在 `forwardedProps`（`userToken`、`agentId`、`skillId`）；响应为 `text/event-stream`。
- 已办事项：`GET {historyUrl}`（分页）、`GET {historyUrl}/{threadId}`（详情）、`POST {historyUrl}/{threadId}/pin`（置顶/取消）、`DELETE {historyUrl}/{threadId}`（删除），均带查询参数 `userToken`、`agentId`。
- 完整字段、示例与错误码见根目录 `后端接口文档.docx`（由 `npm run doc` 生成）；mock 实现见 `mock-server/server.mjs`。

## 二次开发指南

- **改 UI**：编辑 `src/widget/` 下的 Vue 组件；样式统一写在 `src/widget/styles.css`（不要写 SFC `<style>`，样式由构建注入 Shadow Root）。
- **改技能卡片**：编辑 `src/skills.js` 默认配置，或在 `init` 传 `skills` 名称数组/对象数组；名称命中默认配置时复用其 `skillId/icon`，未命中时 `skillId` 取名称本身。
- **改品牌图片**：替换 `src/static/img/logo.js`（头部 logo）或 `src/static/img/bubble.js`（悬浮气泡图标）中的 base64 `<img>` 片段，构建时自动按字符串导入并解析 `src/alt`。
- **替换数据层**：`AguiChat.init({ createSession })` 传入自定义工厂即可替换 `@ag-ui/client` 调用（如换 fetch/WebSocket）；`createSession({ config, saved, handlers })` 需返回 `{ send, abort, clear, resume, getThreadId, destroy? }`，完整契约见 `src/session/createAguiSession.js` 顶部注释。
- **调试样式隔离**：`demo/index.html` 内置了激进全局 CSS（黄色虚线按钮、红色虚线输入框），浮窗不应受影响。

## 测试

```bash
npm run e2e
```

脚本会在 3101 端口自行启动 mock server，验证：流式事件序列与文本拼接、多轮历史、`forwardedProps.skillId`、已办事项分页/详情/置顶/删除、身份参数透传、`RUN_ERROR` 处理。
