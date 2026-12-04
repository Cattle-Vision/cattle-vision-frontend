# CattleVision Frontend

Interface web progressiva (PWA) da plataforma **CattleVision**, projetada com o design system **Agro Precisão** para manejo zootécnico em campo, identificação de bovinos (inclusive via Bluetooth BLE), captura anatômica guiada com IA embarcada e acompanhamento do **Índice de Condição Corporal (ICS)**.

> **Diferença entre CattleVision e CattleCapture**
>
> | Aspecto | **CattleVision** (`cattle-vision-frontend` + `cattle-vision-backend`) | **CattleCapture** (`cattle-capture`) |
> |---|---|---|
> | **Finalidade principal** | **Avaliação zootécnica completa com escore corporal (ICS)** | **Captura padronizada e curadoria de dataset zootécnico** |
> | **IA de Enquadramento (`identifier.onnx` + guardas)** | **Sim** (Edge ONNX no navegador + validação no backend) | **Sim** (Edge ONNX no navegador + validação no servidor) |
> | **IA de Avaliação de ICS (`YOLO26m` / Escala 1,0–5,0)** | **Sim** (fila assíncrona `IcsJob`, painel ICS por animal e inspeção por foto) | **Não possui** (intencionalmente ausente) |
> | **Prontuário, Saúde, GPS, Guarda Compartilhada, BLE RFID & Offline PWA** | **Sim** | **Sim** |

---

## 1. Descrição Geral do Sistema

### Objetivo do Software
Entregar uma interface web responsiva e instalável como PWA para uso direto no curral/pasto, permitindo cadastrar bovinos, ler brincos RFID via Bluetooth, capturar fotos com guia anatômica em tempo real no dispositivo e acompanhar resultados de ICS e histórico sanitário mesmo em áreas com conectividade intermitente.

### Principais Funcionalidades
- **Painel do Rebanho (`/dashboard`)**: Busca rápida, filtros (Meus, Compartilhados, Com/Sem fotos), resumo do lote e badges de ICS.
- **Identificação Rápida (`/identify`)**: Busca por apelido, brinco ou aproximação de tag via leitor RFID BLE (`CattleVision-RFID`).
- **Câmera Guiada (`/camera`)**: Retícula anatômica e inferência ONNX em tempo real (`300 ms`) no próprio navegador antes do envio.
- **Prontuário Completo (`/animal/[id]`)**: Painel de **ICS** com escala visual `1,0–5,0`, galeria com bounding box, localização GPS/piquetes, vacinas, doenças, observações, guarda compartilhada e transferência de titularidade.
- **Modo Offline PWA**: Persistência em IndexedDB (`idb`) + Service Worker (`/sw.js`) + `SyncManager` para envio automático quando a conexão retorna, além de auto-refresh (`15s`).
- **Painel Administrativo (`/admin`)**: Exportação do dataset ZIP, recalibração em lote, regeração da fila de ICS e gestão de usuários.
- **Modelos de IA utilizados (Edge client-side + consumo de ICS do backend):**
  - `identifier.onnx` (`9,64 MiB`, `512×512`): **Treinado pela equipe (YOLOv8 customizado)** — detecta a garupa bovina no navegador via `onnxruntime-web`.
  - `yolo11n.onnx` (`10,22 MiB`, `640×640`): **Pré-treinado oficial Ultralytics YOLO11n (COCO 80 classes)** — guarda semântico de bovino vs pessoas/objetos.
  - `version-RFB-320.onnx` (`1,21 MiB`, `320×240`): **Pré-treinado externo open-source (UltraFace / RFB-320)** — bloqueia rostos humanos/selfies na frente da câmera.
  - `ics_yolo26m.onnx` (`77,88 MiB`, `640×640`): **Treinado pela equipe (YOLO26m)** — executado exclusivamente no `cattle-vision-backend`; quando indisponível no servidor (`aiAvailable: false`), a interface exibe `"IA de ICS ainda não disponível"`.

