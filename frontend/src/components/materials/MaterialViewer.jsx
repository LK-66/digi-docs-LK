import { Download, Printer, ExternalLink } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { fileUrl, isImage, TAGS } from "@/lib/materials";

export const MaterialViewer = ({ m, onClose }) => (
  <Dialog open={!!m} onOpenChange={(o) => !o && onClose()}>
    <DialogContent data-testid="material-viewer" className="max-w-5xl w-[96vw] h-[90vh] flex flex-col p-0 gap-0 overflow-hidden">
      {m && (
        <>
          <DialogHeader className="p-4 pr-12 border-b flex-row items-center justify-between gap-3 space-y-0">
            <div className="min-w-0">
              <DialogTitle className="font-display text-lg truncate">{m.title}</DialogTitle>
              <DialogDescription className="text-xs">{TAGS[m.tag]?.label} · {m.filename}</DialogDescription>
            </div>
            <div className="flex gap-1.5 shrink-0">
              <a data-testid="btn-material-print" href={fileUrl(m.id)} target="_blank" rel="noreferrer" title="Apri per stampare"
                className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-bold hover:bg-slate-50"><Printer size={15} /> <span className="hidden sm:inline">Stampa</span></a>
              <a data-testid="btn-material-download" href={fileUrl(m.id, true)}
                className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 text-white px-3 py-1.5 text-sm font-bold"><Download size={15} /> <span className="hidden sm:inline">Scarica</span></a>
            </div>
          </DialogHeader>
          <div className="flex-1 min-h-0 bg-slate-100">
            {isImage(m) ? (
              <div className="w-full h-full overflow-auto grid place-items-center p-4">
                <img src={fileUrl(m.id)} alt={m.title} className="max-w-full h-auto shadow-lg" data-testid="material-viewer-image" />
              </div>
            ) : (
              <object data={fileUrl(m.id)} type="application/pdf" className="w-full h-full" data-testid="material-viewer-pdf">
                <div className="p-8 text-center">
                  <p className="mb-3">Il PDF non si può mostrare qui.</p>
                  <a href={fileUrl(m.id)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 underline"><ExternalLink size={15} /> Aprilo in una nuova scheda</a>
                </div>
              </object>
            )}
          </div>
        </>
      )}
    </DialogContent>
  </Dialog>
);
