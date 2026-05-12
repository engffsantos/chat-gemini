import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { GoogleGenAI } from "@google/genai";

const app = express();

const PORT = process.env.PORT || 3000;
const MODEL = process.env.GEMINI_MODEL || "gemini-3-flash-preview"; // ou gemini-2.5-flash
const MAX_HISTORY_MESSAGES = 12;

if (!process.env.GEMINI_API_KEY) {
    console.error("Erro: defina GEMINI_API_KEY no arquivo .env");
    process.exit(1);
}

// Inicializando o cliente da API do Gemini
const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
});

const rootDir = process.cwd();

app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(rootDir, "public")));

let history = [];

// Função para ler as instruções de comportamento do agente (System Instruction)
function readAgentInstruction() {
    const agentPath = path.join(rootDir, "context", "agente.txt");
    
    if (fs.existsSync(agentPath)) {
        return fs.readFileSync(agentPath, "utf-8");
    }
    
    // Retorna uma instrução padrão caso o arquivo agente.txt não exista
    return `
Você é um assistente particular que responde com base em arquivos TXT fornecidos como contexto.
Seu objetivo é ajudar o usuário de forma clara, objetiva e segura.
Não use informações externas quando a pergunta depender do material fornecido.
Quando não souber, diga que não encontrou a informação no contexto.
`;
}

// Função para ler os arquivos de contexto, ignorando o agente.txt
function readTxtContext() {
    const contextDir = path.join(rootDir, "context");

    if (!fs.existsSync(contextDir)) {
        return "";
    }

    const files = fs
        .readdirSync(contextDir)
        // Filtra apenas arquivos .txt e IGNORA o arquivo agente.txt
        .filter((file) => file.toLowerCase().endsWith(".txt") && file.toLowerCase() !== "agente.txt");

    const contents = files.map((file) => {
        const filePath = path.join(contextDir, file);
        const text = fs.readFileSync(filePath, "utf-8");

        return `
--- INÍCIO DO ARQUIVO: ${file} ---

${text}

--- FIM DO ARQUIVO: ${file} ---
`;
    });

    return contents.join("\n\n");
}

function buildUserPrompt(userMessage, contextText) {
    return `
CONTEXTO DISPONÍVEL:

${contextText || "Nenhum arquivo de conhecimento TXT foi encontrado na pasta context."}

PERGUNTA DO USUÁRIO:

${userMessage}

INSTRUÇÕES DE RESPOSTA:
- Use o contexto acima como base principal para sua resposta.
- Se a resposta não estiver no contexto, diga claramente: "Não encontrei essa informação no material de contexto."
- Não invente dados.
`;
}

app.post("/api/chat", async (req, res) => {
    try {
        const { message } = req.body;

        if (!message || typeof message !== "string") {
            return res.status(400).json({
                error: "Mensagem inválida.",
            });
        }

        // 1. Lê a base de conhecimento (ignora o agente.txt)
        const contextText = readTxtContext();
        
        // 2. Lê a personalidade/regras do agente a partir do agente.txt
        const systemInstruction = readAgentInstruction();

        const contents = [
            ...history,
            {
                role: "user",
                parts: [
                    {
                        text: buildUserPrompt(message, contextText),
                    },
                ],
            },
        ];

        // 3. Chama a API passando os conteúdos e a Instrução de Sistema separadamente
        const response = await ai.models.generateContent({
            model: MODEL,
            contents,
            config: {
                systemInstruction,
            },
        });

        const answer = response.text || "Não consegui gerar uma resposta.";

        // Atualiza o histórico
        history.push({
            role: "user",
            parts: [{ text: message }],
        });

        history.push({
            role: "model",
            parts: [{ text: answer }],
        });

        history = history.slice(-MAX_HISTORY_MESSAGES);

        return res.json({
            answer,
        });
    } catch (error) {
        console.error("Erro ao chamar Gemini API:", error);

        return res.status(500).json({
            error: "Erro ao processar a requisição com a IA.",
        });
    }
});

app.post("/api/reset", (req, res) => {
    history = [];

    return res.json({
        message: "Histórico apagado.",
    });
});

app.listen(PORT, () => {
    console.log(`🚀 Servidor rodando na porta ${PORT}`);
    console.log(`🌐 Abra o navegador em: http://localhost:${PORT}`);
});