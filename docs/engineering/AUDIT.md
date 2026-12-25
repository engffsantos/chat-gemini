# Auditoria técnica estática — 25/12/2026

Baseline: [65f93f2127435cf596f5dae86c623c0688355d5c](https://github.com/engffsantos/chat-gemini/commit/65f93f2127435cf596f5dae86c623c0688355d5c). Escopo: todos os 8 blobs da HEAD, árvore inicial, histórico, branches, issues/PRs, regras e lockfile. Método: leitura integral por GitHub, inspeção de fluxo e comparação documental de versões; sem instalar, executar, chamar LLM, atacar serviço ou publicar. Confirmado por código não significa explorado em execução; hipótese depende de condições. Nenhum achado fechado.

## Inventário

| Arquivo                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Bytes | Blob                                     |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----: | ---------------------------------------- |
| [LICENSE](https://github.com/engffsantos/chat-gemini/blob/65f93f2127435cf596f5dae86c623c0688355d5c/LICENSE)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |  1068 | b43af5f7cd8192400a046003e4d94f41c03e78ce |
| [README.md](https://github.com/engffsantos/chat-gemini/blob/65f93f2127435cf596f5dae86c623c0688355d5c/README.md)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |    13 | 6c7c55a1505f8c80f67a423fab6d3ddf12faa69f |
| [context/agente.txt](https://github.com/engffsantos/chat-gemini/blob/65f93f2127435cf596f5dae86c623c0688355d5c/context/agente.txt)                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |   959 | fc598b5e93a40555b4484f9b5e3aca979ee9b6ff |
| [context/base.txt](https://github.com/engffsantos/chat-gemini/blob/65f93f2127435cf596f5dae86c623c0688355d5c/context/base.txt)                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |    51 | d9c440fc4f63e3869ba088fada36e4583866091a |
| [package-lock.json](https://github.com/engffsantos/chat-gemini/blob/65f93f2127435cf596f5dae86c623c0688355d5c/package-lock.json)                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | 46453 | b20162e7d03951c852ca4fb2bbe92090eae5c8d2 |
| [package.json](https://github.com/engffsantos/chat-gemini/blob/65f93f2127435cf596f5dae86c623c0688355d5c/package.json)                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |   324 | ef701f2a73a68849f300c3c4d05407f63ebf48e8 |
| [public/index.html](https://github.com/engffsantos/chat-gemini/blob/65f93f2127435cf596f5dae86c623c0688355d5c/public/index.html)                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | 14829 | 93a4f5383dd38ae22d1ad3a95cba024e9af04e62 |
| [server.js](https://github.com/engffsantos/chat-gemini/blob/65f93f2127435cf596f5dae86c623c0688355d5c/server.js)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |  4800 | faca96922bc4bdc5bbebd68edc02ebc436f17ab8 |
| Histórico: 12/05/2026 22:31:34 UTC, d4c3ddb5a3e497c5d6ba9a74baa2048b94fd0a3d, Initial commit (README e LICENSE apenas); 22:41:25 UTC, 65f93f2127435cf596f5dae86c623c0688355d5c, Add files via upload (Primeiro), árvore 45d64b6ea2fdee387106eb2c49552ede6bfaf818. Antes da PR, somente main, protected=false, rulesets=[], nenhuma PR retornada; issue [#1](https://github.com/engffsantos/chat-gemini/issues/1) aberta H2, sem milestone/labels. Endpoint detalhado de proteção retornou 403; configurações de secrets/Dependabot não verificadas. Nenhuma configuração alterada. Não duplicar #1. |

## Achados

| ID  | Severidade proposta       | Evidência (linhas da baseline)                         | Consequência e condição                                                                                                                                       | Requisitos                |
| --- | ------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| F01 | Alta                      | index.html 388–408, 421–425: marked.parse -> innerHTML | HTML ativo no browser se resposta/entrada contiver markup inseguro; entrada própria isolada não prova ataque remoto a terceiros                               | M1,M5,M24,M41             |
| F02 | Crítica para multiusuário | server.js 28,109–143,157–162                           | Conversas e reset compartilhados; conteúdo anterior enviado a cada visitante; condição: mais de um usuário/sessão                                             | M3,M30,M43,M79            |
| F03 | Alta                      | server.js 25,93–128,165                                | Sem autenticação/rate limit/token cap; app.listen sem host explícito pode escutar interfaces externas, não apenas localhost; custo/DoS se acessível           | M4,M32,M33,M90–M95        |
| F04 | Alta                      | server.js 13–21; árvore sem .gitignore                 | Chave no ambiente do servidor (positivo); risco de commit acidental, não evidência de chave vazada                                                            | M2,M15,M119               |
| F05 | Alta                      | index.html 7–9,380–381                                 | CDN sem versão/SRI tem privilégios no DOM; fonts externas ampliam fronteira; sem CSP                                                                          | M5,M24                    |
| F06 | Alta                      | server.js 55–89,109–128                                | Conteúdo e pergunta interpolados; instruções adversariais podem alterar resposta/expor contexto enviado; não há ferramentas nem execução server-side da saída | M12,M38–M43               |
| F07 | Alta condicional          | server.js 55–73,103–107                                | Leitura síncrona integral por requisição; symlink ou diretório .txt pode causar leitura indevida/erro se houver escrita local (não há upload remoto)          | M9,M37                    |
| F08 | Alta                      | server.js 122–153,157–162                              | Sem deadline explícito, corrida reset versus geração, log de erro bruto                                                                                       | M11,M79,M89,M107          |
| F09 | Média/alta                | manifesto e lock                                       | latest; lock nome atividade-chat/licença ISC diferente do projeto MIT; instalação não testada; transitivas com advisories                                     | M7,M35,M117               |
| F10 | Média                     | server.js 10,23,49                                     | Modelo preview; cwd indevido pode apontar para outra base; versão efetiva não registrada                                                                      | M8,M10,M84                |
| F11 | Média                     | index.html 318–329,346–375                             | Copy sem lastro: E2EE, SLA, análise preditiva, integrações, personalização e tempos de resposta                                                               | M13                       |
| F12 | Média                     | index.html 2,319–324,332–343,430                       | Idioma incorreto, âncoras sem destino, input sem label, live region ausente, texto Send                                                                       | M16,M18–M22               |
| F13 | Média                     | context/agente.txt final; base.txt                     | Resíduo de ferramenta no prompt; quatro linhas de teste sem semântica/unidades; ausência de fonte                                                             | M6,M17,M59–M71            |
| F14 | Alta para produção        | árvore e API GitHub                                    | Sem testes, CI, lint, documentação, release gate, política de dados; main sem proteção observada                                                              | M14,M21,M23,M35,M114,M115 |
| F15 | Alta condicional          | server.js 148–150; 130                                 | Log de erro pode conter dados; resposta blocked/empty confundida com texto; sem finish reason, uso ou retenção                                                | M11,M40,M77,M81           |
| F16 | Média                     | index.html 402–441                                     | Sem cancelamento, reset otimista sem conferir resposta, render atrasado após reset; sem tratar não JSON                                                       | M16,M79,M89               |
| F17 | Alta condicional          | Termos Google e arquitetura                            | Toda base/histórico enviados ao provedor; unpaid não comporta PII/confidencial; público menor de 18 anos é restrição contratual                               | M114,M115                 |

## Dependências e licenças

Lock v3: 106 entradas de pacote (não significa nomes únicos); três diretas. @google/genai 1.52.0 Apache-2.0, exige Node >=20 e sinaliza script de instalação; Express 5.2.1 MIT, >=18; dotenv 17.4.2 BSD-2-Clause, >=12. MIT do projeto confirmado em LICENSE. Lock raiz ISC é metadado inconsistente, não mudança constatada da licença legal. Marked remoto não está no lock; versão desconhecida.

| Pacote                     | Versão | Licença declarada | Node engine |
| -------------------------- | ------ | ----------------- | ----------- |
| @google/genai              | 1.52.0 | Apache-2.0        | >=20.0.0    |
| @protobufjs/aspromise      | 1.1.2  | BSD-3-Clause      | —           |
| @protobufjs/base64         | 1.1.2  | BSD-3-Clause      | —           |
| @protobufjs/codegen        | 2.0.5  | BSD-3-Clause      | —           |
| @protobufjs/eventemitter   | 1.1.0  | BSD-3-Clause      | —           |
| @protobufjs/fetch          | 1.1.0  | BSD-3-Clause      | —           |
| @protobufjs/float          | 1.0.2  | BSD-3-Clause      | —           |
| @protobufjs/inquire        | 1.1.1  | BSD-3-Clause      | —           |
| @protobufjs/path           | 1.1.2  | BSD-3-Clause      | —           |
| @protobufjs/pool           | 1.1.0  | BSD-3-Clause      | —           |
| @protobufjs/utf8           | 1.1.1  | BSD-3-Clause      | —           |
| @types/node                | 25.6.0 | MIT               | —           |
| @types/retry               | 0.12.0 | MIT               | —           |
| accepts                    | 2.0.0  | MIT               | >= 0.6      |
| agent-base                 | 7.1.4  | MIT               | >= 14       |
| base64-js                  | 1.5.1  | MIT               | —           |
| bignumber.js               | 9.3.1  | MIT               | *           |
| body-parser                | 2.2.2  | MIT               | >=18        |
| buffer-equal-constant-time | 1.0.1  | BSD-3-Clause      | —           |
| bytes                      | 3.1.2  | MIT               | >= 0.8      |
| call-bind-apply-helpers    | 1.0.2  | MIT               | >= 0.4      |
| call-bound                 | 1.0.4  | MIT               | >= 0.4      |
| content-disposition        | 1.1.0  | MIT               | >=18        |
| content-type               | 1.0.5  | MIT               | >= 0.6      |
| cookie                     | 0.7.2  | MIT               | >= 0.6      |
| cookie-signature           | 1.2.2  | MIT               | >=6.6.0     |
| data-uri-to-buffer         | 4.0.1  | MIT               | >= 12       |
| debug                      | 4.4.3  | MIT               | >=6.0       |
| depd                       | 2.0.0  | MIT               | >= 0.8      |
| dotenv                     | 17.4.2 | BSD-2-Clause      | >=12        |
| dunder-proto               | 1.0.1  | MIT               | >= 0.4      |
| ecdsa-sig-formatter        | 1.0.11 | Apache-2.0        | —           |
| ee-first                   | 1.1.1  | MIT               | —           |
| encodeurl                  | 2.0.0  | MIT               | >= 0.8      |
| es-define-property         | 1.0.1  | MIT               | >= 0.4      |
| es-errors                  | 1.3.0  | MIT               | >= 0.4      |
| es-object-atoms            | 1.1.1  | MIT               | >= 0.4      |
| escape-html                | 1.0.3  | MIT               | —           |
| etag                       | 1.8.1  | MIT               | >= 0.6      |
| express                    | 5.2.1  | MIT               | >= 18       |
| extend                     | 3.0.2  | MIT               | —           |
| fetch-blob                 | 3.2.0  | MIT               | ^12.20      |     | >= 14.13 |
| finalhandler               | 2.1.1  | MIT               | >= 18.0.0   |
| formdata-polyfill          | 4.0.10 | MIT               | >=12.20.0   |
| forwarded                  | 0.2.0  | MIT               | >= 0.6      |
| fresh                      | 2.0.0  | MIT               | >= 0.8      |
| function-bind              | 1.1.2  | MIT               | —           |
| gaxios                     | 7.1.4  | Apache-2.0        | >=18        |
| gcp-metadata               | 8.1.2  | Apache-2.0        | >=18        |
| get-intrinsic              | 1.3.0  | MIT               | >= 0.4      |
| get-proto                  | 1.0.1  | MIT               | >= 0.4      |
| google-auth-library        | 10.6.2 | Apache-2.0        | >=18        |
| google-logging-utils       | 1.1.3  | Apache-2.0        | >=14        |
| gopd                       | 1.2.0  | MIT               | >= 0.4      |
| has-symbols                | 1.1.0  | MIT               | >= 0.4      |
| hasown                     | 2.0.3  | MIT               | >= 0.4      |
| http-errors                | 2.0.1  | MIT               | >= 0.8      |
| https-proxy-agent          | 7.0.6  | MIT               | >= 14       |
| iconv-lite                 | 0.7.2  | MIT               | >=0.10.0    |
| inherits                   | 2.0.4  | ISC               | —           |
| ipaddr.js                  | 1.9.1  | MIT               | >= 0.10     |
| is-promise                 | 4.0.0  | MIT               | —           |
| json-bigint                | 1.0.0  | MIT               | —           |
| jwa                        | 2.0.1  | MIT               | —           |
| jws                        | 4.0.1  | MIT               | —           |
| long                       | 5.3.2  | Apache-2.0        | —           |
| math-intrinsics            | 1.1.0  | MIT               | >= 0.4      |
| media-typer                | 1.1.0  | MIT               | >= 0.8      |
| merge-descriptors          | 2.0.0  | MIT               | >=18        |
| mime-db                    | 1.54.0 | MIT               | >= 0.6      |
| mime-types                 | 3.0.2  | MIT               | >=18        |
| ms                         | 2.1.3  | MIT               | —           |
| negotiator                 | 1.0.0  | MIT               | >= 0.6      |
| node-domexception          | 1.0.0  | MIT               | >=10.5.0    |
| node-fetch                 | 3.3.2  | MIT               | ^12.20.0    |     | ^14.13.1 |     | >=16.0.0 |
| object-inspect             | 1.13.4 | MIT               | >= 0.4      |
| on-finished                | 2.4.1  | MIT               | >= 0.8      |
| once                       | 1.4.0  | ISC               | —           |
| p-retry                    | 4.6.2  | MIT               | >=8         |
| parseurl                   | 1.3.3  | MIT               | >= 0.8      |
| path-to-regexp             | 8.4.2  | MIT               | —           |
| protobufjs                 | 7.5.6  | BSD-3-Clause      | >=12.0.0    |
| proxy-addr                 | 2.0.7  | MIT               | >= 0.10     |
| qs                         | 6.15.1 | BSD-3-Clause      | >=0.6       |
| range-parser               | 1.2.1  | MIT               | >= 0.6      |
| raw-body                   | 3.0.2  | MIT               | >= 0.10     |
| retry                      | 0.13.1 | MIT               | >= 4        |
| router                     | 2.2.0  | MIT               | >= 18       |
| safe-buffer                | 5.2.1  | MIT               | —           |
| safer-buffer               | 2.1.2  | MIT               | —           |
| send                       | 1.2.1  | MIT               | >= 18       |
| serve-static               | 2.2.1  | MIT               | >= 18       |
| setprototypeof             | 1.2.0  | ISC               | —           |
| side-channel               | 1.1.0  | MIT               | >= 0.4      |
| side-channel-list          | 1.0.1  | MIT               | >= 0.4      |
| side-channel-map           | 1.0.1  | MIT               | >= 0.4      |
| side-channel-weakmap       | 1.0.2  | MIT               | >= 0.4      |
| statuses                   | 2.0.2  | MIT               | >= 0.8      |
| toidentifier               | 1.0.1  | MIT               | >=0.6       |
| type-is                    | 2.0.1  | MIT               | >= 0.6      |
| undici-types               | 7.19.2 | MIT               | —           |
| unpipe                     | 1.0.0  | MIT               | >= 0.8      |
| vary                       | 1.1.2  | MIT               | >= 0.8      |
| web-streams-polyfill       | 3.3.3  | MIT               | >= 8        |
| wrappy                     | 1.0.2  | ISC               | —           |
| ws                         | 8.20.0 | MIT               | >=10.0.0    |

Triagem direcionada (não substitui scan integral):

- ws 8.20.0: [GHSA-96hv-2xvq-fx4p](https://github.com/advisories/GHSA-96hv-2xvq-fx4p), alta, 8.x anterior a 8.21.0; [GHSA-58qx-3vcg-4xpx](https://github.com/advisories/GHSA-58qx-3vcg-4xpx), moderada, corrigida em 8.20.1. O app chama generateContent, não expõe servidor WebSocket; alcançabilidade via SDK não demonstrada.
- protobufjs 7.5.6: [GHSA-j3f2-48v5-ccww](https://github.com/advisories/GHSA-j3f2-48v5-ccww), moderada, afetada até 7.6.4; corrigida 7.6.5; depende de parse de esquema não confiável, caminho não evidenciado. [GHSA-66ff-xgx4-vchm](https://github.com/advisories/GHSA-66ff-xgx4-vchm) e [GHSA-685m-2w69-288q](https://github.com/advisories/GHSA-685m-2w69-288q) corrigidos na 7.5.6.
- qs 6.15.1: [GHSA-q8mj-m7cp-5q26](https://github.com/advisories/GHSA-q8mj-m7cp-5q26), moderada, corrigida 6.15.2; uso específico de stringify não encontrado no código.
- body-parser 2.2.2 não está na faixa do [GHSA-wqch-xfxh-vrr4](https://github.com/advisories/GHSA-wqch-xfxh-vrr4), corrigida em 2.2.1. Isso não comprova ausência de outras vulnerabilidades.
- [Issue upstream SDK #1701](https://github.com/googleapis/js-genai/issues/1701) relata lifecycle scripts da 1.52.0; não é advisory, nem comprova comprometimento. Revisar scripts antes de npm ci.
- Pendente: ambiente descartável sem chave, npm ci --ignore-scripts em primeiro passo, revisar scripts, npm audit --json e OSV/SBOM, atualizar lock sob PR próprio, repetir testes. Sem npm audit nesta auditoria. npm ci pode falhar quando manifesto e lock não satisfazem dependências; divergência de metadados comprovada, falha de instalação não.

## Conclusão

NO-GO para exposição pública. Não há testes executados, prova de XSS dinâmica, validação de disponibilidade de modelo na conta, medição de latência ou custo. Nenhuma credencial real identificada na leitura dos arquivos versionados da HEAD/commit inicial (não equivale a scanner nem prova ausência fora desses commits). Próximo passo: aprovar escopo, implementar P0 e obter evidências independentes.
