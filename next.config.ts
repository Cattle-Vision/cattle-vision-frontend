import type { NextConfig } from "next";

/**
 * Configuração do Next.js para o Frontend (cattle-vision-frontend)
 * Otimizado para Vercel e containers Docker (em conjunto ou em servidores separados).
 * O roteamento `/api/*` é resolvido em runtime via `src/app/api/[...path]/route.ts`.
 */
const nextConfig: NextConfig = {
  output: "standalone",
  reactStrictMode: true,
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "**" },
      { protocol: "http", hostname: "**" },
    ],
  },
  // Cache imutável para modelos ONNX locais e runtime WebAssembly offline
  async headers() {
    return [
      {
        source: "/models/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        source: "/ort/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
};

export default nextConfig;
