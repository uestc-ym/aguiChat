import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  Table,
  TableRow,
  TableCell,
  WidthType,
  ShadingType,
  BorderStyle,
  AlignmentType,
} from "docx";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "后端接口文档.docx");

const BODY = 20; // docx 字号单位为半磅：20 = 10pt
const TABLE_SIZE = 18; // 9pt
const CODE_SIZE = 16; // 8pt

const TABLE_BORDERS = {
  top: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
  bottom: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
  left: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
  right: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
  insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: "E2E8F0" },
  insideVertical: { style: BorderStyle.SINGLE, size: 4, color: "E2E8F0" },
};

function h(text, level = HeadingLevel.HEADING_1) {
  return new Paragraph({
    heading: level,
    spacing: { before: 260, after: 120 },
    children: [new TextRun({ text, bold: true })],
  });
}

function p(text, opts = {}) {
  return new Paragraph({
    spacing: { after: 80 },
    alignment: opts.align,
    children: [new TextRun({ text, size: opts.size ?? BODY, bold: opts.bold, color: opts.color })],
  });
}

function bullets(items) {
  return items.map(
    (text) =>
      new Paragraph({
        bullet: { level: 0 },
        spacing: { after: 40 },
        children: [new TextRun({ text, size: BODY })],
      }),
  );
}

function spacer() {
  return new Paragraph({ spacing: { after: 60 }, children: [] });
}

function codeBlock(text) {
  const lines = String(text).replace(/^\n+|\n+$/g, "").split("\n");
  return [
    ...lines.map(
      (line, i) =>
        new Paragraph({
          spacing: { before: i === 0 ? 80 : 0, after: 0 },
          shading: { type: ShadingType.CLEAR, color: "auto", fill: "F3F4F6" },
          children: [new TextRun({ text: line || " ", font: "Consolas", size: CODE_SIZE })],
        }),
    ),
    new Paragraph({ spacing: { after: 80 }, children: [] }),
  ];
}

function cell(text, opts = {}) {
  const options = {
    width: { size: opts.width ?? 25, type: WidthType.PERCENTAGE },
    margins: { top: 60, bottom: 60, left: 100, right: 100 },
    children: String(text)
      .split("\n")
      .map(
        (line) =>
          new Paragraph({
            spacing: { after: 0 },
            children: [
              new TextRun({
                text: line,
                size: TABLE_SIZE,
                bold: opts.header,
                font: opts.mono ? "Consolas" : undefined,
              }),
            ],
          }),
      ),
  };
  if (opts.header) {
    options.shading = { type: ShadingType.CLEAR, color: "auto", fill: "EEF2FF" };
  }
  return new TableCell(options);
}

/** headers: string[]；rows: string[][]；widths: 百分比数组（和为 100） */
function table(headers, rows, widths) {
  const headerRow = new TableRow({
    tableHeader: true,
    children: headers.map((text, i) => cell(text, { header: true, width: widths[i] })),
  });
  const bodyRows = rows.map(
    (row) =>
      new TableRow({
        children: row.map((text, i) => cell(text, { width: widths[i] })),
      }),
  );
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: TABLE_BORDERS,
    rows: [headerRow, ...bodyRows],
  });
}

