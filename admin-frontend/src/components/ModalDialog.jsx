import React from "react";

export function ModalDialog({ show, title, onClose, size = "lg", children, footer }) {
  if (!show) return null;
  return (
    <>
      <div className="modal fade show d-block" tabIndex="-1" role="dialog" style={{ backgroundColor: "rgba(15, 23, 42, 0.55)" }}>
        <div className={`modal-dialog modal-${size} modal-dialog-centered modal-dialog-scrollable`}>
          <div className="modal-content shadow-lg border-0 rounded-3">
            <div className="modal-header">
              <h5 className="modal-title fw-semibold">{title}</h5>
              <button type="button" className="btn-close" onClick={onClose} aria-label="Close" />
            </div>
            <div className="modal-body">{children}</div>
            {footer && <div className="modal-footer">{footer}</div>}
          </div>
        </div>
      </div>
    </>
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
          <button type="button" className="btn btn-outline-secondary btn-sm" onClick={onCancel} disabled={loading}>
            Cancel
          </button>
          <button type="button" className={`btn btn-${variant} btn-sm`} onClick={onConfirm} disabled={loading}>
            {loading ? "Processing..." : confirmText}
          </button>
        </>
      }
    >
      <p className="mb-0 small text-secondary">{message}</p>
    </ModalDialog>
  );
}
