import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ME } from "../utils/emoji";

/**
 * What makes an emoji this browser's, per project: a secret key, which only goes to the API, and the
 * id the API made of it, which is what everyone sees next to the emoji. `{ [project]: { key, id } }`.
 */
const STORAGE_KEY = "@strakzat/orbit:emoji";

interface EmojiKey {
  key: string;
  id?: string;
}

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

function loadAll(): Record<string, EmojiKey> {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null");
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function save(project: string, value: EmojiKey) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...loadAll(), [project]: value }));
  } catch {
    // Storage refused: an emoji can be taken back as long as the page is open.
  }
}

// Not randomUUID: a prototype on a plain http address in the office has none.
const newKey = () =>
  Array.from(window.crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");

/** Read after mount, so a server-rendered page and its first client render agree. */
export function useEmojiKey(project: string) {
  const ref = useRef<EmojiKey | null>(null);
  const [emojiId, setEmojiId] = useState(ME);

  useIsomorphicLayoutEffect(() => {
    ref.current = loadAll()[project] ?? null;
    setEmojiId(ref.current?.id ?? ME);
  }, [project]);

  /** Made on the first emoji: who gives none has none. Another tab may have made it already. */
  const getKey = useCallback(() => {
    if (!ref.current) {
      ref.current = loadAll()[project] ?? { key: newKey() };
      save(project, ref.current);
    }
    return ref.current.key;
  }, [project]);

  const rememberId = useCallback(
    (id: string) => {
      if (!ref.current || ref.current.id === id) return;
      ref.current = { ...ref.current, id };
      save(project, ref.current);
      setEmojiId(id);
    },
    [project]
  );

  return { emojiId, getKey, rememberId };
}
