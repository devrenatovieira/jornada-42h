# Zire Timer

Descubra seu horário de saída em segundos na jornada de **42 horas semanais**.
Funciona no navegador, **sem login**: consultas e histórico ficam só no próprio dispositivo (IndexedDB) e o app funciona **offline** (PWA). O único dado enviado ao servidor é opcional: ao ativar os **lembretes de saída**, vão a inscrição de push do navegador e o horário de saída do dia (nada é gravado em banco).

> **Regra principal:** `SAÍDA = ENTRADA + 09:24` (8h24 de jornada efetiva + 1h de intervalo).
> Entrada permitida de **07:00 a 08:30** por padrão (ajustável em Configurações), de segunda a sexta-feira. Exemplo: 07:42 → 17:06.

---

## Funcionalidades

Quatro áreas, nada além disso:

| Área | O que faz |
| --- | --- |
| **Início** | Mesmo visual do painel, para uso pessoal: a chegada fica **fixa** no horário informado (digitado ou por **Cheguei agora**). Saudação, resumo (jornada diária 8h24 · intervalo 1h · semanal 42h), **saída em destaque**, o **timer regressivo em círculo** até o fim do turno (na última hora ele recomeça cheio e conta só os minutos; o arco encolhe, os traços marcam os segundos as cores acompanham a hora do dia e, dentro dele, uma janela mostra o céu de Manaus: sol no lugar real do dia, Lua na fase real, nuvens, chuva, rio Negro e floresta) e as últimas consultas. O botão no canto do cabeçalho abre em **tela cheia**, sem o menu (Esc ou o mesmo botão para sair; não aparece no iPhone, que não permite). |
| **Tabela** | Todas as entradas da janela configurada (91 no padrão 07:00–08:30) com a saída de cada uma. Pesquisa e botão de copiar. |
| **Histórico** | Consultas salvas (data, entrada, saída prevista), com exclusão. |
| **Configurações** | Nome, horário de entrada (início e limite), **minutos de adiantamento do relógio do ponto** (o app todo passa a usar a hora do ponto; vale por aparelho, inclusive no display), tema claro/escuro, **fundo** (6 temas ou até 3 imagens suas), exportação em JSON e limpeza dos dados (com confirmação). |

**Consultas são salvas automaticamente** no histórico: ao pressionar Enter, ao tocar numa consulta recente ou após ~1 segundo sem alterar o horário. A mesma entrada consultada no mesmo dia não duplica — o registro volta ao topo.

Atalhos no campo de horário: digite só os números (`742` → `07:42`), use **↑/↓** para ±1 minuto ou os botões de atalho (07:00 · 07:30 · 08:00 · 08:30 no padrão; acompanham a janela configurada).

## Modo painel (display compartilhado)

Abra **https://jornada-42h.vercel.app/painel** no display (redireciona para `#/painel`). O primeiro toque coloca em tela cheia (também há o botão no canto) e a tela não apaga enquanto o painel estiver aberto.

- Relógio ao vivo e vídeo do Zire no cabeçalho (`assets/brand/zire.mp4`).
- O campo **Que horas você chegou?** mostra a hora atual (selo AGORA) e já calcula a saída; ao passar de 08:30 a chegada **para em 08:30**, com a saída fixa (o relógio do cabeçalho continua). Para outro horário, use o teclado na tela (o físico também funciona: números, Backspace, Esc).
- Faixa **Últimos 5 minutos**: as entradas dos 5 minutos mais recentes e a saída de cada uma (07:00–07:04 antes da janela, 08:26–08:30 depois).
- Botão **Cheguei agora** visível de **06:55 a 08:30** (5 min antes do início da janela até o limite). Entre 06:55 e 06:59 conta como 07:00.
- Após **08:30** o botão some e aparece o aviso de **saída fixa 17:54** (08:30 + 9h24).
- QR code (`assets/qrcode.svg`) para abrir o app no celular. Para regenerar: `npx qrcode@1.5.4 -t svg -e M -q 2 -d 005b35 -l ffffff -o assets/qrcode.svg "https://jornada-42h.vercel.app/"`.
- Logos Transire e Amazonas Inovare (`assets/brand/`) e assinatura do Time de Desenvolvimento de Novos Projetos.
- Nada é salvo no histórico (aparelho coletivo). Um horário digitado à mão volta para a hora atual 1 minuto depois da última edição.

