export async function* lines(body: ReadableStream<Uint8Array>) {
  const reader = body.getReader(),
    decoder = new TextDecoder();
  let rest = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) {
        rest += decoder.decode();
        break;
      }
      rest += decoder.decode(value, { stream: true });
      const parts = rest.split("\n");
      rest = parts.pop()!;
      for (const part of parts) if (part.trim()) yield part.trim();
    }
    if (rest.trim()) yield rest.trim();
  } finally {
    await reader.cancel();
  }
}
