import { mockAvatarTraits, normalizeAvatarTraits, type AvatarTraits } from '@brickwinter/shared';

const API_BASE: string =
  (import.meta.env.VITE_AVATAR_API_URL as string | undefined) ?? 'http://localhost:8787';

export interface ExtractResult {
  traits: AvatarTraits;
  source: 'llm' | 'mock';
}

/**
 * Sends a photo (data URL, memory only) to the stateless /api/extract-avatar
 * endpoint. Falls back to a deterministic local mock when the server is not
 * running or no vision API key is configured — the creator flow works either
 * way. The photo itself is never persisted anywhere.
 */
export async function extractAvatar(imageDataUrl: string): Promise<ExtractResult> {
  try {
    const res = await fetch(`${API_BASE}/api/extract-avatar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image: imageDataUrl }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as { traits?: unknown; source?: string };
    return {
      traits: normalizeAvatarTraits(data.traits),
      source: data.source === 'llm' ? 'llm' : 'mock',
    };
  } catch {
    return {
      traits: mockAvatarTraits(imageDataUrl.slice(-512) + imageDataUrl.length),
      source: 'mock',
    };
  }
}
