import React from "react";

export function ModalDialog({ show, title, onClose, size = "lg", children, footer }) {
  if (!show) return null;
  return (
    <div
      className="modal fade show d-block"
      tabIndex="-1"
      role="dialog"
      style={{ backgroundColor: "rgba(22, 6, 40, 0.62)", backdropFilter: "blur(3px)" }}
    >
      <div className={`modal-dialog modal-${size} modal-dialog-centered modal-dialog-scrollable`}>
        <div className="modal-content shadow-lg">
          <div className="modal-header px-4 py-3">
            <h5 className="modal-title fw-bold hrms-heading">{title}</h5>
            <button type="button" className="btn-close" onClick={onClose} aria-label="Close" />
          </div>
          <div className="modal-body px-4 py-3">{children}</div>
          {footer && <div className="modal-footer px-4 py-3 gap-2">{footer}</div>}
        </div>
      </div>
    </div>
  );
}

export function ConfirmModal({ show, title = "Confirm Action", message, confirmText = "Confirm", variant = "danger", onConfirm, onCancel, loading = false }) {
  return (
    <ModalDialog
      show={show}
      title={title}
      size="sm"
      onClose={onCancel}
      footer={
        <>
          <button type="button" className="btn btn-outline-secondary btn-sm px-3" onClick={onCancel} disabled={loading}>
            Cancel
          </button>
          <button type="button" className={`btn btn-${variant} btn-sm px-3`} onClick={onConfirm} disabled={loading}>
            {loading ? "Processing..." : confirmText}
          </button>
        </>
      }
    >
      <p className="mb-0 small text-secondary lh-base">{message}</p>
    </ModalDialog>
  );
}