## Modo PC

Em **Modo painel** o app pergunta: **Display** (tela compartilhada, acima), **PC** (`#/pc`) ou **Celular** (`#/celular`, abaixo). O modo PC é o Início enxuto para deixar aberto no computador: só a sua saída com o timer, o limite de entrada e os últimos horários. A chegada vem do Início, de **Cheguei agora** ou de um toque nos últimos horários.

## Modo celular (Android e iPhone)

Em **Modo painel** (no celular, **Modo** na barra de baixo) escolha **Celular** (`#/celular`), ou abra **https://jornada-42h.vercel.app/celular**.

- **Só o contador regressivo**, em tela cheia e sem o menu, com a hora da saída junto e o botão de tela cheia. Para sair, use o voltar do próprio celular. A chegada é informada no **Início**; sem ela, a tela mostra o atalho **Informar chegada**.
- **Sempre em tela cheia** (Android): entra ao escolher o modo; se sair ou se o link for aberto direto, volta no próximo toque, porque os navegadores exigem um gesto. O Safari do iPhone não permite: lá, use o app instalado na Tela de Início.
- O círculo ocupa o espaço de cada aparelho, em pé ou deitado, sem rolagem. Recortes de câmera e a barra de gestos são respeitados (`env(safe-area-inset-*)`).
- Para instalar: no Android, menu do navegador → **Instalar app**; no iPhone, Compartilhar → **Adicionar à Tela de Início** (necessário também para os lembretes).

O **Início** e as demais páginas também se adaptam: o teclado fecha sozinho com o horário completo, barra inferior em pé, menu lateral compacto deitado e alvos de toque de pelo menos 44 px.

## App Android com widget

APK em **https://jornada-42h.vercel.app/downloads/zire-timer.apk** (também em **Configurações → App para Android**, com o número da versão, só no Android 8 ou mais novo). O app abre este mesmo site, então as mudanças do site chegam sem reinstalar; só o widget e a ponte exigem APK novo.

- **Widget** redimensionável: contador regressivo ao vivo com o círculo e a hora da saída; em uma linha de altura vira uma faixa. Sem chegada hoje, mostra **Cheguei agora** (06:55–08:30 no padrão). No fim, "Turno finalizado"; no dia seguinte, recomeça.
- **Sincronia** (`src/services/widget.js` ↔ `window.ZireAndroid`): a chegada informada no Início vai para o widget e a marcada no widget entra no Início ao abrir o app. Janela de entrada e minutos do relógio do ponto também valem no widget.
- **Bateria:** no app o cenário fica parado, o vídeo do logo toca uma vez e o tempo é consultado a cada 15 min (`.is-eco` em `css/app.css` e `androidApp()`). O contador para com a tela oculta. O widget redesenha o círculo a cada 15 min, sem acordar o aparelho; não crie animação infinita que rode no app.
- O histórico do app é separado do histórico do navegador.
- **Lembretes de saída** nativos (`ExitReminder.java`): alarmes do Android 10, 5, 2 e 1 minuto antes e na hora, sem internet, com o app fechado e refeitos ao reiniciar o aparelho. Vêm ligados; no Android 13+ o app pede a permissão na primeira abertura.
- **Gerar:** `android/build.sh` (sem Gradle; JDK 17+ e SDK com `platforms;android-35` e `build-tools;35.0.0`). Testa as regras em Java, compila e assina em `downloads/zire-timer.apk`. A cada versão, aumente `VERSION_CODE` e `VERSION_NAME` e repita o número em `APK_VERSION` (`src/services/widget.js`) e em `vercel.json` (um teste confere); quem tem o app antigo vê o aviso de atualização. Para testar contra o servidor local: `android/build.sh --debug http://localhost:4173/ /tmp/teste.apk` e `adb reverse tcp:4173 tcp:4173`.
- **Chave de assinatura:** `~/.android/zire-timer.jks` e `zire-timer.pass`, fora do git. Sem ela não dá para atualizar o app de quem já instalou: mantenha um backup seguro.

