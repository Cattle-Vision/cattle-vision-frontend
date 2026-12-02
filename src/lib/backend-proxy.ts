import { NextRequest, NextResponse } from "next/server";

/**
 * Helper de Proxy Dinâmico em Runtime para o Backend NestJS (`src/lib/backend-proxy.ts`).
 *
 * Motivação arquitetural:
 * - Permite que o container Docker do Frontend (`output: "standalone"`) e deploys da Vercel
 *   encaminhem `/api/*` para qualquer servidor Backend configurado em `INTERNAL_API_URL`
 *   (ou `NEXT_PUBLIC_API_URL`) em **tempo de execução**, sem precisar reconstruir a imagem.
 * - Funciona identicamente quando Frontend e Backend estão no mesmo host, em containers
 *   separados ou em servidores/domínios distintos.
 */

const HOP_BY_HOP_REQUEST_HEADERS = new Set([
  "host",
  "connection",
  "content-length",
  "transfer-encoding",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "upgrade",
]);

const STRIPPED_RESPONSE_HEADERS = new Set([
  "connection",
  "content-encoding",
  "content-length",
  "transfer-encoding",
  "keep-alive",
]);

export function getProxyBackendBaseUrl(): string {
  const raw =
    process.env.INTERNAL_API_URL?.trim() ||
    process.env.NEXT_PUBLIC_API_URL?.trim() ||
    "http://localhost:3001";
  return raw.replace(/\/+$/, "").replace(/\/api$/i, "");
}

export async function proxyToBackend(
  request: NextRequest,
  pathSegments: string[]
): Promise<NextResponse> {
  if (request.headers.get("x-cv-proxy-hop")) {
    return NextResponse.json(
      {
        error:
          "Loop detectado no proxy da API. Verifique se INTERNAL_API_URL/NEXT_PUBLIC_API_URL apontam para o CattleVision Backend.",
      },
      { status: 508 }
    );
  }

  const backendBase = getProxyBackendBaseUrl();
  const cleanSegments = pathSegments.map((s) => encodeURIComponent(s)).join("/");
  const targetUrl = `${backendBase}/api/${cleanSegments}${request.nextUrl.search}`;

  const headers = new Headers();
  request.headers.forEach((value, key) => {
    if (!HOP_BY_HOP_REQUEST_HEADERS.has(key.toLowerCase())) {
      headers.set(key, value);
    }
  });
  headers.set("x-cv-proxy-hop", "1");

  const method = request.method.toUpperCase();
  const hasBody = method !== "GET" && method !== "HEAD" && method !== "OPTIONS";
  const bodyBuffer = hasBody ? await request.arrayBuffer() : undefined;

  try {
    const upstream = await fetch(targetUrl, {
      method,
      headers,
      body: bodyBuffer && bodyBuffer.byteLength > 0 ? bodyBuffer : undefined,
      redirect: "manual",
      cache: "no-store",
    });

    const responseHeaders = new Headers();
    upstream.headers.forEach((value, key) => {
      if (!STRIPPED_RESPONSE_HEADERS.has(key.toLowerCase())) {
        responseHeaders.set(key, value);
      }
    });

    if (method === "HEAD" || upstream.status === 204 || upstream.status === 304) {
      return new NextResponse(null, {
        status: upstream.status,
        statusText: upstream.statusText,
        headers: responseHeaders,
      });
    }

    const payload = await upstream.arrayBuffer();
    return new NextResponse(payload, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: responseHeaders,
    });
  } catch (err) {
    console.error(`[api-proxy] Falha ao encaminhar ${method} ${targetUrl}:`, err);
    return NextResponse.json(
      {
        error: "Não foi possível comunicar com o servidor CattleVision Backend.",
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 502 }
    );
  }
}
