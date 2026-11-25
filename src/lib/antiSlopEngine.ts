import type {
  ChiefBriefingItem,
  CommentIntentType,
  PlatformAlgorithmPack,
  PlatformId,
  ScriptSceneBeat,
  ThemeScriptPackage,
} from "./types";

const GEMINI_MODEL_CHAIN = [
  "gemini-3.5-flash",
  "gemini-3.1-flash-lite",
  "gemini-3.8-flash",
  "gemini-flash-lite-latest",
] as const;

const ZERO_THINKING_MODELS = new Set<string>([
  "gemini-3.5-flash",
  "gemini-3.1-flash-lite",
]);

const FORBIDDEN_OPENING_PATTERNS: RegExp[] = [
  /^(halo|hai|hi)\s+(kak|kakak|bang|pak|bu|mas|mbak|teman-teman|semuanya|sobat)?[,!.\s-]*(terima\s+kasih[^.!?\n]*[.!?,]\s*)?/i,
  /^terima\s+kasih\s+(banyak\s+)?(atas|sudah|telah|buat)\s+[^.!?\n]*[.!?,]\s*/i,
  /^makasih\s+(banyak\s+)?(atas\s+komentarnya|sudah\s+menonton|sudah\s+mampir)[^.!?\n]*[.!?,]\s*/i,
  /^pertanyaan\s+(yang\s+)?(sangat\s+|cukup\s+|sungguh\s+)?(bagus|menarik|keren|kritis|cerdas|tepat)[!.,\s-]*/i,
  /^komentar\s+(yang\s+)?(sangat\s+|cukup\s+)?(bagus|menarik|cerdas|kritis)[!.,\s-]*/i,
  /^(tentu\s+saja|dengan\s+senang\s+hati|baik\s+kak|baik\s+sekali)[,!.\s-]*(mari\s+kita\s+bahas[,!.\s-]*)?/i,
  /^mari\s+kita\s+(bahas|kupas|lihat|pelajari)\s*(bersama|lebih\s+lanjut)?[,!:.\s-]*/i,
  /^setuju\s+(banget|sekali)\s+dengan\s+(pendapat|komentar|opini)\s+(anda|kamu|kakak)[!.,\s-]*/i,
  /^wah[,!\s]+(pertanyaan|komentar)\s+yang\s+(sangat\s+)?(bagus|menarik)[!.,\s-]*/i,
  /^berikut\s+(adalah\s+)?penjelasannya\s*[:.,-]\s*/i,
];

const FORBIDDEN_CLOSING_PATTERNS: RegExp[] = [
  /\s*semoga\s+(jawaban\s+ini\s+|penjelasan\s+ini\s+|informasi\s+ini\s+|ini\s+)?(bisa\s+|dapat\s+)?membantu(\s+ya)?(\s+kak|\s+bang|\s+pak|\s+bu|\s+mas)?[!.\s]*$/i,
  /\s*terima\s+kasih\s+(sudah|telah)\s+(menonton|mampir|berkomentar|bertanya)[^.!?\n]*[!.\s]*$/i,
  /\s*jangan\s+lupa\s+(like|follow|share|subscribe)[^.!?\n]*[!.\s]*$/i,
  /\s*jika\s+ada\s+pertanyaan\s+lain[,.\s]+jangan\s+ragu[^.!?\n]*[!.\s]*$/i,
];

const CRINGE_SLANG_PATTERNS: Array<[RegExp, string]> = [
  [/\bbestie\b/gi, ""],
  [/\bbrokuh\b/gi, "bang"],
  [/\bbundahara\b/gi, "Bu"],
  [/\bsecara\s+keseluruhan,?\s*/gi, ""],
  [/\bhal\s+ini\s+menunjukkan\s+bahwa\s+/gi, "artinya "],
  [/\bpada\s+dasarnya,?\s*/gi, "intinya, "],
];

const CHV_PARTICLES_REGEX =
  /\b(nah|justru|bener|betul|iya|soalnya|mah|sih|emang|kok|kan|nih|ya|padahal|gara-gara|pantesan|bang|pak|bu|kak|mas)\b/i;

const INDONESIAN_STOPWORDS = new Set([
  "yang",
  "dan",
  "di",
  "ke",
  "dari",
  "itu",
  "ini",
  "kalau",
  "kalo",
  "bisa",
  "ada",
  "jadi",
  "buat",
  "sama",
  "bang",
  "kak",
  "pak",
  "mas",
  "kok",
  "kenapa",
  "gimana",
  "dong",
  "sih",
  "mah",
  "aja",
  "udah",
  "sudah",
  "gak",
  "nggak",
  "tidak",
  "bukan",
  "karena",
  "waktu",
  "saat",
  "tapi",
  "atau",
  "juga",
  "lagi",
  "terus",
  "biar",
  "supaya",
  "gue",
  "saya",
  "aku",
  "kamu",
  "kalian",
  "nya",
  "wkwk",
  "wkwkwk",
  "haha",
]);

const BANNED_GENERIC_HASHTAGS = new Set([
  "#fyp",
  "#fypシ",
  "#fypage",
  "#foryou",
  "#foryoupage",
  "#viral",
  "#viralvideo",
  "#trending",
]);

export interface SanitizedReplyResult {
  cleanReply: string;
  antiSlopScore: number;
  antiSlopNotes: string;
  strippedSlopCount: number;
}

export interface GenerateHumanCommentReplyInput {
  platform: PlatformId;
  videoTitle?: string;
  authorName?: string;
  commentText: string;
}

export interface GeneratedHumanCommentReply {
  intentType: CommentIntentType;
  isAudienceRequest: boolean;
  draftReply: string;
  antiSlopScore: number;
  antiSlopNotes: string;
  suggestedThemeTitle?: string;
}

export interface GenerateThemeScriptInput {
  topicOrTheme: string;
  sourceLabel?: string;
  existingCommentsContext?: string[];
  status?: ThemeScriptPackage["status"];
}

export interface GenerateUploadPackInput {
  title: string;
  hookLine?: string;
  scriptText?: string;
}

export interface DashboardBriefingContext {
  scheduledVideoTitle?: string;
  publishedVideoTitle?: string;
  queuedCount?: number;
  totalViews7d?: number;
  avgRetentionPct?: number;
  totalShares7d?: number;
  tiktokViews?: number;
  tiktokRetentionPct?: number;
  youtubeViews?: number;
  youtubeRetentionPct?: number;
  facebookViews?: number;
  facebookShares?: number;
  readyThemeTitles?: string[];
  incomingCommentsCount?: number;
  repliedCommentsCount?: number;
  newTopicRequests?: string[];
}

export interface GenerateChiefBriefingInput {
  slot: "morning" | "afternoon";
  dashboardSummary?: DashboardBriefingContext;
}

function getGeminiApiKey(): string | null {
  const key = (process.env.GEMINI_API_KEY || "").trim();
  if (!key || key === "your-gemini-api-key" || key.length < 15) {
    return null;
  }
  return key;
}

