/**
 * "a" or "an" at the end of an English text, such as "is a" before "Appealing". It depends on the sound of the next word:
 * "a unique", but "an honorable". Texts in other languages stay as they are.
 */

const VOWEL = /^[aeiou]/i;
const LIKE_YOU_OR_WON = /^(uni(?![nmd])|use|usu|ut[aei]|ura|euro?|eul|ewe|one\b|once\b)/i;
const SILENT_H = /^(hono|hones|heir|hour)/i;

export function withArticle(text, next) {
  const word = (next ?? "").trim().normalize("NFD").replace(/\p{M}/gu, "");
  const isAn = SILENT_H.test(word) || (VOWEL.test(word) && !LIKE_YOU_OR_WON.test(word));
  return isAn ? text.replace(/(^|\s)a$/, "$1an") : text;
}