### Arquitetura Geral
Aplicação **Next.js 16 (App Router, `output: "standalone"`)** com Edge AI em WebAssembly no navegador e **proxy HTTP dinâmico em runtime** (`/api/[...path]`), eliminando dependência de CORS e permitindo deploy em conjunto ou em servidores separados do `cattle-vision-backend`.

### Diagrama de Arquitetura

```mermaid
flowchart LR
  USER["Operador / Navegador PWA<br/>(Desktop ou Celular)"] --> UI["Páginas Next.js + React<br/>(/dashboard, /camera, /animal/[id])"]
  UI --> EDGE["Edge AI Local (WASM)<br/>identifier.onnx + yolo11n + RFB-320"]
  UI --> BLE["Web Bluetooth API<br/>(Leitor ESP32 CattleVision-RFID)"]
  UI --> IDB["IndexedDB + Service Worker<br/>(Fila Offline & SyncManager)"]
  UI --> PROXY["Proxy Dinâmico Runtime<br/>src/app/api/[...path]/route.ts"]
  PROXY -- "INTERNAL_API_URL<br/>(resolvida em runtime)" --> BACK["CattleVision Backend<br/>(NestJS + ICS YOLO26m + PostgreSQL)"]
```

---

## 2. Ambiente de Desenvolvimento

- **Sistema Operacional:** Windows (desenvolvimento local) e Linux Alpine `node:22-alpine` / Vercel `gru1` (produção).
- **Compiladores / Runtimes:** Node.js `v22.12.0` (`npm 11.2.0`), TypeScript `^5` (`5.9.3`), Next.js `16.3.6`.
- **Ferramentas Adicionais:** Visual Studio Code, Git, Docker / Docker Compose, Vercel CLI (`68.2.0`).

---

## 3. Dependências

Extraídas de [`package.json`](package.json):

- **Framework e UI:** `next` `16.3.6`, `react` `19.2.8`, `react-dom` `19.2.8`, `lucide-react` `^1.48.0`, `@vercel/analytics` `^2.0.1`
- **Edge AI e Offline:** `onnxruntime-web` `^1.31.1`, `idb` `^8.0.3`
- **Desenvolvimento e Estilização (`devDependencies`):** `tailwindcss` `^4`, `@tailwindcss/postcss` `^4`, `typescript` `^5`, `@types/node` `^20`, `@types/react` `^19`, `@types/react-dom` `^19`

---

## 4. Instalação e Configuração das Variáveis de Ambiente

