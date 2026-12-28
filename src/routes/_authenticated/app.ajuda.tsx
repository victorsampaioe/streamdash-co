import {createFileRoute, Link} from "@tanstack/react-router";
export const Route=createFileRoute("/_authenticated/app/ajuda")({component:Help});
function Help(){return <main className="mx-auto max-w-4xl space-y-5 p-5"><h1 className="text-3xl font-bold">Central de ajuda</h1><p className="text-muted-foreground">Saiba como usar os recursos do Stream Monitor.</p><div className="grid gap-4 sm:grid-cols-2">{[
{to:"/app/ativacao-aplicativos",title:"Como ativar um aplicativo",text:"Escolha o aplicativo, informe os dados solicitados, confirme o pagamento via Pix ou carteira e acompanhe o seu pedido."},
{to:"/app/ativacao-aplicativos",title:"Carteira de saldo",text:"Acesse a central de ativação para consultar saldo e adicionar créditos."},
{to:"/vitrine-banner",title:"Criar banners",text:"Escolha um modelo e personalize sua arte de filmes e séries com sua marca."},
{to:"/app/subscription",title:"Assinatura",text:"A mensalidade é R$ 15,00 por 30 dias. As licenças de aplicativos são adquiridas separadamente."},
{to:"/app/whatsapp",title:"WhatsApp automático",text:"Configure seu número, temas e avisos que deseja receber."},
{to:"/app/alerts",title:"Telegram",text:"Vincule o bot oficial para receber lembretes e comunicações."}
].map(x=><a key={x.title} href={x.to} className="rounded-xl border bg-card p-5"><h2 className="font-bold">{x.title}</h2><p className="mt-2 text-sm text-muted-foreground">{x.text}</p><span className="mt-3 block text-sm font-bold text-primary">Abrir →</span></a>)}</div><a className="block rounded-xl border p-5 font-bold text-primary" href="https://t.me/StreamMonitorOfc" target="_blank" rel="noreferrer">Falar com o suporte oficial</a></main>;}
