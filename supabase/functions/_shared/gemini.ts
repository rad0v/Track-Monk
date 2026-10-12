/**
 * Calls the Gemini API (generateContent) and returns the model's raw text.
 * Docs: https://ai.google.dev/api/generate-content
 *
 * The API key and model come from the server environment; they never reach the app.
 * Errors are sorted into the few cases the app can act on.
 */

export type GeminiErrorKind =
  /** Quota or overload (HTTP 429/503): worth trying again later. */
  | 'busy'
  /** The model refused the prompt. */
  | 'blocked'
  /** Anything else: bad key, network, empty reply. */
  | 'failed';

export class GeminiError extends Error {
  constructor(
    public kind: GeminiErrorKind,
    message: string,
  ) {
    super(message);
    this.name = 'GeminiError';
  }
}

export type GeminiConfig = {
  apiKey: string;
  model: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
};

type GenerateResponse = {
  candidates?: { content?: { parts?: { text?: string }[] } }[];
  promptFeedback?: { blockReason?: string };
};

export async function generateText(
  config: GeminiConfig,
  prompt: { system: string; user: string },
): Promise<string> {
  if (!config.apiKey) throw new GeminiError('failed', 'GEMINI_API_KEY is not set');
  const doFetch = config.fetch ?? fetch;
  let res: Response;
  try {
    res = await doFetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.model)}:generateContent`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': config.apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: prompt.system }] },
          contents: [{ role: 'user', parts: [{ text: prompt.user }] }],
          generationConfig: {
            temperature: 0.4,
            // Room for any internal reasoning as well as the short JSON answer.
            maxOutputTokens: 2048,
            responseMimeType: 'application/json',
          },
        }),
        signal: AbortSignal.timeout(config.timeoutMs ?? 25_000),
      },
    );
  } catch (e) {
    const timedOut = e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError');
    throw new GeminiError('failed', timedOut ? 'Gemini timed out' : 'Could not reach Gemini');
  }

  if (res.status === 429 || res.status === 503) {
    throw new GeminiError('busy', `Gemini is busy (HTTP ${res.status})`);
  }
  if (!res.ok) throw new GeminiError('failed', `Gemini returned HTTP ${res.status}`);

  let data: GenerateResponse;
  try {
    data = (await res.json()) as GenerateResponse;
  } catch {
    throw new GeminiError('failed', 'Gemini sent an unreadable reply');
  }
  if (data.promptFeedback?.blockReason) {
    throw new GeminiError(
      'blocked',
      `Gemini blocked the request (${data.promptFeedback.blockReason})`,
    );
  }
  const text = (data.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join('');
  if (!text.trim()) throw new GeminiError('failed', 'Gemini sent an empty reply');
  return text;
}
