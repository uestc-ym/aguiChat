import { skills as defaultSkills } from "./skills.js";

export const DEFAULT_WELCOME = "你好！有什么可以帮你的吗？";

/**
 * @typedef {Object} AguiChatConfig
 * @property {string} agentUrl                   AG-UI 兼容端点（必填）
 * @property {Record<string, string>} [headers]  请求头，如 Authorization
 * @property {string} [userToken]               用户身份标识，随每次接口调用传给后端
 * @property {string} [agentId]                 调用的 agent 标识，随每次接口调用传给后端
 * @property {Record<string, unknown>} [forwardedProps]  透传给 agent 的自定义参数
 * @property {string} [historyUrl]              历史会话列表接口地址（不配置则不显示历史会话按钮）
 * @property {number} [historyPageSize]         历史会话每页条数，默认 10
 * @property {Array<string | {name: string, skillId?: string, icon?: string}>} [skills]
 *                                               技能卡片列表：技能名称数组（或对象数组）；不传则使用 src/skills.js 默认配置
 * @property {string} [title]                    标题，默认「AI 助手」
 * @property {string} [subtitle]                 副标题
 * @property {string} [welcomeMessage]           无历史时的欢迎语，传 "" 可隐藏
 * @property {string} [placeholder]              输入框占位文案
 * @property {string} [primaryColor]             主题色，默认 #4f46e5
 * @property {"bottom-right"|"bottom-left"} [position]  浮窗位置
 * @property {boolean} [persist]                 是否持久化会话，默认 true
 * @property {string} [storageKey]               localStorage key 后缀，默认 "default"
 * @property {number} [zIndex]                   层级，默认 2147483000
 * @property {string|number} [width]             面板宽度：如 "30%"、"420px" 或数字（px），百分比相对视口
 * @property {string|number} [height]            面板高度：如 "80%"、"600px" 或数字（px），百分比相对视口
 * @property {Function} [createSession]          自定义数据层工厂（实现见 session/createAguiSession.js 的契约）
 */

/** @param {unknown} value */
function toCssSize(value) {
  if (typeof value === "number" && Number.isFinite(value)) return `${value}px`;
  if (typeof value === "string" && value.trim()) return value.trim();
  return null;
}

/** @param {unknown} value */
function toNonEmptyString(value) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/**
 * 归一化技能列表：支持名称字符串数组或对象数组。
 * 字符串条目命中默认配置时复用其 skillId/icon，否则 skillId 取名称本身。
 * @param {unknown} input
 */
function normalizeSkills(input) {
  const source = input === undefined || input === null ? defaultSkills : input;
  if (!Array.isArray(source)) return [];
  const result = [];
  const seen = new Set();
  for (const item of source) {
    let name = "";
    let skillId = "";
    let icon = "";
    if (typeof item === "string") {
      name = item.trim();
      const preset = defaultSkills.find((skill) => skill.name === name);
      skillId = preset ? preset.skillId : name;
      icon = preset?.icon ?? "";
    } else if (item && typeof item === "object") {
      name = typeof item.name === "string" ? item.name.trim() : "";
      skillId = toNonEmptyString(item.skillId) ?? name;
      icon = typeof item.icon === "string" ? item.icon : "";
    }
    if (!name || !skillId || seen.has(skillId)) continue;
    seen.add(skillId);
    result.push({ name, skillId, icon });
  }
  return result;
}

/**
 * 合并默认值并校验配置。
 * @param {AguiChatConfig} config
 */
export function resolveConfig(config) {
  const customSession = config && typeof config.createSession === "function";
  if (!customSession && (!config || typeof config.agentUrl !== "string" || !config.agentUrl.trim())) {
    throw new Error("[AguiChat] init(config) requires a non-empty config.agentUrl (or a custom createSession)");
  }

  return {
    ...config,
    agentUrl: typeof config?.agentUrl === "string" ? config.agentUrl.trim() : "",
    headers: config.headers,
    userToken: toNonEmptyString(config.userToken),
    agentId: toNonEmptyString(config.agentId),
    forwardedProps: config.forwardedProps,
    historyUrl: toNonEmptyString(config.historyUrl),
    historyPageSize:
      typeof config.historyPageSize === "number" && config.historyPageSize > 0
        ? Math.floor(config.historyPageSize)
        : 10,
    title: config.title ?? "AI 助手",
    subtitle: config.subtitle ?? "",
    welcomeMessage: config.welcomeMessage ?? DEFAULT_WELCOME,
    placeholder: config.placeholder ?? "输入消息…",
    primaryColor: config.primaryColor ?? "#4f46e5",
    position: config.position === "bottom-left" ? "bottom-left" : "bottom-right",
    persist: config.persist !== false,
    storageKey: config.storageKey ?? "default",
    zIndex: config.zIndex ?? 2147483000,
    width: toCssSize(config.width),
    height: toCssSize(config.height),
    skills: normalizeSkills(config.skills),
    createSession: config.createSession ?? null,
  };
}
