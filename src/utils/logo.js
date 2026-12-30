import logoHtml from "../static/img/logo.js";
import { parseImgTag } from "./parse-img.js";

const parsed = parseImgTag(logoHtml);

export const logoSrc = parsed.src;
export const logoAlt = parsed.alt || "logo";
