# Threat model e governança de dados

Status proposto, revisão do proprietário pendente. Escopo: baseline e piloto privado de uma instância; não executar testes contra produção. Ativos: chave API e cota; textos de contexto, prompt e histórico; tokens de sessão; integridade da resposta, código/lock e disponibilidade. Atores: visitante externo, usuário autenticado, outro usuário, mantenedor, documento malicioso, fornecedor/CDN comprometido, provedor de IA, dependência ou PR não confiável. Fronteiras: browser/servidor, servidor/FS ou DB, servidor/provedor, Git/CI/release, logs/operador. DFD em ARCHITECTURE.md. Acesso a rede privada não equivale a autorização.

Escala qualitativa: P (probabilidade) 1–3, I (impacto) 1–3, PxI; >=6 alto; cenário de vazamento cross-user ou segredo é bloqueador independentemente da nota. Risco residual somente avaliado após testes.

| ID | STRIDE / GenAI | Cenário e pré-condição | P/I | Controle e prova | Dono proposto |
|---|---|---|---|---|---|
| T01 | Tampering/Elevation, output inseguro | HTML ativo processado pelo browser; entrada/resposta não confiável | 3/3 | M1,M24,M41 E2E sem execução nem requests de exfiltração | Frontend |
| T02 | Information disclosure | Usuário B recebe histórico A por variável global | 3/3 | M3,M30,M43; canários de sessão em payload fake | Backend |
| T03 | Tampering/DoS | Reset não autorizado ou geração tardia repõe histórico | 3/3 | M27,M79; race com promessa controlada e cookie jar | Backend |
| T04 | Spoofing/Elevation | Cookie fixado/roubado, acesso sem autenticação | 2/3 | M28–M30; rotação, expiry, autorização negativa | Backend |
| T05 | DoS/unbounded consumption | Acesso ao app sem quotas gera despesas e uso de RAM | 3/3 | M4,M32,M33,M75,M90–M95; stress fake, ledger atômico | Operação |
| T06 | Information disclosure | Segredo commitado/logado ou script third-party comprometido | 2/3 | M2,M5,M119; scanner, egress, logs redigidos | Mantenedor |
| T07 | Tampering/Prompt injection | Usuário/documento instrui modelo a ignorar políticas | 3/3 | M12,M38–M43,M48; ACL pré-envio e Evals, não promessa imunidade | IA |
| T08 | Tampering/poisoning | Mantenedor ou ingestão futura insere base adulterada | 2/3 | M46,M60–M62; hash, versão e aprovação | Conhecimento |
| T09 | Disclosure/path traversal | FS manipulável, symlink .txt aponta para arquivo externo | 2/3 | M37; arquivos regulares, realpath e teste fixture, sem acesso a FS externo | Backend |
| T10 | Repudiation | Falta trilha de ação e versão | 2/2 | M47,M53,M107; requestId e eventos sem conteúdo | Operação |
| T11 | Supply chain | Latest/CDN/scripts transitivos comprometidos | 2/3 | M5,M7,M35,M117–M120; lock/SBOM, scan, CI least privilege | Mantenedor |
| T12 | Disclosure | PII/contexto enviado ao free tier ou provedor não autorizado | 3/3 | M114,M115; bloquear classificação e provedor antes da chamada; revisão termos | Proprietário |
| T13 | DoS | Upstream falha, timeout, filas ou processo reiniciado | 3/2 | M11,M85,M86,M89,M111; fake/clock/shutdown | Operação |
| T14 | Misinformation | Modelo inventa afirmações ou citações | 3/2 | M71,M98–M106; rubricas, abstenção, revisão humana | IA |
| T15 | Excessive agency | Futuro agente usa ferramentas não autorizadas | 1/3 | M50; desabilitado hoje; allowlist, autorização e confirmação quando adotado | Proprietário |
| T16 | Disclosure/repudiation | Telemetria, backup e retenção preservam dados indevidos | 2/3 | M77,M78,M112,M116; purge/restore e inspeção logs | Operação |
| T17 | Misconfiguration | Bind geral, proxy incorreto, HTTPS ausente, origin mal configurada | 2/3 | M24–M34,M121; testes negativos de origem/auth e ambiente | Operação |
| T18 | Hidden context exposure | Modelo revela system prompt ou conhecimento que recebeu | 3/2 | M40,M42,M43; nenhuma informação que usuário não possa conhecer no prompt, canários | IA |

## Inventário e política mínima
| Dado | Local e fluxo | Retenção proposta | Controles |
|---|---|---|---|
| Chave API | secret store/env server → provedor | rotação incidente/periodicidade aprovada | nunca em log, DOM, contexto, repo; auth key/restrição conforme documentação |
| Contexto TXT | FS read-only → memória → Gemini | versão aprovada enquanto necessária | classificar público/sintético vs interno/restrito; não usar reais até avaliação |
| Mensagens/history | RAM ou DB → Gemini | efêmero 30 min padrão; persistência opt-in e prazo aprovado | owner ACL, delete, no-store, redaction |
| Sessão | cookie → server; hash no store | expiração e revogação | HttpOnly/Secure/SameSite, CSRF, rotação |
| Uso e eventos | ledger/logs | proposta 30 dias logs, ledger agregado conforme necessidade e legislação | sem payload/chave/PII; acesso operador; cardinalidade baixa |
| Backup | storage separado | proposta 7 dias em piloto, revisão necessária | cifrado, restore isolado, exclusão na janela |

Dados para CI/Evals: exclusivamente sintéticos; sem upload de arquivo real. Termos do Gemini consultados (vigentes a partir de 23/03/2026): serviços unpaid podem usar conteúdo para melhoria e revisão humana; não enviar informação pessoal, sensível/confidencial. Verificar tier efetivo e condições do serviço pago, retenção, transferências/subprocessadores e uso de dados; não presumir zero retention. Os termos restringem API clients direcionados a ou provavelmente acessados por menores de 18 anos: não utilizar Gemini API como atividade para turmas com menores; usar fake/local autorizado ou alternativa com termos próprios aprovados. Nenhum parecer jurídico ou conformidade LGPD certificada. Antes de dados reais: definir controlador/operador, base legal/finalidade, minimização, direitos, aviso, resposta a incidentes, transferência e revisão especializada. Secret scanning e configuração de conta ainda pendentes.

Incidente: conter (desativar inferência/rota, revogar credencial), preservar evidência redigida, identificar escopo, restaurar versão segura, comunicar responsável e avaliar obrigações legais. Proibir publicação enquanto risco crítico aplicável aberto. Reavaliar após mudanças em modelo, upload, auth, storage, ferramentas ou implantação.
