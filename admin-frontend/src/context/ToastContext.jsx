import React, { createContext, useCallback, useContext, useState } from "react";
import { CheckCircle2, AlertTriangle, Info, X } from "lucide-react";

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const showToast = useCallback((message, type = "success") => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const dismiss = (id) => setToasts((prev) => prev.filter((t) => t.id !== id));

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        className="position-fixed top-0 end-0 p-3 d-flex flex-column gap-2"
        style={{ zIndex: 2000, maxWidth: 400 }}
        aria-live="polite"
      >
        {toasts.map((t) => {
          const styleMap = {
            error: { bg: "#dc2626", color: "#ffffff" },
            warning: { bg: "#e6ecff", color: "#0f172a" },
            info: { bg: "#2b59ff", color: "#ffffff" },
            success: { bg: "#059669", color: "#ffffff" },
          };
          const s = styleMap[t.type] || styleMap.success;
          const Icon = t.type === "error" || t.type === "warning" ? AlertTriangle : t.type === "info" ? Info : CheckCircle2;
          return (
            <div
              key={t.id}
              className="shadow-lg rounded-4 px-3 py-2 d-flex align-items-center gap-2 border border-white border-opacity-10"
              style={{ backgroundColor: s.bg, color: s.color }}
            >
              <Icon size={18} className="flex-shrink-0" />
              <span className="small fw-medium flex-grow-1">{t.message}</span>
              <button
                type="button"
                className="btn btn-sm p-0 border-0 text-reset opacity-75"
                onClick={() => dismiss(t.id)}
                aria-label="Close notification"
              >
                <X size={16} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside ToastProvider");
  return ctx;
}
