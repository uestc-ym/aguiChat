/** 从 <img> 标签 HTML 片段中提取 src（如 base64 data URL）和 alt。 */
export function parseImgTag(html) {
  const tag = (String(html).match(/<img\b[^>]*>/i) || [""])[0];
  const src = (tag.match(/\bsrc\s*=\s*["']([^"']+)["']/i) || [])[1] || "";
  const alt = (tag.match(/\balt\s*=\s*["']([^"']*)["']/i) || [])[1] || "";
  return { src, alt };
}