## Fundo conforme a hora e o tempo

No Início, no modo PC e no painel, as cores do fundo mudam aos poucos ao longo do dia. No horizonte, uma ilustração própria de Manaus: Teatro Amazonas, ponte Rio Negro, fábrica da Transire e o boto saltando no rio (`assets/manaus.svg`, `manaus-luzes.svg`, `boto.svg`); à noite as luzes acendem. Se estiver nublado ou chovendo em **Manaus**, o tema muda junto (com chuva animada e, em trovoada, clarões suaves).

- `GET /api/weather` lê o METAR dos aeroportos SBEG e SBMN em aviationweather.gov (gratuito, sem chave): é observação real, normalmente de hora em hora, com boletins extras quando o tempo muda. O app consulta a cada 3 minutos.
- Chuva em um bairro que não alcance os aeroportos pode não aparecer. Sem internet ou sem dados, fica só a cor da hora.
- No servidor local (`npm start`) não há tempo, só as cores da hora.

## Escolha do fundo

Em **Configurações → Fundo**, o fundo de Manaus (padrão, descrito acima) pode ser trocado no Início, no modo PC e no painel. A escolha vale por aparelho.

- **6 temas do sistema:** Aurora, Floresta, Encontro das Águas, Galáxia, Pôr do sol e Grafite. Ilustrações próprias em `assets/fundos/`: `<id>.svg` para telas deitadas e `<id>-celular.svg` para celular e telas em pé.
- **Até 3 imagens do usuário** (JPG, PNG ou WebP, até 30 MB): são reduzidas para no máximo 2560 px, guardadas só no IndexedDB do aparelho e escurecidas para o texto continuar legível. Não entram no backup em JSON.
- Para criar outro tema: as duas ilustrações, um item em `src/core/backgrounds.js`, as regras `[data-backdrop='<id>']` em `css/app.css` e os arquivos no pré-cache do Service Worker.
- A janela do céu dentro do timer continua mostrando o céu real de Manaus em qualquer fundo.

## Lembretes de saída (notificações)

No **Início**, toque em **Avisar na saída** e permita as notificações. A cada consulta, o app agenda avisos **10, 5, 2 e 1 minuto antes** e **na hora** da saída, que chegam **mesmo com o site fechado**.

- Como funciona: o navegador assina o Web Push (chaves VAPID) → `POST /api/reminders` valida o pedido (saída em UTC, serviço de push conhecido) e publica 5 mensagens com atraso no **Vercel Queues** (tópico `exit-reminders`) → na hora, `api/queues/exit-reminder.js` envia o push → o Service Worker mostra a notificação. Se o horário for corrigido, os avisos do agendamento antigo são descartados. Se o agendamento falhar (sem rede, por exemplo), o app tenta de novo quando a conexão voltar ou na próxima abertura.
- Variáveis de ambiente (Vercel, produção): `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` (sensível), `VAPID_SUBJECT`.
- **Celular Android / PC (Chrome, Edge, Firefox):** funciona com a aba fechada; no PC o navegador precisa estar em execução (pode ficar em segundo plano).
- **iPhone/iPad:** só com o app instalado (Compartilhar → Adicionar à Tela de Início, iOS 16.4+).
- O painel coletivo (`/painel`) não agenda lembretes.

## Como instalar

Requisitos: **Node.js 18+** (só para servir os arquivos e rodar os testes; a aplicação em si não tem build).

```bash
cd jornada-42h
npm install            # ferramentas de desenvolvimento (Playwright e Lucide)
```

> O app não tem dependências em tempo de execução; `npm install` só traz as ferramentas de teste e de geração de ícones.

## Como executar

```bash
npm start              # http://localhost:4173
```

