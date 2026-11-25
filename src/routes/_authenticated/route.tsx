import { createFileRoute, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { useEffect } from "react";
import { isChunkLoadError, recoverFromChunkError } from "@/lib/chunk-recovery";


import {requireAccount,AuthenticatedOutlet} from "@/lib/backend/selected/auth-layout";
export const Route=createFileRoute("/_authenticated")({ssr:false,beforeLoad:requireAccount,component:AuthenticatedOutlet,errorComponent:AuthedError});

function AuthedError({ error: unknownError, reset }: ErrorComponentProps) {
  const error = unknownError instanceof Error ? unknownError : new Error("Não foi possível carregar o painel");
  const router = useRouter();
  const chunk = isChunkLoadError(error);

  useEffect(() => {
    console.error(error);
    // Slow/unstable mobile connections often drop a lazily-loaded script.
    // Recover automatically instead of showing a dead end.
    if (chunk) recoverFromChunkError();
  }, [error, chunk]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold">
          {chunk ? "Recarregando o painel..." : "Não foi possível carregar o painel"}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {chunk
            ? "A conexão caiu durante o carregamento. Estamos tentando de novo."
            : "Verifique sua conexão e tente novamente."}
        </p>
        {import.meta.env.DEV && <p className="mt-2 break-words text-xs font-mono text-muted-foreground/70 text-left max-h-48 overflow-auto bg-muted/50 p-2 rounded">{error?.stack || error?.message}</p>}

        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => { router.invalidate(); reset(); }}
            className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            Tentar novamente
          </button>
          <a href="/auth" className="rounded-md border border-input bg-background px-4 py-2 text-sm hover:bg-accent">
            Entrar de novo
          </a>
        </div>
      </div>
    </div>
  );
}