### Pré-requisitos
- Node.js `20+` (recomendado `22+`), `npm` e uma instância acessível do [`cattle-vision-backend`](https://github.com/Cattle-Vision/cattle-vision-backend).

### Passo a Passo de Instalação (Desenvolvimento Local)

```bash
cd cattle-vision-frontend
npm install
cp .env.example .env.local   # No PowerShell: Copy-Item .env.example .env.local (usado pelo npm run dev)
```

*(Para execução via Docker Compose, o arquivo lido pelo Compose é `.env` — veja a seção Docker abaixo.)*

### Variáveis de Ambiente (`.env.local` / Container)

Baseado em [`.env.example`](.env.example):

| Variável | Obrigatória | Padrão / Exemplo | Descrição |
|---|---|---|---|
| `INTERNAL_API_URL` | **Sim (Docker/Prod)** | `http://localhost:3001` | URL lida **em runtime** pelo proxy `/api/*` do Next.js para alcançar o `cattle-vision-backend` |
| `NEXT_PUBLIC_API_URL` | Recomendada | `http://localhost:3001` | Fallback caso `INTERNAL_API_URL` não esteja definida e base para modo direto |
| `NEXT_PUBLIC_DIRECT_API` | Não | `false` | Se `"true"`, envia requisições direto do navegador para `NEXT_PUBLIC_API_URL` sem proxy |

---

## 5. Configuração e Execução Local

Como o frontend não acessa o banco PostgreSQL diretamente (toda persistência fica no `cattle-vision-backend`), basta apontar `INTERNAL_API_URL` para a URL onde o backend está rodando (`http://localhost:3001` por padrão):

```bash
cd cattle-vision-frontend
npm run dev                  # Inicia em http://localhost:3000
```

---

## 6. Colocando em Produção

### Opção A: Produção via Docker (Mesmo Host ou Servidor Separado)

Este repositório é autônomo e possui seu próprio [`docker-compose.yml`](docker-compose.yml) e [`Dockerfile`](Dockerfile):

1. Garanta que o [`cattle-vision-backend`](https://github.com/Cattle-Vision/cattle-vision-backend) já esteja em execução (na mesma máquina na porta `3001` ou em outro servidor acessível pela rede).
2. Crie o arquivo **`.env`** (atenção: o Docker Compose lê `.env`, e não `.env.local`) a partir do exemplo (`cp .env.example .env` ou `Copy-Item .env.example .env` no PowerShell):
   - **Backend no mesmo PC (Docker local):**
     ```env
     INTERNAL_API_URL=http://host.docker.internal:3001
     NEXT_PUBLIC_API_URL=http://localhost:3001
     NEXT_PUBLIC_DIRECT_API=false
     ```
   - **Backend em outro servidor / domínio:**
     ```env
     INTERNAL_API_URL=https://api.seu-dominio.com
     NEXT_PUBLIC_API_URL=https://api.seu-dominio.com
     NEXT_PUBLIC_DIRECT_API=false
     ```
   - **Por que `host.docker.internal:3001` no Docker?** Dentro do container do frontend, `localhost:3001` aponta para o próprio container; `http://host.docker.internal:3001` alcança o backend rodando na porta `3001` da máquina host (ou use `http://backend:3001` caso ambos estejam na mesma rede Docker por um `compose` integrador).
   - *(Como o proxy `/api/*` resolve `INTERNAL_API_URL` em runtime, você pode alterar o servidor do backend apenas reiniciando o container, **sem rebuildar a imagem**.)*
3. Suba o container via Compose ou `docker run`:
   ```bash
   cd cattle-vision-frontend
   docker compose up -d --build
   ```
   Ou com `docker run` após `docker build -t cattle-vision-frontend .`:
   ```bash
   docker run -d --name cattle-vision-frontend \
     -p 3000:3000 \
     -e INTERNAL_API_URL=https://api.seu-dominio.com \
     -e NEXT_PUBLIC_API_URL=https://api.seu-dominio.com \
     --restart unless-stopped \
     cattle-vision-frontend
   ```
4. **URLs de acesso e validação:**
   - Aplicação Web / PWA: `http://localhost:3000` (fora de `localhost`, como no celular em rede local, câmera e Web Bluetooth BLE exigem **HTTPS** via proxy reverso Nginx/Caddy ou Vercel).
   - Teste do proxy para o backend: `curl http://localhost:3000/api/health` e `curl http://localhost:3000/api/ics`.

### Opção B: Produção via Vercel

1. Garanta que o `cattle-vision-backend` já esteja publicado na Vercel (ex.: `https://cattle-vision-backend.vercel.app`).
2. Configure no painel do projeto `cattle-vision-frontend` na Vercel:
   - `INTERNAL_API_URL` = `https://cattle-vision-backend.vercel.app`
   - `NEXT_PUBLIC_API_URL` = `https://cattle-vision-backend.vercel.app`
   - *(Opcional)* `NEXT_PUBLIC_DIRECT_API` = `true` apenas se desejar contornar o limite de `4,5 MB` de Serverless Function na Vercel no envio direto pelo navegador.
3. Publique manualmente em produção (`gru1` via [`vercel.json`](vercel.json)):
   ```bash
   cd cattle-vision-frontend
   npx vercel link         # primeira vez
   npx vercel --prod
   ```
   URL de produção (exemplo): `https://cattle-vision-frontend.vercel.app` (com proxy `/api/*` apontando para `https://cattle-vision-backend.vercel.app`).

---

## 7. Estrutura do Código

```text
cattle-vision-frontend/
├── public/
│   ├── models/                 # Modelos Edge ONNX (identifier.onnx, yolo11n.onnx, version-RFB-320.onnx)
│   ├── ort/                    # Runtime WebAssembly onnxruntime-web (.wasm e .mjs)
│   └── sw.js                   # Service Worker PWA (cache offline de páginas, assets e modelos)
└── src/
    ├── app/
    │   ├── api/[...path]/      # Proxy dinâmico runtime para o cattle-vision-backend
    │   ├── dashboard/          # Painel do rebanho e badges de ICS
    │   ├── identify/           # Busca manual e leitura RFID via BLE
    │   ├── camera/             # Captura guiada com Edge AI e status automático de ICS
    │   ├── animal/[id]/        # Prontuário completo, ICS, saúde, GPS e custódia
    │   ├── admin/              # Painel administrativo e exportação ZIP
    │   └── SyncManager.tsx     # Sincronização automática da fila offline
    ├── components/             # AppShell, PhotoGrid, PhotoLightbox, AnimalIcsPanel, AnimalHealthTabs, FarmLocationFields
    └── lib/                    # api.ts, backend-proxy.ts, local-onnx.ts, vision-client.ts, bluetooth-rfid.ts, sync.ts, useAutoRefresh.ts
```

---

## 8. Interface e Fluxo de Navegação

```mermaid
flowchart LR
  A["/ (Landing)"] --> B["/login ou /register"]
  B --> C["/dashboard (Painel do Rebanho)"]
  C --> D["/identify (BLE RFID / Busca)"]
  D --> E["/animal/new (Cadastro)"]
  D --> F["/animal/[id] (Prontuário + ICS)"]
  E --> F
  C --> G["/camera (Captura Guiada)"]
  G --> F
  C --> H["/admin (Curadoria & Exportação)"]
  C --> I["/profile (Perfil)"]
```

Principais telas implementadas: `/login` e `/register`, `/dashboard` (cards, busca e badges de ICS), `/identify` (leitura RFID BLE e busca rápida), `/camera` (retícula anatômica com pontuação Edge ONNX), `/animal/[id]` (prontuário, gráfico da escala ICS, localização GPS, vacinas, doenças, observações e custódia) e `/admin` (exportação ZIP e fila ICS).

---

## 9. APIs

O frontend não implementa banco de dados nem regras de negócio próprias; ele expõe rotas proxy runtime em `/api/[...path]` ([`src/app/api/[...path]/route.ts`](src/app/api/%5B...path%5D/route.ts)) que encaminham `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `OPTIONS` e `HEAD` para `${INTERNAL_API_URL}/api/*`.

**Exemplo de Requisição e Resposta via Proxy (`/api/health`):**

Requisição:
```http
GET /api/health
```

Resposta (`200 OK` encaminhada do `cattle-vision-backend`):
```json
{
  "status": "ok",
  "service": "cattle-vision-backend",
  "runtime": "nestjs",
  "version": "1.1.0",
  "env": "production"
}
```

---

## 10. Testes e Verificação

Não há suíte de testes unitários automatizados configurada em `src/`. A validação é realizada por checagem estática TypeScript, lint e build standalone de produção:

```bash
npx tsc --noEmit     # Checagem estática de tipos
npm run lint         # Análise estática ESLint/Next
npm run build        # Build standalone de produção (.next/standalone)
```

---

## Melhorias para a Próxima Equipe (Roadmap / Handoff)

1. **Utilizar o sistema de coleta desenvolvido (`CattleCapture`) para gerar um dataset próprio:** Realizar campanhas de coleta padronizadas em campo usando o fluxo guiado de câmera e metadados zootécnicos.
2. **Consultar especialista para realizar anotações do dataset:** Trabalhar com médico-veterinário ou zootecnista para auditar e rotular as imagens com notas confiáveis na escala ICS (`1,0–5,0`).
3. **Separar a IA de ICS do backend principal (se necessário):** Desacoplar o motor de inferência ICS para um worker dedicado mantendo a fila `IcsJob` como contrato.
4. **Adicionar a nova IA de ICS gerada com o dataset próprio no sistema:** Treinar o novo modelo sobre o dataset anotado e atualizar o motor de cálculo consumido pelo CattleVision.
