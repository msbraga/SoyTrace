import { useRouter, type ErrorComponentProps } from "@tanstack/react-router";

import { ErrorState } from "@/components/States";
import { mensagemErro } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";

export function RouteError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  const { tr } = useI18n();
  return (
    <ErrorState
      mensagem={mensagemErro(error, tr)}
      onRetry={() => {
        void router.invalidate();
        reset();
      }}
    />
  );
}
