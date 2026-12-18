import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";

import type { Geo } from "@/lib/conformidade";
import { useI18n } from "@/lib/i18n";

export function MapaConformidade({
  declarado,
  detectado,
  perda,
}: {
  declarado: Geo;
  detectado: Geo | null;
  perda: Geo | null;
}) {
  const { tr } = useI18n();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let ativo = true;
    let remover = () => {};
    void import("leaflet").then((L) => {
      if (!ativo) return;
      const mapa = L.map(el, { scrollWheelZoom: false, attributionControl: true });
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 18,
        attribution: "© OpenStreetMap",
      }).addTo(mapa);
      if (detectado)
        L.geoJSON(detectado, {
          style: { className: "stroke-leaf fill-leaf/40", weight: 1, fillOpacity: 1 },
          interactive: false,
        }).addTo(mapa);
      if (perda)
        L.geoJSON(perda, {
          style: { className: "stroke-destructive fill-destructive/60", weight: 1, fillOpacity: 1 },
          interactive: false,
        }).addTo(mapa);
      const contorno = L.geoJSON(declarado, {
        style: { className: "stroke-primary fill-transparent", weight: 3, fillOpacity: 1 },
        interactive: false,
      }).addTo(mapa);
      mapa.fitBounds(contorno.getBounds().pad(0.25));
      mapa.on("focus", () => mapa.scrollWheelZoom.enable());
      mapa.on("blur", () => mapa.scrollWheelZoom.disable());
      remover = () => mapa.remove();
    });
    return () => {
      ativo = false;
      remover();
    };
  }, [declarado, detectado, perda]);
  return (
    <figure>
      <div
        ref={ref}
        data-testid="mapa-conformidade"
        className="isolate z-0 h-80 w-full overflow-hidden rounded-xl border border-border bg-secondary sm:h-96"
        role="img"
        aria-label={tr(
          "Mapa com a área declarada, a área cultivada detectada e as perdas de vegetação",
          "Map with the declared area, the detected cultivated area and vegetation loss",
        )}
      />
      <figcaption className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-4 rounded-sm border-2 border-primary" aria-hidden="true" />
          {tr("Área declarada", "Declared area")}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-4 rounded-sm bg-leaf/50" aria-hidden="true" />
          {tr("Cultivo detectado", "Detected cultivation")}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-4 rounded-sm bg-destructive/60" aria-hidden="true" />
          {tr("Perda de vegetação após 2020", "Vegetation loss after 2020")}
        </span>
        <span>{tr("Clique no mapa para usar o zoom da roda.", "Click the map to enable wheel zoom.")}</span>
      </figcaption>
    </figure>
  );
}
