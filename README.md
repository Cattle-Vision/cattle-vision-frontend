# CattleVision Frontend

Interface web progressiva (PWA) da plataforma **CattleVision**, projetada com o design system **Agro Precisão** para manejo zootécnico em campo, identificação de bovinos, captura anatômica guiada e acompanhamento do **Índice de Condição Corporal (ICS)**.

> **Importante — Diferença entre CattleVision e CattleCapture**
>
> | Aspecto | **CattleVision** (`cattle-vision-frontend` + `cattle-vision-backend`) | **CattleCapture** (`cattle-capture`) |
> |---|---|---|
> | **Finalidade principal** | **Avaliação zootécnica completa com escore corporal (ICS)** | **Captura padronizada e curadoria de dataset zootécnico** |
> | **IA de Identificação / Enquadramento (`identifier.onnx` + guardas)** | **Sim** (Edge ONNX no navegador + validação no backend) | **Sim** (Edge ONNX no navegador + validação no servidor) |
> | **IA de Avaliação de ICS (`YOLO26m` / Escala 1,0–5,0)** | **Sim** (fila assíncrona `IcsJob`, painel ICS por animal e inspeção por foto) | **Não possui** (removida por definição de produto) |
> | **Prontuário, Saúde, GPS, Guarda Compartilhada, BLE RFID & Offline PWA** | **Sim** | **Sim** |

---

## Arquitetura e Stack

- **Framework**: Next.js 16 (App Router, `output: "standalone"`) + React 19 + TypeScript 5
- **Estilização**: Tailwind CSS 4 ("Agro Precisão", Light/Dark Mode e layout mobile-first)
- **Offline & PWA**: IndexedDB (`idb`) + Service Worker (`/sw.js`) + `SyncManager` para fila automática offline
- **Edge AI (Cliente)**: `onnxruntime-web` rodando localmente `/models/identifier.onnx`, `/models/version-RFB-320.onnx` e `/models/yolo11n.onnx` para pré-enquadramento em tempo real (`300ms`)
- **Hardware BLE**: Web Bluetooth (`src/lib/bluetooth-rfid.ts`) compatível com leitor RFID ESP32 (`CattleVision-RFID`)
- **Proxy Dinâmico em Runtime (`/api/[...path]`)**:
  - Todas as chamadas do navegador usam `/api/*` na mesma origem e são encaminhadas em **tempo de execução** por [src/app/api/[...path]/route.ts](src/app/api/%5B...path%5D/route.ts) e [src/lib/backend-proxy.ts](src/lib/backend-proxy.ts) para `INTERNAL_API_URL`.
  - Isso garante funcionamento idêntico tanto no **mesmo servidor Docker** quanto com **Docker do Frontend e Docker do Backend em servidores separados** (sem precisar rebuildar a imagem ao mudar o endereço do backend) e sem problemas de CORS.
  - Se a IA de ICS do backend estiver indisponível (`aiAvailable: false`), a interface informa automaticamente `"IA de ICS ainda não disponível"`.

---

## Configuração das Variáveis de Ambiente (`.env.local` / Container)

Baseie-se no arquivo [`.env.example`](.env.example):

| Variável | Obrigatória | Padrão / Exemplo | Descrição |
|---|---|---|---|
| `INTERNAL_API_URL` | **Sim (Docker/Prod)** | `http://localhost:3001` | URL usada **em runtime** pelo servidor Next.js (`/api/*`) para alcançar o `cattle-vision-backend` |
| `NEXT_PUBLIC_API_URL` | Recomendada | `http://localhost:3001` | Fallback caso `INTERNAL_API_URL` não esteja definida e base para chamadas diretas |
| `NEXT_PUBLIC_DIRECT_API` | Não | `false` | Se `"true"`, o navegador envia requisições diretamente para `NEXT_PUBLIC_API_URL` sem passar pelo proxy do Next.js (exige `CORS_ORIGIN` liberado no backend) |

---

## Desenvolvimento Local

```bash
cd cattle-vision-frontend
cp .env.example .env.local   # Aponte INTERNAL_API_URL=http://localhost:3001
npm install
npm run dev                  # http://localhost:3000
```

---

## Colocando em Produção — Docker

### Opção A: Frontend e Backend no **mesmo servidor** (Stack completo)
Na raiz do workspace (`C:\pi`):
```bash
docker compose up -d --build
```
O `docker-compose.yml` da raiz já sobe PostgreSQL (`5432`), Backend (`3001`) e Frontend (`3000`) conectados na rede `cattle-net` com `INTERNAL_API_URL=http://backend:3001`.

### Opção B: Frontend em **servidor separado** do Backend (Docker isolado)
No servidor onde ficará apenas o container do Frontend:

1. **Garanta que o servidor do Backend está acessível pela rede** (ex.: `http://192.168.1.50:3001` em rede privada ou `https://api.seu-dominio.com` atrás de proxy reverso/HTTPS).

2. **Crie um `.env` ou passe as variáveis em runtime** na pasta `cattle-vision-frontend`:
   ```env
   INTERNAL_API_URL=https://api.seu-dominio.com
   NEXT_PUBLIC_API_URL=https://api.seu-dominio.com
   ```
   *(Como o proxy é resolvido em runtime, você pode trocar `INTERNAL_API_URL` reiniciando apenas o container, **sem rebuildar a imagem**.)*

3. **Suba o container via Compose ou `docker run`:**
   ```bash
   cd cattle-vision-frontend
   docker compose up -d --build
   ```
   Ou com `docker run` direto após `docker build -t cattle-vision-frontend .`:
   ```bash
   docker run -d --name cattle-vision-frontend \
     -p 3000:3000 \
     -e INTERNAL_API_URL=https://api.seu-dominio.com \
     -e NEXT_PUBLIC_API_URL=https://api.seu-dominio.com \
     --restart unless-stopped \
     cattle-vision-frontend
   ```

4. **Acesse e valide:**
   - Abra `http://IP_DO_SERVIDOR_FRONT:3000` (ou seu domínio HTTPS via Nginx/Caddy/Traefik apontando para a porta `3000`).
   - Teste `/api/health` pelo domínio do frontend (`curl http://IP_DO_SERVIDOR_FRONT:3000/api/health`) para confirmar que o proxy está alcançando o servidor do backend.

---

## Colocando em Produção — Vercel

> O `vercel.json` define região `gru1` (São Paulo). O Next.js na Vercel encaminha automaticamente `/api/*` pelo Route Handler para a URL de produção do `cattle-vision-backend`.

1. **Publique primeiro o `cattle-vision-backend`** e anote sua URL HTTPS pública (ex.: `https://cattle-vision-backend.vercel.app`).

2. **Configure as Environment Variables no projeto da Vercel (`cattle-vision-frontend`):**
   - `INTERNAL_API_URL` = `https://cattle-vision-backend.vercel.app`
   - `NEXT_PUBLIC_API_URL` = `https://cattle-vision-backend.vercel.app`
   - *(Opcional)* `NEXT_PUBLIC_DIRECT_API` = `false` (use `true` somente se quiser que uploads maiores que `4,5 MB` — limite de payload das Serverless Functions da Vercel — saiam direto do navegador para o backend sem passar pelo proxy do frontend).

3. **Publicar em produção:**
   ```bash
   cd cattle-vision-frontend
   npx vercel link         # apenas na primeira vez
   npx vercel --prod
   ```

4. **Validar:**
   - Acesse a URL de produção, faça login e confirme em **Diagnóstico / Câmera / Prontuário** que as chamadas `/api/animals`, `/api/photos/upload` e `/api/ics` respondem normalmente.
