/**
 * 把纯文本按 ``` 代码围栏切分为分段，供 MessageBubble 用分段渲染。
 * 未闭合的围栏（流式中间态）按代码处理。
 *
 * @typedef {{ type: "text" | "code", content: string, lang?: string }} TextSegment
 * @param {string} text
 * @returns {TextSegment[]}
 */
export function parseSegments(text) {
  const segments = [];
  let index = 0;

  while (index < text.length) {
    const fenceStart = text.indexOf("```", index);
    if (fenceStart === -1) {
      segments.push({ type: "text", content: text.slice(index) });
      break;
    }
    if (fenceStart > index) {
      segments.push({ type: "text", content: text.slice(index, fenceStart) });
    }

    const infoStart = fenceStart + 3;
    const newline = text.indexOf("\n", infoStart);
    if (newline === -1) break;
    const lang = text.slice(infoStart, newline).trim();

    const fenceEnd = text.indexOf("```", newline + 1);
    if (fenceEnd === -1) {
      segments.push({ type: "code", content: text.slice(newline + 1), lang });
      break;
    }
    segments.push({ type: "code", content: text.slice(newline + 1, fenceEnd), lang });
    index = fenceEnd + 3;
    if (text[index] === "\n") index++;
  }

  return segments;
}
