const workerUrl = "/pdf.worker.min.mjs?v=5.4.296";
let runtime: Promise<typeof import("pdfjs-dist")> | undefined;

export function loadPdfRuntime() {
  if (runtime) return runtime;
  if (!document.head.querySelector(`link[href="${workerUrl}"]`)) {
    const link = document.createElement("link");
    link.rel = "modulepreload";
    link.href = workerUrl;
    document.head.appendChild(link);
  }
  runtime = import("pdfjs-dist").then((pdfjs) => {
    pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
    return pdfjs;
  }).catch((error) => {
    runtime = undefined;
    throw error;
  });
  return runtime;
}
