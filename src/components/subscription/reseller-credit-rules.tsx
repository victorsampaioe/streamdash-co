import { CheckCircle2, ChevronDown, Coins, Info, Users } from "lucide-react";

/** Explanations only: billing/credit rules are enforced by the existing server. */
export function ResellerCreditRules({ compact = false }: { compact?: boolean }) {
  return (
    <details className="group rounded-2xl border border-sky-400/20 bg-card/75 shadow-sm">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4 marker:hidden sm:p-5 [&::-webkit-details-marker]:hidden">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sky-500/10 text-sky-400">
            <Coins className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-sm font-bold sm:text-base">Como funciona ser revendedor?</h2>
            <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">Um guia rápido sobre créditos, vendas e sub-revendas.</p>
          </div>
        </div>
        <ChevronDown className="h-5 w-5 shrink-0 text-sky-400 transition-transform group-open:rotate-180" />
      </summary>
      <div className="space-y-3 border-t border-border/50 px-4 pb-5 pt-4 sm:px-5">
        <p className="text-sm leading-relaxed text-muted-foreground">
          Você usa créditos para liberar clientes e escolhe quanto cobrar. A revenda continua ativa enquanto houver saldo e as condições da conta estiverem atendidas.
        </p>
        <div className={"grid gap-2 " + (compact ? "grid-cols-1" : "sm:grid-cols-2")}>
          <div className="flex items-start gap-2 rounded-xl border border-sky-500/15 bg-sky-500/5 p-3">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-sky-400"/>
            <p className="text-xs leading-5"><strong>1 crédito = 1 mês para um cliente.</strong> O custo exato depende do plano liberado.</p>
          </div>
          <div className="flex items-start gap-2 rounded-xl border border-sky-500/15 bg-sky-500/5 p-3">
            <Users className="mt-0.5 h-4 w-4 shrink-0 text-sky-400"/>
            <p className="text-xs leading-5"><strong>Você define o preço.</strong> Para criar uma sub-revenda, o mínimo informado é de 10 créditos.</p>
          </div>
          <div className="flex items-start gap-2 rounded-xl border border-sky-500/15 bg-sky-500/5 p-3 sm:col-span-2">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-400"/>
            <p className="text-xs leading-5">
              <strong>Saldo zerado?</strong> Novos cadastros e o monitoramento próprio ficam pausados até a recarga.
              Os créditos em saldo não vencem apenas porque passaram quatro meses.
            </p>
          </div>
        </div>
      </div>
    </details>
  );
}
