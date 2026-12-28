/** Open it with ref.current.showModal(). The browser keeps the focus inside and closes it on Escape. */
function Dialog({ ref, title, children }) {
  return (
    <dialog ref={ref} aria-label={title} className="modal modal-bottom sm:modal-middle">
      <div className="modal-box">
        <h2 className="text-xl font-bold">{title}</h2>
        {children}
      </div>
      <form method="dialog" className="modal-backdrop">
        <button tabIndex={-1}>Close</button>
      </form>
    </dialog>
  );
}

export default Dialog;
