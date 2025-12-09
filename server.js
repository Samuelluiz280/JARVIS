/* server.js - Backend do Jarvis */
const WebSocket = require('ws');
require('dotenv').config();

// Configuração opcional da OpenAI (se tiver a chave)
// const { OpenAI } = require("openai");
// const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

const wss = new WebSocket.Server({ port: 8080 });

console.log('🔵 Núcleo do Servidor Jarvis Online na porta 8080');

wss.on('connection', (ws) => {
    console.log('🔌 Interface conectada');

    ws.on('message', async (message) => {
        const data = JSON.parse(message);
        console.log(`[Usuário]: ${data.text}`);

        if (data.type === 'user') {
            let replyText = "";

            // Lógica Simples (Sem OpenAI)
            const txt = data.text.toLowerCase();
            
            if (txt.includes('abrir google')) {
                replyText = "Abrindo protocolo de busca.";
                // Nota: O servidor não abre navegador do cliente, 
                // teria que mandar um comando 'action' pro React executar.
            } 
            else if (txt.includes('protocolo zero')) {
                replyText = "Protocolo de autodestruição indisponível. Apenas brincando, senhor.";
            }
            else {
                // Aqui você conectaria com a OpenAI
                // const completion = await openai.chat.completions.create({...})
                // replyText = completion.choices[0].message.content;
                
                replyText = "Processando: " + data.text;
            }

            // Enviar resposta
            ws.send(JSON.stringify({ type: 'assistant', text: replyText }));
        }
    });
});