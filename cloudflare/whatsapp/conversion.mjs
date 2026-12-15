export const HOUR=3600000;
export const STEPS=[0,.5,3,24,48,72,96,120,144,168];
const BENEFITS=["Ative aplicativos pelo WhatsApp.","Receba artes personalizadas de futebol, basquete e UFC.","Crie vitrines e vídeos de filmes e séries.","Monitore seus servidores e receba alertas DNS.","Use a carteira de saldo para agilizar ativações.","Conte com atendimento inteligente pelo WhatsApp."];
export const signupWelcome="👋 *Bem-vindo ao Stream Monitor!*\n\n🚀 Tudo que sua revenda precisa em um só lugar. Veja os benefícios de assinar:\n\n📱 Ative aplicativos com preços especiais direto pelo WhatsApp ou painel.\n💳 Carteira de saldo para agilizar suas ativações.\n⚽ Artes automáticas de futebol, basquete e UFC com sua logo.\n🎬 Vitrines de filmes e séries e vídeos promocionais personalizados.\n📡 Monitoramento DNS e alertas de quedas e retornos.\n🤖 Atendimento inteligente 24h para consultar preços, pedidos, assinatura e gerar Pix.\n🎁 Indique e Ganhe: créditos sobre pagamentos e renovações dos indicados, conforme as regras do programa.\n\n🔥 *Oferta de boas-vindas:* primeiro mês de R$ 25 por apenas *R$ 15*, exclusivo para novos cadastros elegíveis. Depois R$ 25/mês. Ativações de apps são cobradas separadamente.\n\n💠 Responda *ASSINAR* para escolher seu plano e gerar o Pix aqui mesmo. Após a confirmação do pagamento, os benefícios serão liberados.\n\n💙 Stream Monitor — sempre inovando!\nSe não solicitou o cadastro, ignore ou responda *PARAR*.";
export function conversionMessage(i){
 const footer="\n\nDigite *ASSINAR* para escolher seu plano e gerar o Pix. Os recursos são liberados após a confirmação do pagamento. Para cancelar avisos, responda *PARAR*.";
 return (i===0?"👋 *Bem-vindo ao Stream Monitor!* Seu WhatsApp foi confirmado. 🎁 Primeiro mês de R$ 25 por apenas *R$ 15*, exclusivo para novos cadastros elegíveis. Depois R$ 25/mês.":i===1?"💠 Sua conta está pronta! Aproveite o primeiro mês por R$ 15.":i===2?"🚀 Conheça as vantagens: "+BENEFITS[0]+" "+BENEFITS[1]:i===3?"🎁 Último lembrete da oferta: primeiro mês por R$ 15 enquanto estiver elegível.":"💙 Descubra o Stream Monitor: "+BENEFITS[i-4])+footer;
}
export function conversionDecision(a){
 if(!a||a.found!==true||typeof a.conversionPaid!=="boolean"||typeof a.firstMonthEligible!=="boolean")return "retry";
 return a.conversionPaid||a.operationalAccess?"paid":a.firstMonthEligible?"eligible":"ineligible";
}
export function challengeCode(){return String(100000+crypto.getRandomValues(new Uint32Array(1))[0]%900000);}
export async function challengeHash(owner,code){return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(owner+":"+code))),x=>x.toString(16).padStart(2,"0")).join("");}
