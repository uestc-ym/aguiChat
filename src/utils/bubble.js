import bubbleHtml from "../static/img/bubble.js";
import { parseImgTag } from "./parse-img.js";

const parsed = parseImgTag(bubbleHtml);

export const bubbleSrc = parsed.src;
export const bubbleAlt = parsed.alt;
