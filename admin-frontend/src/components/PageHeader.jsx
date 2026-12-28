import React from "react";

export default function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
  children,
}) {
  return (
    <section className="hrms-hero-banner">
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 position-relative" style={{ zIndex: 1 }}>
        <div>
          {eyebrow && (
            <div className="mb-2">
              <span
                className="d-inline-flex align-items-center rounded-pill fw-bold text-uppercase px-3 py-1"
                style={{
                  fontSize: "0.68rem",
                  letterSpacing: "0.09em",
                  backgroundColor: "rgba(253, 230, 138, 0.95)",
                  color: "#451a03",
                }}
              >
                {eyebrow}
              </span>
            </div>
          )}
          <h3 className="fw-bold mb-1 text-white" style={{ letterSpacing: "-0.02em" }}>
            {title}
          </h3>
          {subtitle && (
            <p className="mb-0 small" style={{ color: "rgba(255, 255, 255, 0.85)" }}>
              {subtitle}
            </p>
          )}
        </div>
        {actions && <div className="d-flex flex-wrap align-items-center gap-2">{actions}</div>}
      </div>

      {children && (
        <div className="mt-3 position-relative" style={{ zIndex: 1 }}>
          {children}
        </div>
      )}
    </section>
  );
}