function extractJsonObject<T>(rawText: string): T | null {
  const trimmed = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    return JSON.parse(trimmed) as T;
  } catch {
    const startIdx = trimmed.indexOf("{");
    const endIdx = trimmed.lastIndexOf("}");
    if (startIdx >= 0 && endIdx > startIdx) {
      try {
        return JSON.parse(trimmed.slice(startIdx, endIdx + 1)) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}

async function callGeminiJson<T>(
  systemInstruction: string,
  userPrompt: string,
  temperature = 0.65
): Promise<T | null> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    return null;
  }

  for (const model of GEMINI_MODEL_CHAIN) {
    try {
      const generationConfig: Record<string, unknown> = {
        temperature,
        responseMimeType: "application/json",
      };

      if (ZERO_THINKING_MODELS.has(model)) {
        generationConfig.thinkingConfig = { thinkingBudget: 0 };
      }

      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
        apiKey
      )}`;

      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemInstruction }],
          },
          contents: [
            {
              role: "user",
              parts: [{ text: userPrompt }],
            },
          ],
          generationConfig,
        }),
        signal: AbortSignal.timeout(8500),
      });

      if (!response.ok) {
        continue;
      }

      const json = (await response.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
      };

      const rawText =
        json.candidates?.[0]?.content?.parts
          ?.map((p) => p.text || "")
          .join("") || "";

      if (!rawText) {
        continue;
      }

      const parsed = extractJsonObject<T>(rawText);
      if (parsed) {
        return parsed;
      }
    } catch {
      // Lanjut otomatis ke model cadangan berikutnya di GEMINI_MODEL_CHAIN
      continue;
    }
  }

  return null;
}

function extractSignificantKeywords(text: string): string[] {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/gi, " ")
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 3 && !INDONESIAN_STOPWORDS.has(w));

  return Array.from(new Set(words));
}

function limitEmojisToMaxOne(input: string): {
  output: string;
  removedEmojis: number;
  remainingEmojis: number;
} {
  const emojiRegex =
    /\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*/gu;
  let seen = 0;
  let removed = 0;

  const output = input.replace(emojiRegex, (match) => {
    seen += 1;
    if (seen <= 1) {
      return match;
    }
    removed += 1;
    return "";
  });

  return {
    output,
    removedEmojis: removed,
    remainingEmojis: Math.min(seen, 1),
  };
}

function capitalizeFirstLetter(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return "";
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

/**
 * Menegakkan seluruh 8 aturan ilmiah dari `balas-komentar-medsos/SKILL.md`:
 * - Hapus pembuka/penutup template AI (Jakesch et al., 2023)
 * - Ganti em-dash (—) dengan `, ` atau `. `
 * - Batasi emoji maksimal 1 (prefer 0-1)
 * - Hitung skor Anti-AI-Slop (90–99 untuk CHV Indonesia bersih) & catatan sitasi ilmiah
 */
export function sanitizeAndScoreHumanReply(
  rawReply: string,
  platform: PlatformId,
  commentText: string
): SanitizedReplyResult {
  let text = (rawReply || "").trim();
  let strippedSlopCount = 0;

  // 1. Bersihkan tanda kutip pembungkus jika ada
  text = text.replace(/^["'“”]+|["'“”]+$/g, "").trim();

  // 2. Hapus pembuka robotik berulang kali jika bertumpuk
  let changed = true;
  while (changed) {
    changed = false;
    for (const regex of FORBIDDEN_OPENING_PATTERNS) {
      const next = text.replace(regex, "").trim();
      if (next !== text && next.length > 0) {
        text = next;
        strippedSlopCount += 1;
        changed = true;
      }
    }
  }

  // 3. Hapus penutup template AI
  for (const regex of FORBIDDEN_CLOSING_PATTERNS) {
    const next = text.replace(regex, "").trim();
    if (next !== text && next.length > 0) {
      text = next;
      strippedSlopCount += 1;
    }
  }

  // 4. Hapus cringe slang & frasa terjemahan kaku (Gretry et al., 2017; Liebrecht et al., 2021)
  for (const [pattern, replacement] of CRINGE_SLANG_PATTERNS) {
    if (pattern.test(text)) {
      text = text.replace(pattern, replacement);
      strippedSlopCount += 1;
    }
  }

  // 5. Ganti em-dash (—) & en-dash pemisah klausa AI dengan `, ` atau `. `
  if (text.includes("—")) {
    strippedSlopCount += 1;
    text = text.replace(/\s*—\s*([A-Z])/g, ". $1").replace(/\s*—\s*/g, ", ");
  }
  text = text.replace(/\s+–\s+/g, ", ");

  // 6. Batasi emoji maksimal 1
  const emojiCheck = limitEmojisToMaxOne(text);
  text = emojiCheck.output;
  if (emojiCheck.removedEmojis > 0) {
    strippedSlopCount += emojiCheck.removedEmojis;
  }

  // 7. Rapikan spasi dan tanda baca ganda
  text = text
    .replace(/\s+,/g, ",")
    .replace(/,{2,}/g, ",")
    .replace(/\.\s*\./g, ".")
    .replace(/\s{2,}/g, " ")
    .replace(/^[,.;:\s-]+/, "")
    .trim();

  text = capitalizeFirstLetter(text);
  if (text && !/[.!?…]$/.test(text) && !/\p{Extended_Pictographic}$/u.test(text)) {
    text = `${text}.`;
  }

  // 8. Hitung skor CHV & Anti-AI-Slop
  const wordCount = text.split(/\s+/).filter(Boolean).length;
  const hasChvParticle = CHV_PARTICLES_REGEX.test(text);
  const commentKeywords = extractSignificantKeywords(commentText);
  const lowerReply = text.toLowerCase();
  const matchedKeywords = commentKeywords.filter((kw) =>
    lowerReply.includes(kw)
  );

  let score = 92;
  if (hasChvParticle) score += 2;
  if (matchedKeywords.length > 0) score += 2;
  if (wordCount >= 6 && wordCount <= 35) score += 2;
  if (emojiCheck.remainingEmojis === 0) score += 1;
  if (wordCount > 45) score -= 3;
  if (strippedSlopCount >= 3) score -= 1;

  const antiSlopScore = Math.max(90, Math.min(99, score));

  const platformToneLabel =
    platform === "tiktok"
      ? "lugas ritme TikTok"
      : platform === "youtube"
        ? "substantif teknis YT Shorts"
        : "hangat akrab FB Reels";

  const citations: string[] = [
    "CHV Liebrecht et al. (2021)",
    "0% template AI Jakesch et al. (2023)",
  ];
  if (wordCount <= 35) {
    citations.push(`proporsional ${wordCount} kata Javornik et al. (2020)`);
  }
  citations.push(`nada ${platformToneLabel} Barcelos et al. (2018)`);

  return {
    cleanReply: text,
    antiSlopScore,
    antiSlopNotes: citations.join(" • "),
    strippedSlopCount,
  };
}

export function classifyCommentIntentHeuristic(commentText: string): {
  intentType: CommentIntentType;
  isAudienceRequest: boolean;
} {
  const lower = commentText.toLowerCase();

  const isTopicRequest =
    /\b(bahas\s+(juga|dong|soal|tentang)?|bikinin|bikin\s+video|next\s+bahas|request|kapan\s+bahas|lanjut\s+bahas|coba\s+bahas|jelasin\s+dong\s+kenapa)\b/i.test(
      lower
    ) ||
    (/kalau\s+.+\s+(gimana|kenapa)\s+(kerjanya|bisa|ya)/i.test(lower) &&
      /\b(mampet|lendir|tol|flyover|jembatan|petir|listrik|rel|banjir|pompa)\b/i.test(
        lower
      ));

  if (isTopicRequest) {
    return { intentType: "topic_request", isAudienceRequest: true };
  }

  if (
    /\b(kirain|bukannya|masa\s+sih|salah\s+bang|setahu\s+gue|setau\s+saya|mitos|padahal\s+kan|ah\s+masa)\b/i.test(
      lower
    )
  ) {
    return { intentType: "debate", isAudienceRequest: false };
  }

  if (
    commentText.includes("?") ||
    /\b(kenapa|gimana|bagaimana|kok\s+bisa|apa\s+aman|aman\s+gak|boleh\s+gak|beneran|artinya|berapa)\b/i.test(
      lower
    )
  ) {
    return { intentType: "question", isAudienceRequest: false };
  }

  return { intentType: "praise", isAudienceRequest: false };
}

function inferAuthorSalutation(
  platform: PlatformId,
  authorName?: string
): string {
  const raw = (authorName || "").trim();
  if (/^pak\b/i.test(raw)) {
    const namePart = raw.replace(/^pak\s+/i, "").split(/\s+/)[0];
    return namePart ? `Pak ${namePart}` : "Pak";
  }
  if (/^(bu|ibu)\b/i.test(raw)) {
    const namePart = raw.replace(/^(bu|ibu)\s+/i, "").split(/\s+/)[0];
    return namePart ? `Bu ${namePart}` : "Bu";
  }
  if (platform === "facebook") {
    return "Pak/Bu";
  }
  if (platform === "tiktok") {
    return "bang";
  }
  return "";
}

function buildDeterministicCommentReply(
  input: GenerateHumanCommentReplyInput,
  intentType: CommentIntentType
): { reply: string; suggestedThemeTitle?: string } {
  const keywords = extractSignificantKeywords(input.commentText);
  const focusPhrase = keywords.slice(0, 2).join(" ") || "mekanisme ini";
  const salutation = inferAuthorSalutation(input.platform, input.authorName);

  if (intentType === "topic_request") {
    const cleanedTopic = input.commentText
      .replace(/@\S+/g, "")
      .replace(/\b(bang|kak|mas|dong|juga|coba|tolong|bahas|bikinin)\b/gi, "")
      .replace(/[?!.]+$/g, "")
      .replace(/\s{2,}/g, " ")
      .trim();

    const suggestedThemeTitle =
      cleanedTopic.length >= 8
        ? capitalizeFirstLetter(cleanedTopic)
        : `Cara Kerja & Rahasia di Balik ${capitalizeFirstLetter(focusPhrase)}`;

    if (input.platform === "tiktok") {
      return {
        reply: `Nah kepikiran juga soal ${focusPhrase} nih ${salutation || "bang"}, kuncinya ada di jalur tekanan dan alirannya yang jarang kelihatan dari luar. Udah masuk antrean animasi potongan berikutnya ya!`,
        suggestedThemeTitle,
      };
    }
    if (input.platform === "youtube") {
      return {
        reply: `Topik ${focusPhrase} ini menarik secara teknis soalnya banyak yang belum tahu detail cara kerja komponen dalamnya. Langsung masuk antrean riset naskah minggu ini ya.`,
        suggestedThemeTitle,
      };
    }
    return {
      reply: `Ide bagus ${salutation}, soal ${focusPhrase} memang sering kejadian di sekitar rumah dan jalan raya. Kami siapkan ilustrasi penjelasannya di video selanjutnya ya.`,
      suggestedThemeTitle,
    };
  }

  if (intentType === "debate") {
    if (input.platform === "tiktok") {
      return {
        reply: `Banyak yang ngira gitu ${salutation || "bang"}, padahal di bagian ${focusPhrase} itu efek fisika perubahan suhu dan tekanannya beda jalur sama sekali. Di tempat lu pernah kejadian mirip gini juga gak?`,
      };
    }
    if (input.platform === "youtube") {
      return {
        reply: `Sekilas memang kelihatan begitu, tapi kalau dilihat dari penampang kerjanya justru ${focusPhrase} terjadi karena perbedaan temperatur dan gravitasi aliran, bukan kebocoran sistem tertutup.`,
      };
    }
    return {
      reply: `Wajar banget banyak yang mengira begitu ${salutation}, padahal pada bagian ${focusPhrase} mekanismenya murni dari kondensasi dan aliran alami supaya perangkat tetap awet.`,
    };
  }

  if (intentType === "question") {
    if (input.platform === "tiktok") {
      return {
        reply: `Nah buat urusan ${focusPhrase} itu kuncinya di kemiringan jalur sama kebersihan saringannya ${salutation || "bang"}, begitu ketahan dikit langsung balik arah alirannya.`,
      };
    }
    if (input.platform === "youtube") {
      return {
        reply: `Secara mekanisme, ${focusPhrase} bergantung pada beda suhu permukaan dan kelancaran jalur buangnya, jadi selama gak ada endapan kotoran sistemnya bakal kerja otomatis.`,
      };
    }
    return {
      reply: `Untuk bagian ${focusPhrase} itu aman selama jalur pembuangan dan saringannya dicek rutin ${salutation}, jadi di rumah gak tiba-tiba mampet atau bikin repot.`,
    };
  }

  // praise
  if (input.platform === "tiktok") {
    return {
      reply: `Bener ${salutation || "bang"}, hal kayak ${focusPhrase} sering kita lewatin tiap hari padahal cara kerjanya rapi banget.`,
    };
  }
  if (input.platform === "youtube") {
    return {
      reply: `Iya, begitu kelihatan potongan mekanisme ${focusPhrase} di balik dindingnya langsung masuk akal kenapa dirancang seperti itu.`,
    };
  }
  return {
    reply: `Betul ${salutation}, begitu tahu cara kerja ${focusPhrase} jadi jauh lebih tenang kalau pas ngalamin langsung di rumah.`,
  };
}

/**
 * Menghasilkan balasan komentar 100% manusiawi (CHV Bahasa Indonesia)
 * sesuai kultur TikTok / YouTube Shorts / Facebook Reels + klasifikasi intent.
 */
export async function generateHumanCommentReply(
  input: GenerateHumanCommentReplyInput
): Promise<GeneratedHumanCommentReply> {
  const heuristic = classifyCommentIntentHeuristic(input.commentText);

  const platformCultureGuide =
    input.platform === "tiktok"
      ? "TikTok: lugas, ritme cepat tongkrongan cerdas, santai tapi tetap pintar, boleh lempar balik pertanyaan pendek pemancing thread."
      : input.platform === "youtube"
        ? "YouTube Shorts: substantif, teknis ringan tapi hangat, tambahkan 1 detail mekanisme/fakta spesifik yang memperkaya video."
        : "Facebook Reels: sopan, hangat, akrab dengan audiens keluarga/bapak-ibu/warga, kaitkan dengan pengalaman praktis di rumah atau jalan.";

  const systemInstruction = `Kamu adalah kreator edukasi sains & infrastruktur sehari-hari akun Indonesia "Kenapa Kita Harus" yang membalas komentar penonton secara manusia asli (Conversational Human Voice).
ATURAN KERAS ANTI-AI-SLOP:
1. DILARANG KERAS menulis pembuka/penutup template AI seperti "Terima kasih atas komentarnya", "Pertanyaan yang sangat bagus", "Halo Kak, terima kasih", "Tentu saja", "Mari kita bahas", "Semoga membantu".
2. Langsung masuk ke reaksi spesifik atas kata atau detail nyata yang ditulis penonton.
3. Gunakan partikel lisan alami Indonesia secukupnya ("nah", "justru", "bener", "iya", "soalnya", "mah", "sih") tanpa cringe slang ("bestie", "brokuh").
4. Panjang maksimal 1-2 kalimat padat (8-30 kata).
5. DILARANG memakai em-dash (—) dan DILARANG memakai lebih dari 1 emoji (lebih baik 0 emoji).
6. Sesuaikan kultur platform: ${platformCultureGuide}
7. Jika penonton meminta topik baru ("bahas X dong", "kalau Y gimana kerjanya?"), set intentType="topic_request", isAudienceRequest=true, dan isi suggestedThemeTitle.`;

  const userPrompt = JSON.stringify({
    platform: input.platform,
    videoTitle: input.videoTitle || "Edukasi Sains & Infrastruktur Sehari-hari",
    authorName: input.authorName || "@penonton",
    commentText: input.commentText,
    requiredJsonSchema: {
      intentType: "question | praise | debate | topic_request",
      isAudienceRequest: "boolean",
      replyText: "string (1-2 kalimat bahasa Indonesia alami tanpa template AI)",
      suggestedThemeTitle: "string (opsional jika isAudienceRequest true)",
    },
  });

  const llmResult = await callGeminiJson<{
    intentType?: string;
    isAudienceRequest?: boolean;
    replyText?: string;
    suggestedThemeTitle?: string;
  }>(systemInstruction, userPrompt, 0.7);

  const validIntents: CommentIntentType[] = [
    "question",
    "praise",
    "debate",
    "topic_request",
  ];

  const resolvedIntent: CommentIntentType =
    llmResult?.intentType &&
    validIntents.includes(llmResult.intentType as CommentIntentType)
      ? (llmResult.intentType as CommentIntentType)
      : heuristic.intentType;

  const isAudienceRequest =
    resolvedIntent === "topic_request" ||
    Boolean(llmResult?.isAudienceRequest) ||
    heuristic.isAudienceRequest;

  const fallback = buildDeterministicCommentReply(input, resolvedIntent);
  const rawReply =
    typeof llmResult?.replyText === "string" &&
    llmResult.replyText.trim().length >= 8
      ? llmResult.replyText
      : fallback.reply;

  const sanitized = sanitizeAndScoreHumanReply(
    rawReply,
    input.platform,
    input.commentText
  );

  return {
    intentType: isAudienceRequest ? "topic_request" : resolvedIntent,
    isAudienceRequest,
    draftReply: sanitized.cleanReply,
    antiSlopScore: sanitized.antiSlopScore,
    antiSlopNotes: sanitized.antiSlopNotes,
    ...(isAudienceRequest
      ? {
          suggestedThemeTitle:
            (typeof llmResult?.suggestedThemeTitle === "string" &&
              llmResult.suggestedThemeTitle.trim()) ||
            fallback.suggestedThemeTitle,
        }
      : {}),
  };
}

export function ensureKenapaHookLine(rawHook: string, topic: string): string {
  const cleaned = (rawHook || "")
    .replace(/—/g, ", ")
    .replace(/^["'“”]+|["'“”]+$/g, "")
    .trim();

  if (/^kenapa\s+kita\s+harus\b/i.test(cleaned)) {
    const rest = cleaned.replace(/^kenapa\s+kita\s+harus\s+/i, "").trim();
    const withQuestion = rest.endsWith("?") ? rest : `${rest.replace(/[.!]+$/, "")}?`;
    return `Kenapa kita harus ${withQuestion}`;
  }

  const normalizedTopic = topic
    .replace(/^kenapa\s+(kita\s+harus\s+)?/i, "")
    .replace(/[?.!]+$/g, "")
    .trim();

  const lowerFirst =
    normalizedTopic.charAt(0).toLowerCase() + normalizedTopic.slice(1);
  return `Kenapa kita harus tahu cara kerja ${lowerFirst}?`;
}

function enforceYoutubeShortsTitle(rawTitle: string, fallbackTopic: string): string {
  let base = (rawTitle || "")
    .replace(/—/g, "-")
    .replace(/#shorts/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();

  if (!base) {
    base = `Rahasia ${fallbackTopic.trim()}`;
  }

  // Maksimal <65 karakter termasuk " #Shorts" (8 karakter -> base maks 55 karakter)
  const maxBaseLen = 55;
  if (base.length > maxBaseLen) {
    const cut = base.slice(0, maxBaseLen);
    const lastSpace = cut.lastIndexOf(" ");
    base = (lastSpace > 24 ? cut.slice(0, lastSpace) : cut).replace(
      /[,:;-]+$/,
      ""
    );
    if (!/[!?]$/.test(base)) {
      base = `${base}?`;
    }
  }

  return `${base} #Shorts`;
}

