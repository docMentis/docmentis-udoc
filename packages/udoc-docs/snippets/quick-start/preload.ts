import { UDocViewer } from "@docmentis/udoc-viewer";

// As the page loads, before anyone asks for a document.
void UDocViewer.preload();

// Later, when someone does: the viewer starts without waiting for the engine.
const viewer = await UDocViewer.create(document.getElementById("udoc")!);
await viewer.open("https://example.com/report.pdf");
