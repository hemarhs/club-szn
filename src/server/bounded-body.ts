export class BodyTooLarge extends Error {}

/** Count actual bytes before parsing multipart data, even on chunked requests. */
export function boundedBody(req: Request, limit: number) {
  if (Number(req.headers.get("content-length")) > limit) throw new BodyTooLarge();
  let total = 0;
  const stream = req.body?.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      total += chunk.byteLength;
      if (total > limit) throw new BodyTooLarge();
      controller.enqueue(chunk);
    },
  }));
  return new Response(stream, { headers: { "content-type": req.headers.get("content-type") ?? "" } });
}
