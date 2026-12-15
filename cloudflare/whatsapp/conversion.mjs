export const HOUR=3600000;
export const STEPS=[0,.5,3,24,48,72,96,120,144,168];
const BENEFITS=["Ative aplicativos pelo WhatsApp.","Receba artes personalizadas de futebol, basquete e UFC.","Crie vitrines e vídeos de filmes e séries.","Monitore seus servidores e receba alertas DNS.","Use a carteira de saldo para agilizar ativações.","Conte com atendimento inteligente pelo WhatsApp."];
export const signupWelcome="👋 *Bem-vindo ao Stream Monitor!*\n\nQuer economizar nas ativações da sua revenda? Temos preços especiais para assinantes.\n\nQual aplicativo você costuma ativar? Digite *PREÇOS* para consultar ou *ASSINAR* para ver os planos.\n\n🎁 Primeiro mês por R$ 15 para novos elegíveis; depois R$ 25/mês. Licenças pagas separadamente. Também temos artes, vitrines e monitoramento DNS.\n\nResponda *CONFIRMAR* para vincular seu WhatsApp ou *PARAR* para não receber avisos.";
export function conversionMessage(i){
 const footer="\n\nDigite *ASSINAR* para escolher seu plano e gerar o Pix. Os recursos são liberados após a confirmação do pagamento. Para cancelar avisos, responda *PARAR*.";
 return (i===0?"👋 *Bem-vindo ao Stream Monitor!* Seu WhatsApp foi confirmado. 🎁 Primeiro mês de R$ 25 por apenas *R$ 15*, exclusivo para novos cadastros elegíveis. Depois R$ 25/mês.":i===1?"💠 Qual aplicativo você costuma ativar? Digite PREÇOS para consultar o catálogo e compare com seu fornecedor.":i===2?"🚀 Além dos preços de revenda, conheça as vantagens: "+BENEFITS[0]+" "+BENEFITS[1]:i===3?"🎁 Último lembrete da oferta: primeiro mês por R$ 15 enquanto estiver elegível.":"💙 Descubra o Stream Monitor: "+BENEFITS[i-4])+footer;
}
export function conversionDecision(a){
 if(!a||a.found!==true||typeof a.conversionPaid!=="boolean"||typeof a.firstMonthEligible!=="boolean")return "retry";
 return a.conversionPaid||a.operationalAccess?"paid":a.firstMonthEligible?"eligible":"ineligible";
}
export function challengeCode(){return String(100000+crypto.getRandomValues(new Uint32Array(1))[0]%900000);}
export async function challengeHash(owner,code){return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(owner+":"+code))),x=>x.toString(16).padStart(2,"0")).join("");}

export function pixRecoveryMessage(){return "💠 Você chegou a gerar um Pix de assinatura do Stream Monitor. Se ainda quiser assinar, responda *ASSINAR* para consultar os planos e obter um código válido. Se já pagou, não repita o pagamento; consulte seu acesso no painel ou fale com o suporte. Licenças são cobradas separadamente. Para cancelar avisos, responda *PARAR*.";}
