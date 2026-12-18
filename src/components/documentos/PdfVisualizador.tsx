import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";

export default function PdfVisualizador({ blob }: { blob: Blob }) {
  const { tr } = useI18n();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [pagina, setPagina] = useState(1);
  const [total, setTotal] = useState(0);
  const [erro, setErro] = useState(false);
  const [carregando, setCarregando] = useState(true);
  useEffect(() => {
    let ativo = true;
    let destruir: (() => void) | undefined;
    setCarregando(true);
    void (async () => {
      const pdfjs = await import("pdfjs-dist");
      const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
      pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
      const tarefa = pdfjs.getDocument({ data: await blob.arrayBuffer() });
      destruir = () => {
        void tarefa.destroy();
      };
      const pdf = await tarefa.promise;
      if (!ativo) return;
      setTotal(pdf.numPages);
      const p = await pdf.getPage(pagina);
      if (!ativo || !canvas.current) return;
      const viewport = p.getViewport({ scale: 1.4 });
      canvas.current.width = Math.ceil(viewport.width);
      canvas.current.height = Math.ceil(viewport.height);
      await p.render({ canvas: canvas.current, viewport }).promise;
      if (ativo) setCarregando(false);
    })().catch(() => {
      if (ativo) {
        setErro(true);
        setCarregando(false);
      }
    });
    return () => {
      ativo = false;
      destruir?.();
    };
  }, [blob, pagina]);
  return (
    <div>
      {erro ? (
        <p role="alert">
          {tr(
            "Não foi possível exibir este PDF. Confira o arquivo original.",
            "Unable to display this PDF. Check the original file.",
          )}
        </p>
      ) : (
        <>
          <div className="mb-3 flex items-center justify-between gap-2">
            <Button
              variant="outline"
              disabled={pagina <= 1 || carregando}
              onClick={() => setPagina(pagina - 1)}
            >
              {tr("Página anterior", "Previous page")}
            </Button>
            <span className="text-sm">
              {pagina} / {total || "…"}
            </span>
            <Button
              variant="outline"
              disabled={pagina >= total || carregando}
              onClick={() => setPagina(pagina + 1)}
            >
              {tr("Página seguinte", "Next page")}
            </Button>
          </div>
          {carregando ? (
            <p role="status" className="text-sm">
              {tr("Carregando página…", "Loading page…")}
            </p>
          ) : null}
          <canvas
            ref={canvas}
            className="mx-auto h-auto max-w-full"
            aria-label={tr(`Página ${pagina} do documento`, `Document page ${pagina}`)}
          />
        </>
      )}
    </div>
  );
}