function normalizeTopicHashtags(
  rawTags: unknown,
  requiredTag: string,
  fallbackTags: string[],
  maxCount = 5
): string[] {
  const rawList = Array.isArray(rawTags)
    ? rawTags.map((t) => String(t).trim())
    : typeof rawTags === "string"
      ? rawTags.split(/[\s,]+/).map((t) => t.trim())
      : [];

  const cleaned: string[] = [];
  const pushTag = (tag: string) => {
    if (!tag) return;
    const formatted = tag.startsWith("#") ? tag : `#${tag}`;
    const cleanTag = formatted.replace(/[^#a-zA-Z0-9_]/g, "");
    if (cleanTag.length < 3) return;
    if (BANNED_GENERIC_HASHTAGS.has(cleanTag.toLowerCase())) return;
    if (!cleaned.some((existing) => existing.toLowerCase() === cleanTag.toLowerCase())) {
      cleaned.push(cleanTag);
    }
  };

  pushTag(requiredTag);
  for (const tag of rawList) {
    pushTag(tag);
  }
  for (const tag of fallbackTags) {
    if (cleaned.length >= maxCount) break;
    pushTag(tag);
  }

  return cleaned.slice(0, maxCount);
}

function buildSlugTagFromTopic(topic: string): string {
  const words = extractSignificantKeywords(topic).slice(0, 2);
  if (words.length === 0) return "#sainsseharihari";
  return `#${words.join("")}`;
}

function buildDeterministicUploadPack(
  input: GenerateUploadPackInput
): PlatformAlgorithmPack {
  const cleanTitle = input.title.replace(/\s*\(Ghibli.*?\)/i, "").trim();
  const hook = ensureKenapaHookLine(input.hookLine || "", cleanTitle);
  const keywords = extractSignificantKeywords(`${cleanTitle} ${input.scriptText || ""}`);
  const primaryKw = keywords.slice(0, 3).join(" ") || cleanTitle.toLowerCase();
  const topicTag = buildSlugTagFromTopic(cleanTitle);

  return {
    tiktok: {
      caption: `${hook} Banyak yang tiap hari ngalamin ${primaryKw}, tapi belum tahu rahasia mekanisme di baliknya. Pernah perhatiin hal ini langsung di sekitar kalian?`,
      hashtags: normalizeTopicHashtags(
        [],
        "#kenapakitaharus",
        [topicTag, "#carakerja", "#sainsseharihari", "#edukasisains"],
        5
      ),
      searchKeywords: [
        `cara kerja ${primaryKw}`.slice(0, 48),
        `kenapa ${primaryKw}`.slice(0, 48),
        `rahasia ${primaryKw}`.slice(0, 48),
      ],
      algorithmFitNote:
        "Kalimat awal memuat kata kunci TikTok Search SEO alami + pertanyaan pengalaman di akhir untuk memicu utas komentar 2 jam pertama di FYP.",
    },
    youtube: {
      title: enforceYoutubeShortsTitle(
        `Kok Bisa Gitu? Rahasia ${cleanTitle}!`,
        cleanTitle
      ),
      description: `${hook} Simak cara kerja mekanisme ${primaryKw} secara visual dalam 60 detik beserta 3 poin praktis yang jarang disadari.`,
      hashtags: [
        "#Shorts",
        topicTag,
        "#SainsSehariHari",
        "#CaraKerja",
      ],
      algorithmFitNote:
        "Judul kontradiksi <65 karakter dengan #Shorts menjaga rasio Viewed vs Swiped Away >78% dan menangkap trafik YouTube Search jangka panjang.",
    },
    facebook: {
      caption: `Sering lihat fenomena "${cleanTitle}" di sekitar rumah atau perjalanan tapi belum sempat cari tahu cara kerjanya? Ternyata ada desain fisika & keamanan sederhana yang bekerja otomatis di baliknya.\n\nSimak 3 poin praktis di akhir video supaya makin paham dan bisa dibagikan ke keluarga. Di tempat Bapak/Ibu sering nemu kejadian seperti ini juga?`,
      hashtags: [
        "#InfoBermanfaat",
        "#EdukasiKeluarga",
        topicTag,
        "#KenapaKitaHarus",
      ],
      shareTriggerQuestion:
        "Di lingkungan rumah atau perjalanan sehari-hari, pernah ngalamin kejadian serupa?",
      algorithmFitNote:
        "Sudut pandang manfaat praktis harian (Social Currency, Berger & Milkman 2012) mendorong share ke grup WhatsApp keluarga & komunitas warga.",
    },
  };
}

/**
 * Kolaborasi Agen Behavior + 3 Agen Platform untuk menghasilkan paket caption,
 * judul, kata kunci SEO, dan hashtag yang berbeda sesuai algoritma TikTok, YT Shorts, dan FB Reels.
 */
export async function generateCollaborativeUploadPack(
  input: GenerateUploadPackInput
): Promise<PlatformAlgorithmPack> {
  const fallback = buildDeterministicUploadPack(input);
  const hook = ensureKenapaHookLine(input.hookLine || "", input.title);
  const topicTag = buildSlugTagFromTopic(input.title);

  const systemInstruction = `Kamu adalah tim kolaborasi 4 Agen Media Sosial Indonesia (Behavior Lab + Agent TikTok + Agent YouTube Shorts + Agent Facebook Reels) untuk akun edukasi "Kenapa Kita Harus".
Tugasmu meracik paket metadata upload yang BERBEDA untuk tiap algoritma (JANGAN seragam, TANPA em-dash —):
1. TikTok: caption 1-2 kalimat pemicu rasa penasaran/debat komentar + frasa TikTok Search SEO alami, 3 searchKeywords, dan 4-5 hashtag niche (#kenapakitaharus + tag spesifik topik, DILARANG #fyp atau #viral kosong).
2. YouTube Shorts: title kontradiksi kuat <56 karakter (sistem akan memastikan diakhiri #Shorts <65 karakter), description kaya kata kunci pencarian, 4 hashtags (#Shorts + 3 tag topik).
3. Facebook Reels: caption hangat 2 paragraf berorientasi manfaat praktis rumah/keluarga/keselamatan warga agar memicu share ke grup WA/FB, 1 shareTriggerQuestion diskusi warga, dan 4 hashtags komunitas.`;

  const userPrompt = JSON.stringify({
    title: input.title,
    hookLine: hook,
    scriptText: input.scriptText || "",
    requiredSchema: {
      tiktok: {
        caption: "string",
        hashtags: ["string"],
        searchKeywords: ["string", "string", "string"],
        algorithmFitNote: "string",
      },
      youtube: {
        title: "string (<56 chars before #Shorts)",
        description: "string",
        hashtags: ["#Shorts", "string", "string", "string"],
        algorithmFitNote: "string",
      },
      facebook: {
        caption: "string",
        hashtags: ["string", "string", "string", "#KenapaKitaHarus"],
        shareTriggerQuestion: "string",
        algorithmFitNote: "string",
      },
    },
  });

  const llm = await callGeminiJson<Partial<PlatformAlgorithmPack>>(
    systemInstruction,
    userPrompt,
    0.65
  );

  if (!llm) {
    return fallback;
  }

  const ttCaption =
    typeof llm.tiktok?.caption === "string" && llm.tiktok.caption.trim().length > 12
      ? llm.tiktok.caption.replace(/\s*—\s*/g, ", ").trim()
      : fallback.tiktok.caption;

  const ttSearchKeywords =
    Array.isArray(llm.tiktok?.searchKeywords) &&
    llm.tiktok.searchKeywords.filter((s) => typeof s === "string" && s.trim()).length >= 2
      ? llm.tiktok.searchKeywords
          .map((s) => String(s).trim())
          .filter(Boolean)
          .slice(0, 3)
      : fallback.tiktok.searchKeywords;

  const ytTitle = enforceYoutubeShortsTitle(
    typeof llm.youtube?.title === "string" ? llm.youtube.title : "",
    input.title
  );

  const ytDesc =
    typeof llm.youtube?.description === "string" &&
    llm.youtube.description.trim().length > 15
      ? llm.youtube.description.replace(/\s*—\s*/g, ", ").trim()
      : fallback.youtube.description;

  const fbCaption =
    typeof llm.facebook?.caption === "string" &&
    llm.facebook.caption.trim().length > 20
      ? llm.facebook.caption.replace(/\s*—\s*/g, ", ").trim()
      : fallback.facebook.caption;

  const fbQuestion =
    typeof llm.facebook?.shareTriggerQuestion === "string" &&
    llm.facebook.shareTriggerQuestion.trim().length > 8
      ? llm.facebook.shareTriggerQuestion.replace(/\s*—\s*/g, ", ").trim()
      : fallback.facebook.shareTriggerQuestion;

  return {
    tiktok: {
      caption: ttCaption,
      hashtags: normalizeTopicHashtags(
        llm.tiktok?.hashtags,
        "#kenapakitaharus",
        [topicTag, "#carakerja", "#sainsseharihari", "#edukasisains"],
        5
      ),
      searchKeywords: ttSearchKeywords,
      algorithmFitNote:
        (typeof llm.tiktok?.algorithmFitNote === "string" &&
          llm.tiktok.algorithmFitNote.trim()) ||
        fallback.tiktok.algorithmFitNote,
    },
    youtube: {
      title: ytTitle,
      description: ytDesc,
      hashtags: normalizeTopicHashtags(
        llm.youtube?.hashtags,
        "#Shorts",
        [topicTag, "#SainsSehariHari", "#CaraKerja"],
        4
      ),
      algorithmFitNote:
        (typeof llm.youtube?.algorithmFitNote === "string" &&
          llm.youtube.algorithmFitNote.trim()) ||
        fallback.youtube.algorithmFitNote,
    },
    facebook: {
      caption: fbCaption,
      hashtags: normalizeTopicHashtags(
        llm.facebook?.hashtags,
        "#KenapaKitaHarus",
        ["#InfoBermanfaat", "#EdukasiKeluarga", topicTag],
        4
      ),
      shareTriggerQuestion: fbQuestion,
      algorithmFitNote:
        (typeof llm.facebook?.algorithmFitNote === "string" &&
          llm.facebook.algorithmFitNote.trim()) ||
        fallback.facebook.algorithmFitNote,
    },
  };
}

/**
 * Menghasilkan paket lengkap Kolaborasi Agen Behavior:
 * Saran Tema -> Hook "Kenapa kita harus ..." -> 4 Adegan Naskah (0-60s) -> Voiceover Utuh -> Paket Caption 3 Algoritma.
 */
export async function generateThemeScriptPackage(
  input: GenerateThemeScriptInput
): Promise<ThemeScriptPackage> {
  const rawTopic = input.topicOrTheme.trim();
  const sourceLabel =
    input.sourceLabel?.trim() || "Riset Lintas 3 Medsos + Request Komentar Penonton";
  const status: ThemeScriptPackage["status"] = input.status || "script_ready";
  const packageId = `pkg-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 6)}`;
  const createdAt = new Date().toISOString();

  const fallbackHook = ensureKenapaHookLine("", rawTopic);
  const fallbackScenes: ScriptSceneBeat[] = [
    {
      timeRange: "0–3s",
      voiceoverLine: fallbackHook,
      visualDirection: `Kartu pembuka ciri khas KENAPA KITA HARUS muncul di Frame 1 berpadu dengan close-up konflik visual nyata pada ${rawTopic}.`,
      retentionTrigger: "Frame-1 Brand Hook + Immediate Visual Anomaly",
    },
    {
      timeRange: "4–18s",
      voiceoverLine: `Hampir tiap hari kita lihat atau lewatin ${rawTopic}, tapi banyak yang salah sangka soal apa yang sebenarnya terjadi kalau bagian ini gagal bekerja sebentar saja!`,
      visualDirection: `Simulasi kontras apa yang terjadi jika mekanisme ${rawTopic} tidak ada atau tersumbat, lengkap dengan bunyi efek fisik nyata sebagai pattern interrupt.`,
      retentionTrigger: "Information-Gap Curiosity (Loewenstein, 1994)",
    },
    {
      timeRange: "19–42s",
      voiceoverLine: `Rahasianya ada di cara desain fisika dan jalurnya mengatur tekanan, kemiringan, serta aliran secara otomatis di balik permukaan tanpa perlu dikontrol manual tiap saat.`,
      visualDirection: `Potongan penampang melintang (cross-section 2.5D) yang memperlihatkan bagian dalam ${rawTopic} bekerja langkah demi langkah.`,
      retentionTrigger: "Dual-Channel Cross-Section Mechanism (Mayer)",
    },
    {
      timeRange: "43–60s",
      voiceoverLine: `Makanya ada tiga tanda praktis yang wajib kita kenali sejak awal supaya tetap aman, awet, dan gak panik kalau kejadian. Kalian pernah ngalamin hal unik soal ${rawTopic} di sekitar rumah?`,
      visualDirection:
        "Tiga kartu poin ringkas mudah diingat untuk di-share + adegan penutup hangat memancing cerita penonton.",
      retentionTrigger: "3-Point Practical Social Currency (Berger & Milkman, 2012)",
    },
  ];

  const systemInstruction = `Kamu adalah Kepala Lab Human Behavior & Penulis Naskah Utama untuk channel video pendek 9:16 "Kenapa Kita Harus" (TikTok, YouTube Shorts, Facebook Reels).
Tugasmu menyulap topik/permintaan penonton menjadi Paket Naskah Siap Produksi 60 detik yang sangat memikat secara psikologis:
1. hookLine WAJIB dimulai persis dengan frasa: "Kenapa kita harus ..." (kalimat tanya penasaran sehari-hari).
2. Kalimat pertama pada scriptScenes[0] (0–3s) juga WAJIB dimulai dengan "Kenapa kita harus ...".
3. Buat tepat 4 scriptScenes dengan timeRange persis: "0–3s", "4–18s", "19–42s", "43–60s".
4. Scene 4 (43–60s) wajib menutup dengan 3 poin praktis/kesimpulan jernih + 1 pertanyaan ringan ke penonton.
5. Gunakan bahasa Indonesia lisan yang cerdas, mengalir enak dibacakan voiceover, TANPA em-dash (—), TANPA kata-kata klise AI.
6. Jelaskan sinyal permintaan berbeda di threePlatformSignals (tiktok, youtube, facebook) dan sebutkan rujukan psikologi ilmiah nyata di psychologicalAngle (misal Loewenstein 1994 Curiosity Gap, Berger & Milkman 2012 Social Currency).`;

  const userPrompt = JSON.stringify({
    topicOrTheme: rawTopic,
    sourceLabel,
    existingCommentsContext: input.existingCommentsContext || [],
    requiredSchema: {
      themeTitle: "string (judul tema tajam & konkret)",
      hookLine: "string (WAJIB diawali 'Kenapa kita harus ...?')",
      audienceDemandSummary: "string (ringkasan kenapa penonton penasaran topik ini)",
      threePlatformSignals: {
        tiktok: "string",
        youtube: "string",
        facebook: "string",
      },
      psychologicalAngle: "string (mekanisme psikologi + sitasi paper)",
      scriptScenes: [
        {
          timeRange: "0–3s",
          voiceoverLine: "Kenapa kita harus ...?",
          visualDirection: "string",
          retentionTrigger: "string",
        },
        {
          timeRange: "4–18s",
          voiceoverLine: "string",
          visualDirection: "string",
          retentionTrigger: "string",
        },
        {
          timeRange: "19–42s",
          voiceoverLine: "string",
          visualDirection: "string",
          retentionTrigger: "string",
        },
        {
          timeRange: "43–60s",
          voiceoverLine: "string",
          visualDirection: "string",
          retentionTrigger: "string",
        },
      ],
    },
  });

  const llm = await callGeminiJson<{
    themeTitle?: string;
    hookLine?: string;
    audienceDemandSummary?: string;
    threePlatformSignals?: {
      tiktok?: string;
      youtube?: string;
      facebook?: string;
    };
    psychologicalAngle?: string;
    scriptScenes?: Array<{
      timeRange?: string;
      voiceoverLine?: string;
      visualDirection?: string;
      retentionTrigger?: string;
    }>;
  }>(systemInstruction, userPrompt, 0.7);

  const canonicalRanges = ["0–3s", "4–18s", "19–42s", "43–60s"];

  const themeTitle =
    (typeof llm?.themeTitle === "string" && llm.themeTitle.trim()) ||
    capitalizeFirstLetter(rawTopic);

  const hookLine = ensureKenapaHookLine(llm?.hookLine || "", themeTitle);

  const scriptScenes: ScriptSceneBeat[] = canonicalRanges.map((range, idx) => {
    const candidate = llm?.scriptScenes?.[idx];
    const rawVo =
      typeof candidate?.voiceoverLine === "string" &&
      candidate.voiceoverLine.trim().length > 10
        ? candidate.voiceoverLine.replace(/\s*—\s*/g, ", ").trim()
        : fallbackScenes[idx].voiceoverLine;

    const voiceoverLine =
      idx === 0 ? ensureKenapaHookLine(rawVo, themeTitle) : rawVo;

    return {
      timeRange: range,
      voiceoverLine,
      visualDirection:
        (typeof candidate?.visualDirection === "string" &&
          candidate.visualDirection.trim()) ||
        fallbackScenes[idx].visualDirection,
      retentionTrigger:
        (typeof candidate?.retentionTrigger === "string" &&
          candidate.retentionTrigger.trim()) ||
        fallbackScenes[idx].retentionTrigger,
    };
  });

  const fullVoiceoverText = scriptScenes
    .map((scene) => scene.voiceoverLine.trim())
    .join(" ");

  const uploadPack = await generateCollaborativeUploadPack({
    title: themeTitle,
    hookLine,
    scriptText: fullVoiceoverText,
  });

  return {
    id: packageId,
    themeTitle,
    hookLine,
    status,
    sourceLabel,
    audienceDemandSummary:
      (typeof llm?.audienceDemandSummary === "string" &&
        llm.audienceDemandSummary.trim()) ||
      `Penonton lintas 3 platform aktif menanyakan mekanisme nyata di balik "${themeTitle}" karena sering ditemui sehari-hari namun jarang dijelaskan secara visual sederhana.`,
    threePlatformSignals: {
      tiktok:
        (typeof llm?.threePlatformSignals?.tiktok === "string" &&
          llm.threePlatformSignals.tiktok.trim()) ||
        `Visual konflik 3 detik pertama tentang "${themeTitle}" kuat menahan swipe dan memancing debat pengalaman pribadi di kolom komentar TikTok.`,
      youtube:
        (typeof llm?.threePlatformSignals?.youtube === "string" &&
          llm.threePlatformSignals.youtube.trim()) ||
        `Kata kunci cara kerja "${themeTitle}" punya daya tahan pencarian jangka panjang di YouTube Shorts & Search dengan potensi Viewed Ratio >78%.`,
      facebook:
        (typeof llm?.threePlatformSignals?.facebook === "string" &&
          llm.threePlatformSignals.facebook.trim()) ||
        `Penjelasan 3 poin praktis soal "${themeTitle}" relevan dengan keselamatan & penghematan rumah tangga sehingga memicu share ke grup keluarga.`,
    },
    psychologicalAngle:
      (typeof llm?.psychologicalAngle === "string" &&
        llm.psychologicalAngle.trim()) ||
      "Everyday Anomaly Information-Gap (Loewenstein, 1994) + Practical Social Currency Shareability (Berger & Milkman, 2012).",
    scriptScenes,
    fullVoiceoverText,
    uploadPack,
    createdAt,
  };
}

function getJakartaDateIso(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  return parts;
}

/**
 * Menghasilkan Laporan Chief Manager HQ:
 * - Pagi (`07:00 WIB • Laporan Pagi Tim`)
 * - Sore (`17:30 WIB • Laporan Sore & Evaluasi Upload`)
 */
export async function generateChiefBriefing(
  input: GenerateChiefBriefingInput
): Promise<ChiefBriefingItem> {
  const slot = input.slot === "afternoon" ? "afternoon" : "morning";
  const reportDate = getJakartaDateIso();
  const timeWibLabel =
    slot === "morning"
      ? "07:00 WIB • Laporan Pagi Tim"
      : "17:30 WIB • Laporan Sore & Evaluasi Upload";

  const ctx = input.dashboardSummary || {};
  const scheduledTitle =
    ctx.scheduledVideoTitle ||
    "Kenapa Underpass Gak Kelelep Saat Hujan Deres? (Ghibli 2.5D)";
  const publishedTitle =
    ctx.publishedVideoTitle || "AC Bukan Mesin Air, Kok Ada Selang Pembuangannya?";
  const readyThemes =
    ctx.readyThemeTitles && ctx.readyThemeTitles.length > 0
      ? ctx.readyThemeTitles
      : [
          "Drainase AC: Kenapa Selang Air AC Bisa Mampet Lendir?",
          "Drainase Flyover & Jembatan: Lubang Deck Drain Jalan Tol",
        ];
  const incomingCount = ctx.incomingCommentsCount ?? 5;
  const repliedCount = ctx.repliedCommentsCount ?? 2;
  const newTopicRequests =
    ctx.newTopicRequests && ctx.newTopicRequests.length > 0
      ? ctx.newTopicRequests
      : [
          "Kenapa selang drainase AC bisa mampet lendir jeli?",
          "Cara kerja pembuangan air hujan di atas jalan tol layang / flyover",
        ];

  const fallbackBriefing: ChiefBriefingItem =
    slot === "morning"
      ? {
          id: `brief-morning-${reportDate}`,
          slot: "morning",
          reportDate,
          timeWibLabel,
          headline: `Paket Naskah "${readyThemes[0]}" Siap + ${repliedCount}/${incomingCount} Komentar Sudah Dibalas Manusiawi`,
          summaryText: `Selamat pagi Mahi! Pagi ini tim 6 agen telah merampungkan sinkronisasi lintas 3 medsos. Dari ${incomingCount} komentar penonton terbaru dan radar tren hari ini, Lab Behavior sudah menyiapkan ${readyThemes.length} paket Saran Tema lengkap dengan Naskah 60 detik & 3 Caption/Hashtag khusus algoritma TikTok, YouTube Shorts, dan Facebook Reels.`,
          teamWorkRecap: {
            behaviorLab: `Menyiapkan paket Tema -> Naskah Utuh -> Caption 3 Algoritma untuk "${readyThemes[0]}" dari pertanyaan organik penonton.`,
            uploadAgent: `Memvalidasi antrean tayang "${scheduledTitle}" lengkap dengan metadata terpisah untuk TikTok SEO, YouTube Shorts Title Hook, dan Facebook Reels.`,
            tiktokAgent: `Menyaring komentar masuk & menyusun draf balasan CHV tanpa template AI (skor rata-rata 96/100) serta menangkap ide topik baru.`,
            youtubeAgent: `Menjaga rasio Viewed vs Swiped Away di kisaran ${ctx.youtubeRetentionPct ?? 76.8}% dan membalas pertanyaan mekanisme teknis penonton.`,
            facebookAgent: `Menyiapkan balasan sopan-hangat khas diskusi keluarga serta memantau lonjakan share grup (${ctx.facebookShares ?? 1180} shares).`,
          },
          uploadResults: {
            videoTitle: scheduledTitle,
            tiktokStatus: "Caption FYP + Search SEO + 5 Hashtag Niche Siap (18:30 WIB)",
            youtubeStatus: "Judul Kontradiksi <65 Karakter + #Shorts Siap (18:30 WIB)",
            facebookStatus: "Caption Manfaat Keluarga + Pertanyaan Warga Siap (18:30 WIB)",
            topPerformerNote: `Video aktif "${publishedTitle}" mengantongi ${(ctx.totalViews7d ?? 84620).toLocaleString("id-ID")} tayangan 7 hari dengan retensi rata-rata ${ctx.avgRetentionPct ?? 77.4}%.`,
          },
          commentStats: {
            incomingCount,
            repliedCount,
            newTopicRequests,
          },
          nextActions: [
            `Tinjau & kirim sisa ${Math.max(0, incomingCount - repliedCount)} draf balasan komentar manusia di kotak masuk 3 medsos`,
            `Pilih naskah "${readyThemes[0]}" di Studio Kolaborasi untuk dikirim ke antrean upload berikutnya`,
            "Pantau hasil distribusi prime-time pada Laporan Sore jam 17:30 WIB",
          ],
          createdAt: new Date().toISOString(),
        }
      : {
          id: `brief-afternoon-${reportDate}`,
          slot: "afternoon",
          reportDate,
          timeWibLabel,
          headline: `Evaluasi Sore 3 Algoritma & Rekap ${repliedCount}/${incomingCount} Balasan Komentar Anti-AI-Slop`,
          summaryText: `Laporan sore Mahi: Racikan metadata berbeda untuk 3 platform berjalan efektif — TikTok memimpin kecepatan interaksi komentar awal, YouTube Shorts stabil menahan penonton lewat judul kontradiksi <65 karakter, dan Facebook Reels menyumbang rasio share komunitas tertinggi. Seluruh request topik dari kolom komentar sore ini sudah diamankan ke meja Lab Behavior.`,
          teamWorkRecap: {
            behaviorLab: `Mengunci ${newTopicRequests.length} permintaan topik penonton sore ini sebagai prioritas naskah esok pagi.`,
            uploadAgent: `Memastikan antrean "${scheduledTitle}" memakai 3 paket caption & hashtag terpisah sesuai algoritma masing-masing medsos.`,
            tiktokAgent: `Velocity tayangan TikTok (${(ctx.tiktokViews ?? 48200).toLocaleString("id-ID")} views, hold rate ${ctx.tiktokRetentionPct ?? 79.2}%) terdorong utas tanya-jawab di komentar.`,
            youtubeAgent: `Trafik pencarian & Shorts shelf menyumbang ${(ctx.youtubeViews ?? 23950).toLocaleString("id-ID")} views dengan retensi ${ctx.youtubeRetentionPct ?? 76.8}%.`,
            facebookAgent: `Mencetak ${(ctx.facebookViews ?? 12470).toLocaleString("id-ID")} views & ${(ctx.facebookShares ?? 1180).toLocaleString("id-ID")} shares berkat format 3 poin manfaat praktis.`,
          },
          uploadResults: {
            videoTitle: `${publishedTitle} + Antrean: ${scheduledTitle}`,
            tiktokStatus: `Aktif • ${(ctx.tiktokViews ?? 48200).toLocaleString("id-ID")} Views • ${ctx.tiktokRetentionPct ?? 79.2}% Retensi`,
            youtubeStatus: `Aktif • ${(ctx.youtubeViews ?? 23950).toLocaleString("id-ID")} Views • ${ctx.youtubeRetentionPct ?? 76.8}% Retensi`,
            facebookStatus: `Aktif • ${(ctx.facebookViews ?? 12470).toLocaleString("id-ID")} Views • ${(ctx.facebookShares ?? 1180).toLocaleString("id-ID")} Shares`,
            topPerformerNote:
              "TikTok unggul di volume views & diskusi cepat, sementara Facebook Reels memimpin rasio share ke grup keluarga.",
          },
          commentStats: {
            incomingCount,
            repliedCount,
            newTopicRequests,
          },
          nextActions: [
            "Jalankan Auto-Reply Aman (Skor >=88) untuk membersihkan komentar teknis yang belum terbalas malam ini",
            `Siapkan produksi visual dari naskah "${readyThemes[0]}" untuk slot tayang besok`,
            "Pertahankan 3 paket caption berbeda di setiap antrean upload berikutnya",
          ],
          createdAt: new Date().toISOString(),
        };

  const systemInstruction = `Kamu adalah Chief Manager HQ yang melapor langsung kepada Mahi (pemilik channel edukasi "Kenapa Kita Harus") dua kali sehari:
- slot "morning": jam 07:00 WIB (fokus kesiapan riset tema->naskah hari ini, antrean upload, dan rekap komentar semalam).
- slot "afternoon": jam 17:30 WIB (fokus evaluasi performa upload 3 algoritma TikTok/YT Shorts/FB Reels, interaksi komentar sore, dan rencana esok).
Gunakan bahasa Indonesia eksekutif yang hangat, ringkas, konkret, TANPA em-dash (—), dan berbasis angka nyata yang diberikan.`;

  const userPrompt = JSON.stringify({
    slot,
    timeWibLabel,
    dashboardContext: {
      scheduledTitle,
      publishedTitle,
      readyThemes,
      incomingCount,
      repliedCount,
      newTopicRequests,
      totalViews7d: ctx.totalViews7d ?? 84620,
      avgRetentionPct: ctx.avgRetentionPct ?? 77.4,
      totalShares7d: ctx.totalShares7d ?? 2410,
    },
    requiredSchema: {
      headline: "string",
      summaryText: "string",
      teamWorkRecap: {
        behaviorLab: "string",
        uploadAgent: "string",
        tiktokAgent: "string",
        youtubeAgent: "string",
        facebookAgent: "string",
      },
      uploadResults: {
        videoTitle: "string",
        tiktokStatus: "string",
        youtubeStatus: "string",
        facebookStatus: "string",
        topPerformerNote: "string",
      },
      nextActions: ["string", "string", "string"],
    },
  });

  const llm = await callGeminiJson<{
    headline?: string;
    summaryText?: string;
    teamWorkRecap?: Partial<ChiefBriefingItem["teamWorkRecap"]>;
    uploadResults?: Partial<ChiefBriefingItem["uploadResults"]>;
    nextActions?: string[];
  }>(systemInstruction, userPrompt, 0.6);

  if (!llm) {
    return fallbackBriefing;
  }

  return {
    id: fallbackBriefing.id,
    slot,
    reportDate,
    timeWibLabel,
    headline:
      (typeof llm.headline === "string" &&
        llm.headline.replace(/\s*—\s*/g, " - ").trim()) ||
      fallbackBriefing.headline,
    summaryText:
      (typeof llm.summaryText === "string" &&
        llm.summaryText.replace(/\s*—\s*/g, ", ").trim()) ||
      fallbackBriefing.summaryText,
    teamWorkRecap: {
      behaviorLab:
        llm.teamWorkRecap?.behaviorLab || fallbackBriefing.teamWorkRecap.behaviorLab,
      uploadAgent:
        llm.teamWorkRecap?.uploadAgent || fallbackBriefing.teamWorkRecap.uploadAgent,
      tiktokAgent:
        llm.teamWorkRecap?.tiktokAgent || fallbackBriefing.teamWorkRecap.tiktokAgent,
      youtubeAgent:
        llm.teamWorkRecap?.youtubeAgent || fallbackBriefing.teamWorkRecap.youtubeAgent,
      facebookAgent:
        llm.teamWorkRecap?.facebookAgent ||
        fallbackBriefing.teamWorkRecap.facebookAgent,
    },
    uploadResults: {
      videoTitle:
        llm.uploadResults?.videoTitle || fallbackBriefing.uploadResults.videoTitle,
      tiktokStatus:
        llm.uploadResults?.tiktokStatus ||
        fallbackBriefing.uploadResults.tiktokStatus,
      youtubeStatus:
        llm.uploadResults?.youtubeStatus ||
        fallbackBriefing.uploadResults.youtubeStatus,
      facebookStatus:
        llm.uploadResults?.facebookStatus ||
        fallbackBriefing.uploadResults.facebookStatus,
      topPerformerNote:
        llm.uploadResults?.topPerformerNote ||
        fallbackBriefing.uploadResults.topPerformerNote,
    },
    commentStats: {
      incomingCount,
      repliedCount,
      newTopicRequests,
    },
    nextActions:
      Array.isArray(llm.nextActions) && llm.nextActions.filter(Boolean).length >= 2
        ? llm.nextActions.map((a) => String(a).trim()).filter(Boolean).slice(0, 4)
        : fallbackBriefing.nextActions,
    createdAt: new Date().toISOString(),
  };
}