const children = [
  // ===== 封面标题 =====
  new Paragraph({
    spacing: { before: 120, after: 60 },
    alignment: AlignmentType.CENTER,
    children: [new TextRun({ text: "AG-UI 聊天浮窗 SDK 后端接口文档", bold: true, size: 40 })],
  }),
  new Paragraph({
    spacing: { after: 200 },
    alignment: AlignmentType.CENTER,
    children: [new TextRun({ text: "版本 v0.6.0 · 2026-12-29 · 标准 RESTful 接口规范", size: 18, color: "6B7280" })],
  }),

  // ===== 一、概述 =====
  h("一、概述"),
  p(
    "本文档描述嵌入式聊天浮窗 SDK 后端需要实现的全部 HTTP 接口，供后端开发、联调与测试使用。SDK 与后端之间共有两类交互：",
  ),
  ...bullets([
    "Agent 对话服务：遵循 AG-UI 协议，客户端 POST 请求体（RunAgentInput），服务端以 SSE（text/event-stream）流式返回事件。",
    "已办事项（历史会话）服务：标准 RESTful 接口，支持列表分页、详情、置顶/取消置顶、删除。",
  ]),
  p("SDK 初始化配置 agentUrl 指向对话服务，historyUrl 指向已办事项服务（也可由同一后端提供）。"),

  // ===== 二、通用约定 =====
  h("二、通用约定"),
  h("2.1 基础约定", HeadingLevel.HEADING_2),
  ...bullets([
    "数据格式：请求与响应均为 UTF-8 编码的 JSON；SSE 响应为 text/event-stream。",
    "时间字段：除特别说明外均为毫秒级 Unix 时间戳（number）。",
    "身份参数：userToken（用户身份标识）与 agentId（agent 标识）由 SDK 初始化配置传入，后续每个接口都必须携带。",
    "自定义请求头：SDK 配置的 headers（如 Authorization）会附加到所有请求的 HTTP Header 中。",
  ]),

  table(
    ["身份 / 业务参数", "类型", "必填", "在对话接口中的位置", "在已办事项接口中的位置", "说明"],
    [
      ["userToken", "string", "是", "forwardedProps.userToken", "Query: userToken", "用户身份标识，用于区分不同用户的数据"],
      ["agentId", "string", "是", "forwardedProps.agentId", "Query: agentId", "目标 agent 标识，后端据此路由到对应的 agent"],
      ["skillId", "string", "否", "forwardedProps.skillId", "—", "技能标识；用户以 @技能名 开头发送消息或点击技能卡时携带，后端按技能处理"],
    ],
    [12, 8, 7, 19, 18, 36],
  ),
  spacer(),
  p("说明：缺少 userToken 或 agentId 的已办事项请求，后端应返回 400。", { color: "6B7280" }),

  h("2.2 跨域（CORS）要求", HeadingLevel.HEADING_2),
  ...bullets([
    "Access-Control-Allow-Origin：允许宿主页面来源（或 *）。",
    "Access-Control-Allow-Methods：GET, POST, DELETE, OPTIONS。",
    "Access-Control-Allow-Headers：Content-Type, Authorization, X-Requested-With。",
    "OPTIONS 预检请求返回 204 且无响应体。",
    "SSE 对话接口需关闭反向代理缓冲（建议响应头 Cache-Control: no-cache, no-transform、X-Accel-Buffering: no）。",
  ]),

  h("2.3 状态码与错误响应", HeadingLevel.HEADING_2),
  table(
    ["HTTP 状态码", "含义", "响应示例"],
    [
      ["200", "成功（JSON 或 SSE 事件流）", "—"],
      ["204", "OPTIONS 预检成功（无响应体）", "—"],
      ["400", "参数缺失或 JSON 非法", '{"error":"userToken and agentId are required"}'],
      ["404", "会话不存在或已删除", '{"error":"conversation not found"}'],
      ["500", "服务端内部错误", '{"error":"internal error"}'],
    ],
    [14, 40, 46],
  ),
  spacer(),

  // ===== 三、接口一览 =====
  h("三、接口一览"),
  table(
    ["序号", "方法", "路径", "说明"],
    [
      ["1", "POST", "{agentUrl}", "发起一轮 Agent 对话，SSE 流式返回（AG-UI 协议）"],
      ["2", "GET", "{historyUrl}", "分页获取已办事项（历史会话）列表"],
      ["3", "GET", "{historyUrl}/{threadId}", "获取单个会话详情（历史消息）"],
      ["4", "POST", "{historyUrl}/{threadId}/pin", "置顶 / 取消置顶会话"],
      ["5", "DELETE", "{historyUrl}/{threadId}", "删除会话"],
    ],
    [7, 12, 30, 51],
  ),
  spacer(),
  p(
    "{agentUrl} 与 {historyUrl} 由 SDK init 配置（示例：/agent、/conversations）。接口 2~5 同属「会话」资源集合，遵循 REST 风格。",
    { color: "6B7280" },
  ),

  // ===== 四、接口 1 =====
  h("四、接口 1：发起 Agent 对话（SSE）"),
  table(
    ["项目", "说明"],
    [
      ["请求方法", "POST"],
      ["请求路径", "{agentUrl}（示例：/agent）"],
      ["请求 Content-Type", "application/json"],
      ["响应 Content-Type", "text/event-stream; charset=utf-8"],
      ["协议", "AG-UI（请求体为 RunAgentInput，响应为 SSE 事件流）"],
    ],
    [24, 76],
  ),
  spacer(),

  h("4.1 请求头", HeadingLevel.HEADING_2),
  ...bullets([
    "Content-Type: application/json",
    "Accept: text/event-stream",
    "SDK 配置的 headers（如 Authorization）",
  ]),

  h("4.2 请求体（RunAgentInput）字段", HeadingLevel.HEADING_2),
  table(
    ["字段", "类型", "必填", "说明"],
    [
      ["threadId", "string", "是", "会话唯一标识。新会话由前端生成 UUID 并持久化复用；恢复历史会话时使用后端返回的 threadId。后端应以此作为会话主键"],
      ["runId", "string", "是", "本次运行标识，前端每次请求自动生成新值，用于关联同一轮的事件"],
      ["messages", "array", "是", "完整消息历史（按时间顺序），每轮携带全量历史作为上下文；元素字段见下表"],
      ["tools", "array", "否", "工具定义列表（AG-UI 标准字段；当前 SDK 传 []）"],
      ["context", "array", "否", "附加上下文条目（当前 SDK 传 []）"],
      ["state", "object", "否", "共享状态对象（当前 SDK 传 {}）"],
      ["forwardedProps", "object", "是", "业务透传参数。SDK 自动合并：userToken、agentId、skillId（可选），以及宿主自定义 forwardedProps"],
    ],
    [15, 9, 7, 69],
  ),
  spacer(),
  table(
    ["messages 元素字段", "类型", "必填", "说明"],
    [
      ["id", "string", "是", "消息唯一标识"],
      ["role", "string", "是", "消息角色：user（用户）| assistant（助手）| system（系统）等"],
      ["content", "string", "是", "消息文本内容"],
    ],
    [22, 9, 7, 62],
  ),
  spacer(),

  h("4.3 响应：SSE 事件流", HeadingLevel.HEADING_2),
  p("响应头：Content-Type: text/event-stream; charset=utf-8；Cache-Control: no-cache, no-transform；Connection: keep-alive；X-Accel-Buffering: no。"),
  p("事件格式：每个事件以一行 data: 前缀输出 JSON，事件之间以空行分隔："),
  ...codeBlock('data: {"type":"RUN_STARTED","threadId":"...","runId":"...","timestamp":1796959443827}\n'),
  table(
    ["事件 type", "触发时机", "主要字段"],
    [
      ["RUN_STARTED", "一轮运行开始（必须是首个事件）", "threadId、runId、timestamp"],
      ["TEXT_MESSAGE_START", "assistant 文本消息开始", "messageId、role（\"assistant\"）、timestamp"],
      ["TEXT_MESSAGE_CONTENT", "流式文本增量，可重复多次", "messageId、delta（本次增量文本）、timestamp"],
      ["TEXT_MESSAGE_END", "文本消息结束", "messageId、timestamp"],
      ["RUN_FINISHED", "运行成功结束（正常终止事件）", "threadId、runId、timestamp"],
      ["RUN_ERROR", "运行出错（终止事件）", "message（错误提示，会展示给用户）、code（可选，如 abort）、timestamp"],
    ],
    [22, 32, 46],
  ),
  spacer(),
  ...bullets([
    "delta 为增量文本，客户端会按 messageId 累加拼接展示。",
    "RUN_STARTED / RUN_FINISHED 需回传与请求一致的 threadId、runId。",
    "客户端中断连接（用户点击「停止生成」）即视为取消本轮，服务端应停止生成并释放资源。",
    "若某类事件不适用可跳过（如无工具调用则无需工具事件）；未识别字段会被客户端忽略。",
  ]),

  h("4.4 请求示例", HeadingLevel.HEADING_2),
  ...codeBlock(`POST /agent
Content-Type: application/json
Accept: text/event-stream

{
  "threadId": "05cad73b-50b9-4659-95fa-97a01e1929fe",
  "runId": "6d2f9c1e-3b8a-4b0e-9c47-1c2e8f5a7d10",
  "messages": [
    { "id": "hist-2-u1", "role": "user", "content": "历史消息 2-1：请帮我处理第 1 项事务" },
    { "id": "hist-2-a1", "role": "assistant", "content": "历史回复 2-1：第 1 项事务已处理完成。" },
    { "id": "9b6ceeb3-39eb-44b2-80f8-4a71cfbfeaa0", "role": "user", "content": "@会议纪要 帮我生成周报" }
  ],
  "tools": [],
  "context": [],
  "state": {},
  "forwardedProps": {
    "userToken": "demo-user-token",
    "agentId": "demo-agent",
    "skillId": "会议纪要"
  }
}`),

  h("4.5 响应示例（SSE）", HeadingLevel.HEADING_2),
  ...codeBlock(`data: {"type":"RUN_STARTED","threadId":"05cad73b-...","runId":"6d2f9c1e-...","timestamp":1797508471086}

data: {"type":"TEXT_MESSAGE_START","messageId":"msg-qm75hocr","role":"assistant","timestamp":1797508471087}

data: {"type":"TEXT_MESSAGE_CONTENT","messageId":"msg-qm75hocr","delta":"收到你的消息：","timestamp":1797508471100}

data: {"type":"TEXT_MESSAGE_CONTENT","messageId":"msg-qm75hocr","delta":"「…」","timestamp":1797508471130}

data: {"type":"TEXT_MESSAGE_END","messageId":"msg-qm75hocr","timestamp":1797508485000}

data: {"type":"RUN_FINISHED","threadId":"05cad73b-...","runId":"6d2f9c1e-...","timestamp":1797508485001}`),

  h("4.6 后端处理要求", HeadingLevel.HEADING_2),
  ...bullets([
    "根据 forwardedProps.agentId 路由到对应 agent 处理；",
    "若 forwardedProps.skillId 存在，按该技能处理本次消息；",
    "以 messages 全量历史 + threadId 维护多轮上下文；",
    "新会话首次收到 threadId 时应记录该会话，供已办事项接口查询；",
    "按 4.3 的事件顺序流式输出文本结果。",
  ]),

  // ===== 五、接口 2 =====
  h("五、接口 2：已办事项（历史会话）列表"),
  table(
    ["项目", "说明"],
    [
      ["请求方法", "GET"],
      ["请求路径", "{historyUrl}（示例：/conversations）"],
      ["说明", "分页获取当前用户的已办事项列表；置顶项优先，其余按时间倒序"],
    ],
    [24, 76],
  ),
  spacer(),
  h("5.1 Query 参数", HeadingLevel.HEADING_2),
  table(
    ["参数", "类型", "必填", "默认值", "说明"],
    [
      ["userToken", "string", "是", "—", "用户身份标识"],
      ["agentId", "string", "是", "—", "agent 标识"],
      ["page", "number", "否", "1", "页码，从 1 开始"],
      ["pageSize", "number", "否", "10", "每页条数，最大 50"],
    ],
    [16, 10, 8, 10, 56],
  ),
  spacer(),
  h("5.2 响应字段", HeadingLevel.HEADING_2),
  table(
    ["字段", "类型", "说明"],
    [
      ["items", "array", "会话卡片列表（排序：pinned 降序，其次 time 降序）"],
      ["items[].threadId", "string", "会话唯一标识"],
      ["items[].title", "string", "会话标题"],
      ["items[].content", "string", "会话缩略内容"],
      ["items[].time", "number", "会话时间（毫秒时间戳）"],
      ["items[].turns", "number", "对话轮数（一问一答为一轮）"],
      ["items[].msgCount", "number", "消息条数"],
      ["items[].pinned", "boolean", "是否置顶"],
      ["page", "number", "当前页码"],
      ["pageSize", "number", "每页条数"],
      ["total", "number", "符合条件的总条数"],
      ["hasMore", "boolean", "是否还有下一页"],
    ],
    [28, 12, 60],
  ),
  spacer(),
  h("5.3 响应示例", HeadingLevel.HEADING_2),
  ...codeBlock(`{
  "items": [
    {
      "threadId": "thread-history-02",
      "title": "历史会话 2 · demo-agent",
      "content": "这是第 2 个历史会话的缩略内容，记录了用户 demo-user-token 与该 agent 的历史对话摘要。",
      "time": 1797504671086,
      "turns": 7,
      "msgCount": 14,
      "pinned": true
    }
  ],
  "page": 1,
  "pageSize": 10,
  "total": 23,
  "hasMore": true
}`),

  // ===== 六、接口 3 =====
  h("六、接口 3：会话详情（点击已办事项进入会话）"),
  table(
    ["项目", "说明"],
    [
      ["请求方法", "GET"],
      ["请求路径", "{historyUrl}/{threadId}（示例：/conversations/thread-history-02）"],
      ["说明", "返回该会话的历史消息；SDK 载入后会切换到该 threadId 并允许继续追问"],
    ],
    [24, 76],
  ),
  spacer(),
  table(
    ["参数", "位置", "类型", "必填", "说明"],
    [
      ["threadId", "Path", "string", "是", "会话唯一标识"],
      ["userToken", "Query", "string", "是", "用户身份标识"],
      ["agentId", "Query", "string", "是", "agent 标识"],
    ],
    [16, 10, 10, 8, 56],
  ),
  spacer(),
  h("6.1 响应字段", HeadingLevel.HEADING_2),
  table(
    ["字段", "类型", "说明"],
    [
      ["threadId", "string", "会话唯一标识"],
      ["title", "string", "会话标题（可选）"],
      ["messages", "array", "历史消息列表（按时间顺序）"],
      ["messages[].id", "string", "消息唯一标识"],
      ["messages[].role", "string", "消息角色：user（用户）| assistant（助手）"],
      ["messages[].content", "string", "消息内容"]
    ],
    [24, 12, 64],
  ),
  spacer(),
  p("会话不存在或已删除时返回 404：{\"error\":\"conversation not found\"}。"),
  h("6.2 响应示例", HeadingLevel.HEADING_2),
  ...codeBlock(`{
  "threadId": "thread-history-02",
  "title": "历史会话 2",
  "messages": [
    { "id": "hist-2-u1", "role": "user", "content": "历史消息 2-1：请帮我处理第 1 项事务" },
    { "id": "hist-2-a1", "role": "assistant", "content": "历史回复 2-1：第 1 项事务已处理完成。" }
  ]
}`),

  // ===== 七、接口 4 =====
  h("七、接口 4：置顶 / 取消置顶"),
  table(
    ["项目", "说明"],
    [
      ["请求方法", "POST"],
      ["请求路径", "{historyUrl}/{threadId}/pin（示例：/conversations/thread-history-02/pin）"],
      ["请求 Content-Type", "application/json"],
      ["说明", "置顶或取消置顶指定会话；置顶项在列表中最前显示"],
    ],
    [24, 76],
  ),
  spacer(),
  table(
    ["参数", "位置", "类型", "必填", "说明"],
    [
      ["threadId", "Path", "string", "是", "会话唯一标识"],
      ["userToken", "Query", "string", "是", "用户身份标识"],
      ["agentId", "Query", "string", "是", "agent 标识"],
      ["pinned", "Body", "boolean", "是", "true = 置顶；false = 取消置顶"],
    ],
    [16, 10, 10, 8, 56],
  ),
  spacer(),
  h("7.1 请求示例", HeadingLevel.HEADING_2),
  ...codeBlock(`POST /conversations/thread-history-02/pin?userToken=demo-user-token&agentId=demo-agent
Content-Type: application/json

{ "pinned": true }`),
  h("7.2 响应字段", HeadingLevel.HEADING_2),
  table(
    ["字段", "类型", "说明"],
    [
      ["ok", "boolean", "操作是否成功（true）"],
      ["pinned", "boolean", "操作后的置顶状态"],
    ],
    [20, 12, 68],
  ),
  spacer(),
  ...codeBlock('{ "ok": true, "pinned": true }'),

  // ===== 八、接口 5 =====
  h("八、接口 5：删除会话"),
  table(
    ["项目", "说明"],
    [
      ["请求方法", "DELETE"],
      ["请求路径", "{historyUrl}/{threadId}（示例：/conversations/thread-history-03）"],
      ["说明", "删除指定会话（SDK 在用户二次确认弹窗确认后才会调用）；删除后列表不再返回、详情返回 404"],
    ],
    [24, 76],
  ),
  spacer(),
  table(
    ["参数", "位置", "类型", "必填", "说明"],
    [
      ["threadId", "Path", "string", "是", "会话唯一标识"],
      ["userToken", "Query", "string", "是", "用户身份标识"],
      ["agentId", "Query", "string", "是", "agent 标识"],
    ],
    [16, 10, 10, 8, 56],
  ),
  spacer(),
  h("8.1 请求示例", HeadingLevel.HEADING_2),
  ...codeBlock("DELETE /conversations/thread-history-03?userToken=demo-user-token&agentId=demo-agent"),
  h("8.2 响应字段", HeadingLevel.HEADING_2),
  table(
    ["字段", "类型", "说明"],
    [
      ["ok", "boolean", "操作是否成功（true）"],
    ],
    [20, 12, 68],
  ),
  spacer(),
  ...codeBlock('{ "ok": true }'),

  // ===== 九、SDK 配置映射 =====
  h("九、SDK 配置项与后端接口对应关系"),
  table(
    ["SDK 配置项", "类型", "对应后端位置", "说明"],
    [
      ["agentUrl", "string", "接口 1 的请求路径", "AG-UI 对话服务地址（POST）"],
      ["historyUrl", "string", "接口 2~5 的路径前缀", "已办事项服务基础地址；不配置则浮窗不显示已办事项入口"],
      ["userToken", "string", "对话：forwardedProps.userToken\n历史：Query userToken", "用户身份标识，每个接口都会携带"],
      ["agentId", "string", "对话：forwardedProps.agentId\n历史：Query agentId", "agent 标识，每个接口都会携带"],
      ["headers", "object", "所有请求的 HTTP Header", "附加请求头，如 Authorization"],
      ["forwardedProps", "object", "对话：forwardedProps 自定义字段", "宿主自定义透传参数；userToken / agentId / skillId 由 SDK 自动合并且优先级更高"],
    ],
    [16, 10, 32, 42],
  ),
  spacer(),
  p("（完）", { color: "9CA3AF" }),
];

const doc = new Document({
  creator: "agui-chat-widget",
  title: "AG-UI 聊天浮窗 SDK 后端接口文档",
  description: "AG-UI chat widget backend RESTful API documentation",
  sections: [{ properties: {}, children }],
});

const buffer = await Packer.toBuffer(doc);
writeFileSync(OUT, buffer);
console.log(`generated: ${OUT} (${buffer.length} bytes)`);
