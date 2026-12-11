/**
 * 技能卡片配置：增删条目即可调整浮窗底部展示的技能列表（修改后重新构建）。
 * - name：卡片名称，同时作为点击后发送的用户消息内容
 * - skillId：点击卡片时通过 forwardedProps.skillId 传给后端，由后端按技能处理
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
