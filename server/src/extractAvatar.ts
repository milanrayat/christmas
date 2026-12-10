import { mockAvatarTraits, normalizeAvatarTraits, type AvatarTraits } from '@brickwinter/shared';

const GEMINI_KEY = process.env.GEMINI_API_KEY ?? '';
const OPENAI_KEY = process.env.OPENAI_API_KEY ?? '';
const GEMINI_MODEL = process.env.GEMINI_MODEL ?? 'gemini-2.0-flash';
const OPENAI_MODEL = process.env.OPENAI_MODEL ?? 'gpt-4o-mini';

const TRAIT_INSTRUCTION = `You are styling a glossy toy-brick minifigure after a person's photo.
Look at the face and clothing and return STRICT JSON only, no prose, matching exactly this schema:
{
  "displayName": string (a short playful brick-figure name, max 18 chars),
  "skinToneHex": string (#rrggbb matching the person's skin tone),
  "skinMode": "realistic" | "classic-yellow",
  "hairStyle": "none" | "buzz" | "short" | "bob" | "curly" | "ponytail",
  "hairColorHex": string,
  "facialHair": "none" | "stubble" | "mustache" | "goatee" | "full-beard",
  "facialHairColorHex": string,
  "glasses": "none" | "round" | "square" | "aviator",
  "glassesColorHex": string,
  "eyebrowStyle": "thin" | "thick" | "unibrow",
  "mouthStyle": "smile" | "grin" | "neutral" | "open-smile",
  "freckles": boolean,
  "jacketColorHex": string,
  "holidayHat": "none" | "santa" | "elf" | "beanie" | "antlers"
}
Pick holidayHat freely (default "santa"). Everything must be valid JSON.`;

export interface ExtractOutcome {
  traits: AvatarTraits;
  source: 'llm' | 'mock';
}

/** Stateless: parses the data URL in memory, returns traits, keeps nothing. */
export async function extractAvatarFromImage(imageDataUrl: string): Promise<ExtractOutcome> {
  if (GEMINI_KEY) {
    try {
      return { traits: await callGemini(imageDataUrl), source: 'llm' };
    } catch (error) {
      console.error('Gemini extraction failed, using mock:', error);
    }
  } else if (OPENAI_KEY) {
    try {
      return { traits: await callOpenAI(imageDataUrl), source: 'llm' };
    } catch (error) {
      console.error('OpenAI extraction failed, using mock:', error);
    }
  }
  const seed = imageDataUrl.slice(-1024) + imageDataUrl.length;
  return { traits: mockAvatarTraits(seed), source: 'mock' };
}

function parseTraits(jsonText: string): AvatarTraits {
  const cleaned = jsonText.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '');
  return normalizeAvatarTraits(JSON.parse(cleaned));
}

async function callGemini(imageDataUrl: string): Promise<AvatarTraits> {
  const match = /^data:(image\/[a-zA-Z+]+);base64,(.+)$/.exec(imageDataUrl);
  if (!match) throw new Error('image must be a base64 data URL');
  const [, mime, base64] = match as unknown as [string, string, string];
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_KEY}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: TRAIT_INSTRUCTION },
              { inlineData: { mimeType: mime, data: base64 } },
            ],
          },
        ],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.4 },
      }),
    },
  );
  if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
  return parseTraits(text);
}

async function callOpenAI(imageDataUrl: string): Promise<AvatarTraits> {
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${OPENAI_KEY}`,
    },
    body: JSON.stringify({
      model: OPENAI_MODEL,
      temperature: 0.4,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: TRAIT_INSTRUCTION },
            { type: 'image_url', image_url: { url: imageDataUrl } },
          ],
        },
      ],
    }),
  });
  if (!res.ok) throw new Error(`OpenAI HTTP ${res.status}`);
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return parseTraits(data.choices?.[0]?.message?.content ?? '');
}
