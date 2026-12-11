import { createApp, reactive } from "vue";
import WidgetApp from "./widget/WidgetApp.vue";
import widgetStyles from "./widget/styles.css";
import { resolveConfig } from "./config.js";
import { useChat } from "./composables/useChat.js";

export const version = "0.3.0";

let instance = null;

/**
 * 在宿主页面挂载聊天浮窗（单例：重复调用会先销毁旧实例）。
 *
 * @param {import("./config.js").AguiChatConfig} rawConfig
 * @returns {{ open: () => void, close: () => void, toggle: () => void, send: (text: string, options?: { skillId?: string }) => void, newConversation: () => void, clearHistory: () => void, destroy: () => void }}
 */
export function init(rawConfig) {
  const config = resolveConfig(rawConfig);
  instance?.destroy();

  const host = document.createElement("div");
  host.id = "agui-chat-root";
  host.style.position = "fixed";
  host.style.inset = "0";
  host.style.pointerEvents = "none";
  host.style.zIndex = String(config.zIndex);
  host.style.setProperty("--agui-primary", config.primaryColor);
  if (config.width) host.style.setProperty("--agui-width", config.width);
  if (config.height) {
    host.style.setProperty("--agui-height", config.height);
    host.style.setProperty("--agui-max-height", "none");
  }

  const shadow = host.attachShadow({ mode: "open" });
  const styleEl = document.createElement("style");
  styleEl.textContent = widgetStyles;
  shadow.appendChild(styleEl);

  const mountEl = document.createElement("div");
  shadow.appendChild(mountEl);

  const ui = reactive({ open: false });
  const chat = useChat(config);
  const app = createApp(WidgetApp, { config, chat, ui });
  app.mount(mountEl);
  document.body.appendChild(host);

  const controller = {
    open: () => {
      ui.open = true;
    },
    close: () => {
      ui.open = false;
    },
    toggle: () => {
      ui.open = !ui.open;
    },
    send: (text, options) => {
      chat.send(text, options);
    },
    newConversation: () => {
      chat.clearHistory();
    },
    clearHistory: () => {
      chat.clearHistory();
    },
    destroy: () => {
      chat.destroy();
      app.unmount();
      host.remove();
      if (instance === controller) instance = null;
    },
  };

  instance = controller;
  return controller;
}
