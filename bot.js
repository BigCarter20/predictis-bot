require('dotenv').config();
const TelegramBot = require('node-telegram-bot-api');
const { GoogleGenAI } = require('@google/genai');

// ==========================================
// ⚙️ CONFIGURATION DES CLÉS (Via .env ou GitHub Secrets)
// ==========================================
const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const TELEGRAM_CHANNEL_ID = process.env.TELEGRAM_CHANNEL_ID; 
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

// Utilisation du polling pour garder le bot actif sur le serveur
const bot = new TelegramBot(TELEGRAM_BOT_TOKEN, { polling: true });

console.log("=== 🟢 PREDICTIS BOT TOUT-EN-UN DÉMARRÉ ===");

// ==========================================
// 🧠 1. LE CERVEAU IA (ANALYSE VIA GOOGLE SEARCH)
// ==========================================
async function genererAnalysePredictis(demande) {
    const prompt = `
    Agis comme l'analyste algorithmique du groupe de pronostics sportifs PREDICTIS.
    Utilise tes outils de recherche web pour analyser les matchs de football du jour concernant : ${demande}.
    
    1. Trouve les statistiques récentes et la forme des équipes.
    2. Identifie les absences clés.
    3. Rédige une alerte pour la communauté en te concentrant sur la probabilité mathématique (value).

    Format strict à respecter :
    🚨 **ALERTE VALUE BET PREDICTIS**
    ⚽️ Match : [Équipe 1] vs [Équipe 2]
    📊 Data : [2 phrases précises sur les statistiques et absents]
    🎯 Pronostic : [Le choix retenu]
    ⭐️ Confiance : [Note /10]
    `;

    try {
        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: prompt,
            config: {
                tools: [{ googleSearch: {} }] // Active la recherche en direct
            }
        });
        return response.text;
    } catch (error) {
        console.error("❌ Erreur de l'IA :", error.message);
        return "⚠️ Erreur lors de l'analyse IA. Relance la commande.";
    }
}

// ==========================================
// 📱 2. LES COMMANDES TELEGRAM (INTERACTION)
// ==========================================

// Commande pour lancer une analyse : /prono [nom de l'équipe ou ligue]
bot.onText(/\/prono (.+)/, async (msg, match) => {
    const adminChatId = msg.chat.id;
    const demande = match[1]; 

    bot.sendMessage(adminChatId, `⚙️ Radar activé. Aspiration des statistiques en cours pour : *${demande}*...`, { parse_mode: 'Markdown' });

    // Génération du pronostic par l'IA
    const brouillon = await genererAnalysePredictis(demande);

    // Boutons de validation en privé
    const options = {
        parse_mode: 'Markdown',
        reply_markup: JSON.stringify({
            inline_keyboard: [
                [{ text: '✅ Publier sur PREDICTIS', callback_data: 'valider' }],
                [{ text: '❌ Poubelle', callback_data: 'annuler' }]
            ]
        })
    };

    bot.sendMessage(adminChatId, brouillon, options);
});

// Gestion des clics sur les boutons de validation
bot.on('callback_query', async (query) => {
    const action = query.data;
    const texteAnalyse = query.message.text;
    const adminChatId = query.message.chat.id;
    const messageId = query.message.message_id;

    if (action === 'valider') {
        try {
            // Envoi au canal public
            await bot.sendMessage(TELEGRAM_CHANNEL_ID, texteAnalyse);
            
            // Mise à jour du message privé
            await bot.editMessageText(texteAnalyse + "\n\n✅ *Transféré au canal avec succès.*", {
                chat_id: adminChatId,
                message_id: messageId,
                parse_mode: 'Markdown'
            });
        } catch (error) {
            bot.sendMessage(adminChatId, "❌ Erreur lors de la publication sur le canal.");
        }
    } 
    
    if (action === 'annuler') {
        await bot.editMessageText("🗑 *Analyse supprimée.*", {
            chat_id: adminChatId,
            message_id: messageId,
            parse_mode: 'Markdown'
        });
    }
});