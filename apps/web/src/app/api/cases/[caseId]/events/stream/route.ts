import { proxyCaseApi } from "@/server/cases/proxy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ caseId: string }> }
) {
  const { caseId } = await context.params;
  const encoder = new TextEncoder();

  let lastPayload = "";

  const stream = new ReadableStream({
    async start(controller) {
      const send = async () => {
        const response = await proxyCaseApi(`/cases/${caseId}/events`);
        const body = (await response.json()) as { events: unknown };
        const payload = JSON.stringify(body.events ?? []);

        if (payload !== lastPayload) {
          controller.enqueue(encoder.encode(`data: ${payload}\n\n`));
          lastPayload = payload;
        }
      };

      await send();
      const interval = setInterval(() => {
        void send();
      }, 1000);

      request.signal.addEventListener("abort", () => {
        clearInterval(interval);
        controller.close();
      });
    }
  });

  return new Response(stream, {
    headers: {
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
      "Content-Type": "text/event-stream"
    }
  });
}
