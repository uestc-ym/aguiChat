/**
 * 默认技能卡片配置（修改后重新构建）。
 * - 宿主可在 AguiChat.init 里通过 skills: ["名称1", "名称2"] 传入技能名称列表覆盖这里的展示列表；
 *   名称命中本文件条目时复用其 skillId/icon，未命中时 skillId 取名称本身。
 * - name：卡片名称；点击后会在输入框插入 @名称，发送时若以此开头则通过 forwardedProps.skillId 传给后端
 * - skillId：传给后端的技能标识
 * - icon：图片 URL（http(s)/data/绝对路径）或短文本；留空显示默认图标
 *
 * @typedef {{ name: string, skillId: string, icon?: string }} Skill
 * @type {Skill[]}
 */
export const skills = [
  { name: "翻译助手", skillId: "skill-translate", icon: "" },
  { name: "文档摘要", skillId: "skill-summary", icon: "" },
  { name: "代码生成", skillId: "skill-codegen", icon: "" },
  { name: "知识问答", skillId: "skill-knowledge-qa", icon: "" },
];
