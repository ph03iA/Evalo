import { PanelResizeHandle } from "react-resizable-panels";

/** The line between two panels. It can be dragged, or moved with the arrow keys. */
function ResizeHandle({ className = "" }) {
  return (
    <PanelResizeHandle
      className={`bg-base-300 outline-none data-[panel-group-direction=horizontal]:w-px data-[panel-group-direction=vertical]:h-px data-[resize-handle-state=drag]:bg-accent data-[resize-handle-state=hover]:bg-accent focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-accent ${className}`}
    />
  );
}

export default ResizeHandle;
