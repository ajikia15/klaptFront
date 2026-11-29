// AI chat. POST {messages, context?, cid?, did?} → streamed text/plain answer with [l:ID] card codes;
// 400 bad input, 403 cross-site, 429 slow down, 503 off / no provider. Each turn is logged anonymously
// after the answer ends (log.server.ts). Never console.* the body or the answer.
import { createFileRoute } from "@tanstack/react-router";
import { Body, OOPS, QUICK, SLOW, VOICE, buildRequest, enabled, limited, meterOf, pageFor, provider, vetCodes } from "@/server/chat/chat.server";
import { saveTurn } from "@/server/chat/log.server";

const text = (body: BodyInit, status: number) =>
  new Response(body, { status, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const t0 = Date.now();
        // ponytail: stops other sites' browsers, not scripts; the rate limit and the provider's credit cover scripts.
        if (request.headers.get("sec-fetch-site") !== "same-origin") return text("forbidden", 403);
        if (limited(request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local")) return text(SLOW, 429);
        const body = Body.safeParse(await request.json().catch(() => null));
        if (!body.success) {
          const i = body.error.issues[0];
          return text(`bad request: ${i.path.join(".")} ${i.message}`.trim(), 400);
        }
        if (!enabled()) return text(OOPS, 503);
        const { messages, context, cid, did, voice } = body.data;

        const page = await pageFor(context);
        const req = await buildRequest(messages, voice ? `${page}\n\n${VOICE}` : page);
        if (voice) QUICK.add(req);
        const { answer, mode } = await provider();
        const out = await answer(req, request.signal);

        let done = false;
        const log = async (acc: string, flags: string[], first?: number) => {
          if (done || !cid) return;
          done = true;
          const { err, retry, ...usage } = meterOf(req);
          const all = [...flags, ...(voice ? ["voice"] : []), ...(err && err !== "aborted" ? [err] : []), ...(retry ? [`retry:${retry}`] : [])];
          await saveTurn(cid, context ? `laptop:${context.id}` : "", messages, acc, { n: messages.length, mode, first, ms: Date.now() - t0, len: acc.length, flags: all, did, ...usage });
        };
        if (out === 429 || out === 503) {
          log("", [String(out)]);
          return text(out === 429 ? SLOW : OOPS, out);
        }

        let acc = "", first: number | undefined;
        const end = (flag?: string) => log(acc, [flag, acc.includes(OOPS) && "error"].filter((f): f is string => !!f), first);
        request.signal.addEventListener("abort", () => end("aborted"));
        const tap = new TransformStream<string, string>({
          transform(chunk, c) {
            first ??= Date.now() - t0;
            acc += chunk;
            c.enqueue(chunk);
          },
          flush: () => end(), // awaited: a serverless function may freeze once the response ends
          cancel: () => end("error"),
        } as Transformer<string, string>);
        return text(out.pipeThrough(vetCodes(req, 3, voice)).pipeThrough(tap).pipeThrough(new TextEncoderStream()), 200);
      },
    },
  },
});
