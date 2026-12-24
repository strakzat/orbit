const TEXT_OBJECT_LENGTH = 2000;
const MAX_TEXT_OBJECTS = 100;

/**
 * Notion takes at most 2000 characters in one text object, and 100 objects in one property, so a
 * long comment is several objects. parseNotionComment and the CLI join them again.
 */
export function textObjects(value: string): { text: { content: string } }[] {
  const objects: { text: { content: string } }[] = [];
  for (let start = 0; objects.length < MAX_TEXT_OBJECTS && (start < value.length || !objects.length); ) {
    let end = start + TEXT_OBJECT_LENGTH;
    // Never between the two halves of an emoji.
    const high = value.charCodeAt(end - 1);
    if (end < value.length && high >= 0xd800 && high <= 0xdbff) end -= 1;
    objects.push({ text: { content: value.slice(start, end) } });
    start = end;
  }
  return objects;
}

/** Before 4.19 the reason a point was skipped went to `Antwoord`, under this, where the client read it. */
export const SKIPPED_ANSWER = "Niet automatisch verwerkt:";
