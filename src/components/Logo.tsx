import iconeAsset from "@/assets/soytrace-icone.webp.asset.json";
import horizontalAsset from "@/assets/soytrace-logo-horizontal.webp.asset.json";
import logoAsset from "@/assets/soytrace-logo.jpeg.asset.json";
import { cn } from "@/lib/utils";

const ALT = "SoyTrace — Rastreabilidade que gera confiança";

/**
 * Logo oficial enviado pela SoyTrace. As três peças vêm do mesmo arquivo, sem redesenho nem
 * recoloração: o original, o mesmo logo sem a margem vazia e o símbolo isolado.
 * O arquivo tem fundo off-white, então use sempre sobre `bg-background`.
 */

/** Arquivo original completo, com a margem própria do logo. Telas de entrada. */
export function LogoCompleto({ className }: { className?: string }) {
  return (
    <img
      src={logoAsset.url}
      alt={ALT}
      width={1536}
      height={1024}
      decoding="async"
      fetchPriority="high"
      className={cn("h-auto w-72 max-w-full select-none", className)}
    />
  );
}

/** Logo completo sem a margem vazia. Cabeçalho e rodapé. */
export function Logo({ className, prioridade = false }: { className?: string; prioridade?: boolean }) {
  return (
    <img
      src={horizontalAsset.url}
      alt={ALT}
      width={900}
      height={423}
      decoding="async"
      {...(prioridade ? { fetchPriority: "high" as const } : { loading: "lazy" as const })}
      className={cn("h-12 w-auto shrink-0 select-none", className)}
    />
  );
}

/** Símbolo do logo (folha, vagem e mapa do Brasil). Versão compacta, ícones e carregamento. */
export function LogoMark({ className, alt = "SoyTrace" }: { className?: string; alt?: string }) {
  return (
    <img
      src={iconeAsset.url}
      alt={alt}
      width={256}
      height={256}
      decoding="async"
      className={cn("size-11 shrink-0 select-none", className)}
    />
  );
}