Qualquer servidor estático serve (ex.: `python3 -m http.server`). É preciso usar `http://localhost` ou `https://` — abrir o `index.html` direto (`file://`) não permite Service Worker nem módulos ES.

Publicado em https://jornada-42h.vercel.app (`vercel deploy --prod`). Serve em qualquer hospedagem estática: `index.html`, `manifest.json`, `service-worker.js`, `css/`, `src/`, `assets/`.

### Instalar como app (PWA)

- **Chrome/Edge (desktop/Android):** ícone “Instalar” na barra de endereço ou menu ⋮ → *Instalar Jornada 42h*.
- **Safari (iOS):** Compartilhar → *Adicionar à Tela de Início*.

## Como utilizar

Abra o app e digite seu horário de entrada. A saída prevista aparece na hora. Pronto.

---

## Como funciona o IndexedDB

Banco **`Jornada42hDB`**, versão **3**, criado automaticamente no primeiro acesso (`src/database/db.js`).

| Store | Conteúdo |
| --- | --- |
| `users` | Perfil: nome |
| `history` | Consultas: `id`, `date` (AAAA-MM-DD), `entry`, `exit`, `createdAt` (ISO UTC). Índice único `[date, entry]` evita duplicidade |
| `settings` | Tema (`light` / `dark`), fundo escolhido e demais configurações |
| `backgrounds` | Imagens de fundo do usuário: `id`, `name`, `image` (Blob JPEG), `createdAt` |

**Migração da versão 1:** quem já usava a versão anterior não perde nada. Ao abrir a nova versão, as jornadas registradas e os favoritos viram consultas no histórico (data, entrada e saída prevista); nome e tema são mantidos. Os stores antigos (`journeys`, `favorites`) são removidos em seguida.

O `localStorage` guarda só uma cópia do tema e do fundo escolhido, para a página não "piscar" ao abrir.

> ⚠️ Os dados ficam **somente neste navegador e neste dispositivo**. Exporte um backup antes de limpar o navegador ou trocar de aparelho.

## Backup

**Configurações → Exportar dados (JSON)** baixa `jornada-42h-backup-AAAA-MM-DD.json`:

```json
{ "app": "Jornada 42h", "schemaVersion": 2, "database": "Jornada42hDB", "exportedAt": "…",
  "data": { "users": [], "history": [], "settings": [] } }
```

## Offline

Depois do primeiro carregamento, o Service Worker guarda todos os arquivos e o app funciona sem internet (inclusive salvando consultas). Ao publicar uma nova versão, incremente `CACHE_VERSION` em `service-worker.js`.

---

## Testes

```bash
npm test               # unitários + E2E
npm run test:unit      # node:test — regras, validação, backup, cache offline
npm run test:e2e       # Playwright (Chromium real) — UI, IndexedDB, migração até a v3, fundos, persistência, offline
```

Sem o Chromium do Playwright instalado: `npx playwright install chromium` ou `PW_CHROMIUM_PATH=/caminho/do/chrome npm run test:e2e`.

## Estrutura

```
jornada-42h/
├── index.html · manifest.json · service-worker.js · vercel.json
├── css/app.css              # todos os estilos
├── assets/icons/            # ícones do app
├── src/
│   ├── app.js · router.js · theme-boot.js
│   ├── core/                # regras puras: calculations.js, validation.js
│   ├── database/            # db.js + users/history/settings Repository.js
│   ├── services/            # backup.js, theme.js
│   ├── ui/                  # entry-picker, dialog, toast, dom, ícones
│   └── pages/               # dashboard, table, history, settings
├── scripts/                 # servidor local, geração de ícones
└── tests/unit · tests/e2e
```

Sem dependências em tempo de execução. Os ícones (Lucide) são um subconjunto gerado por `scripts/build-icons.mjs`.

## Privacidade

Sem servidores, sem analytics, sem cookies de rastreamento, sem APIs externas. A página tem Content-Security-Policy restrita a `'self'`. Nenhum dado pessoal sai do dispositivo.

Ícones: [Lucide](https://lucide.dev) (ISC).
