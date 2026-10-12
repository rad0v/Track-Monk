/**
 * @jest-environment node
 */
import { GeminiError, generateText } from '../../../supabase/functions/_shared/gemini';

const prompt = { system: 'Be brief.', user: 'Summarise.' };

function fakeFetch(res: { status?: number; body?: unknown; throws?: Error }) {
  const calls: { url: string; init: RequestInit }[] = [];
  const impl = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    if (res.throws) throw res.throws;
    return new Response(typeof res.body === 'string' ? res.body : JSON.stringify(res.body ?? {}), {
      status: res.status ?? 200,
    });
  }) as unknown as typeof fetch;
  return { impl, calls };
}

const config = (impl: typeof fetch) => ({
  apiKey: 'key-123',
  model: 'gemini-3.5-flash-lite',
  fetch: impl,
});
const reply = (text: string) => ({ candidates: [{ content: { parts: [{ text }] } }] });

describe('generateText', () => {
  it('sends the prompt to the model with the key in a header, not in the URL', async () => {
    const { impl, calls } = fakeFetch({ body: reply('{"insights":[]}') });
    const text = await generateText(config(impl), prompt);
    expect(text).toBe('{"insights":[]}');
    const { url, init } = calls[0]!;
    expect(url).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent',
    );
    expect(url).not.toContain('key-123');
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe('key-123');
    const body = JSON.parse(init.body as string);
    expect(body.systemInstruction.parts[0].text).toBe('Be brief.');
    expect(body.contents[0]).toEqual({ role: 'user', parts: [{ text: 'Summarise.' }] });
    expect(body.generationConfig.responseMimeType).toBe('application/json');
  });

  it('joins a reply split across parts', async () => {
    const { impl } = fakeFetch({
      body: { candidates: [{ content: { parts: [{ text: '{"a":' }, { text: '1}' }] } }] },
    });
    expect(await generateText(config(impl), prompt)).toBe('{"a":1}');
  });

  it.each([429, 503])('treats HTTP %i as busy', async (status) => {
    const { impl } = fakeFetch({ status, body: { error: { message: 'quota' } } });
    await expect(generateText(config(impl), prompt)).rejects.toMatchObject({ kind: 'busy' });
  });

  it('treats other errors as failed', async () => {
    const { impl } = fakeFetch({ status: 400, body: {} });
    await expect(generateText(config(impl), prompt)).rejects.toMatchObject({ kind: 'failed' });
  });

  it('reports a blocked prompt', async () => {
    const { impl } = fakeFetch({ body: { promptFeedback: { blockReason: 'SAFETY' } } });
    await expect(generateText(config(impl), prompt)).rejects.toMatchObject({ kind: 'blocked' });
  });

  it('fails on an empty or unreadable reply', async () => {
    await expect(
      generateText(config(fakeFetch({ body: { candidates: [] } }).impl), prompt),
    ).rejects.toBeInstanceOf(GeminiError);
    await expect(
      generateText(config(fakeFetch({ body: reply('   ') }).impl), prompt),
    ).rejects.toBeInstanceOf(GeminiError);
    await expect(
      generateText(config(fakeFetch({ body: 'not json at all' }).impl), prompt),
    ).rejects.toMatchObject({ kind: 'failed' });
  });

  it('fails when the network does, and when there is no key', async () => {
    const down = fakeFetch({ throws: new TypeError('fetch failed') });
    await expect(generateText(config(down.impl), prompt)).rejects.toMatchObject({ kind: 'failed' });
    const timeout = Object.assign(new Error('timed out'), { name: 'TimeoutError' });
    await expect(generateText(config(fakeFetch({ throws: timeout }).impl), prompt)).rejects.toThrow(
      /timed out/,
    );
    await expect(
      generateText({ apiKey: '', model: 'm', fetch: down.impl }, prompt),
    ).rejects.toThrow(/GEMINI_API_KEY/);
    expect(down.calls).toHaveLength(1); // the missing key never reached the network
  });
});
