import resolve from "@rollup/plugin-node-resolve";
import commonjs from "@rollup/plugin-commonjs";
import replace from "@rollup/plugin-replace";
import terser from "@rollup/plugin-terser";
import vue from "unplugin-vue/rollup";

// 1) 所有样式集中在 src/widget/styles.css：作为字符串导出，运行时注入 Shadow Root。
//    不要用 SFC 的 <style> 块——Rollup 下没有 CSS 注入管线。
// 2) src/static/img/logo.js 与 bubble.js 是 img 标签 HTML 片段（内嵌 base64）：同样按字符串导出，
//    运行时解析出 src/alt 渲染，避免直接注入 HTML。
function rawText() {
  return {
    name: "raw-text",
    transform(code, id) {
      if (
        id.endsWith(".css") ||
        id.endsWith("/src/static/img/logo.js") ||
        id.endsWith("/src/static/img/bubble.js")
      ) {
        return { code: `export default ${JSON.stringify(code)};`, map: null };
      }
      return null;
    },
  };
}

export default {
  input: "src/index.js",
  plugins: [
    rawText(),
    resolve({ browser: true, exportConditions: ["browser", "module"] }),
    commonjs(),
    vue(),
    replace({
      preventAssignment: true,
      values: {
        "process.env.NODE_ENV": JSON.stringify("production"),
        __VUE_OPTIONS_API__: "true",
        __VUE_PROD_DEVTOOLS__: "false",
        __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: "false",
      },
    }),
    terser(),
  ],
  output: {
    file: "dist/agui-chat.iife.js",
    format: "iife",
    name: "AguiChat",
    sourcemap: true,
  },
};
