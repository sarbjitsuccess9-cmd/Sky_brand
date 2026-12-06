// Finds contact details typed into chat: phone numbers (digits, spaced digits, number words), emails (also "name at gmail dot com"),
// messaging-app links (wa.me, t.me …), social links and @handles. Returns the safe text; the original is kept for staff by the caller.
// Pure — used by the chat on the server and for the live hint in the composer.

export const REDACTED = "[contact hidden]";
export const SAFETY_NOTICE = "For your safety and records, share contact details only via Sky.";
export type Redaction = { text: string; redacted: boolean; kinds: string[] };

const WORDS: Record<string, string> = { zero: "0", oh: "0", one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9", ek: "1", do: "2", teen: "3", char: "4", panch: "5", chhe: "6", saat: "7", aath: "8", nau: "9", shunya: "0" };
const WORD_RE = Object.keys(WORDS).sort((a, b) => b.length - a.length).join("|");

const PATTERNS: [kind: string, re: RegExp][] = [
  ["link", /\b(?:https?:\/\/)?(?:www\.)?(?:wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com|whatsapp\.com|t\.me|telegram\.(?:me|org)|signal\.(?:me|group)|m\.me|discord\.(?:gg|com)|skype:|line\.me|wechat\.com|viber\.com)[^\s]*/gi],
  ["social", /\b(?:https?:\/\/)?(?:www\.)?(?:instagram\.com|instagr\.am|facebook\.com|fb\.(?:com|me)|linkedin\.com|twitter\.com|x\.com|tiktok\.com|snapchat\.com|youtube\.com\/(?:@|c\/|channel\/|user\/)|youtu\.be|pinterest\.com|threads\.net)[^\s]*/gi],
  ["email", /[a-z0-9._%+-]+\s*(?:@|\[\s*at\s*\]|\(\s*at\s*\)|\bat\b)\s*[a-z0-9-]+(?:\s*(?:\.|\[\s*dot\s*\]|\(\s*dot\s*\)|\bdot\b)\s*[a-z0-9-]+)*\s*(?:\.|\[\s*dot\s*\]|\(\s*dot\s*\)|\bdot\b)\s*(?:com|in|net|org|co|io|biz|info|me|app|shop|store|online)\b/gi],
  ["handle", /(?<![\w.@])@[a-z0-9_.]{3,30}\b/gi],
  ["handle", /\b(?:insta(?:gram)?|ig|telegram|tg|snap(?:chat)?|fb|facebook|whats\s?app|wa|skype|wechat|signal|line)\s*(?:id|handle|username|no\.?|number|link)?\s*(?:[:=\-–]|is|@)\s*@?[a-z0-9_.+-]{3,}/gi],
  ["phone", /(?<![\d.])(?:\+?\d{1,3}[\s().-]*)?(?:\d[\s().-]*){9,13}\d(?![\d])/g],
];

/** Runs of digits / number words ("nine eight seven six…", "9 8 7 six five…") that add up to a phone number. */
function spokenDigits(input: string): string {
  const re = new RegExp(`\\b(?:(?:${WORD_RE}|\\d)\\b[\\s,.\\-]*){7,}`, "gi");
  return input.replace(re, (m) => {
    const digits = m.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).map((t) => (/^\d+$/.test(t) ? t : WORDS[t] ?? "")).join("");
    return digits.length >= 8 ? ` ${REDACTED} ` : m;
  });
}

export function redactContacts(input: string): Redaction {
  const kinds = new Set<string>();
  let text = input;
  for (const [kind, re] of PATTERNS) {
    text = text.replace(re, (m) => {
      if (kind === "phone" && m.replace(/\D/g, "").length < 9) return m; // order numbers, quantities, prices stay
      kinds.add(kind);
      return REDACTED;
    });
  }
  const spoken = spokenDigits(text);
  if (spoken !== text) {
    kinds.add("phone");
    text = spoken.replace(/ {2,}/g, " ");
  }
  text = text.replace(new RegExp(`(?:${REDACTED.replace(/[[\]]/g, "\\$&")}[\\s,;/]*){2,}`, "g"), `${REDACTED} `).trim();
  return { text, redacted: kinds.size > 0, kinds: [...kinds] };
}
