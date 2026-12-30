import React, { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Download, Inbox, Search } from "lucide-react";

export function StatusBadge({ status }) {
  const norm = String(status || "").toLowerCase();
  const map = {
    active: "bg-success-subtle text-success",
    present: "bg-success-subtle text-success",
    approved: "bg-success-subtle text-success",
    completed: "bg-success-subtle text-success",
    paid: "bg-success-subtle text-success",
    finalized: "bg-success-subtle text-success",
    available: "bg-success-subtle text-success",
    reimbursed: "bg-success-subtle text-success",
    resolved: "bg-success-subtle text-success",
    low: "bg-secondary-subtle text-secondary",
    normal: "hrms-badge-lilac",
    open: "hrms-badge-lilac",
    assigned: "hrms-badge-lilac",
    reviewed: "bg-info-subtle text-info",
    interview: "bg-info-subtle text-info",
    in_progress: "bg-info-subtle text-info",
    high: "bg-warning-subtle text-warning",
    probation: "bg-warning-subtle text-warning",
    pending: "bg-warning-subtle text-warning",
    pending_self: "bg-warning-subtle text-warning",
    pending_manager: "bg-warning-subtle text-warning",
    half_day: "bg-warning-subtle text-warning",
    draft: "bg-secondary-subtle text-secondary",
    inactive: "bg-secondary-subtle text-secondary",
    closed: "bg-secondary-subtle text-secondary",
    cancelled: "bg-secondary-subtle text-secondary",
    urgent: "bg-danger-subtle text-danger",
    locked: "bg-danger-subtle text-danger",
    absent: "bg-danger-subtle text-danger",
    rejected: "bg-danger-subtle text-danger",
    terminated: "bg-danger-subtle text-danger",
    resigned: "bg-danger-subtle text-danger",
  };
  const cls = map[norm] || "bg-secondary-subtle text-secondary";
  return (
    <span className={`badge rounded-pill fw-semibold px-3 py-1 ${cls}`} style={{ fontSize: "0.72rem", letterSpacing: "0.02em" }}>
      {String(status || "—").replace(/_/g, " ").toUpperCase()}
    </span>
  );
}

export default function DataTable({
  columns,
  data = [],
  loading = false,
  emptyMessage = "No records found.",
  searchValue,
  onSearchChange,
  searchPlaceholder = "Search...",
  pagination,
  onPageChange,
  onPageSizeChange,
  exportFilename,
  toolbarExtras,
}) {
  const [localSearch, setLocalSearch] = useState("");
  const [sortKey, setSortKey] = useState(null);
  const [sortDir, setSortDir] = useState("asc");

  const effectiveSearch = searchValue !== undefined ? searchValue : localSearch;
  const handleSearch = (val) => {
    if (onSearchChange) onSearchChange(val);
    else setLocalSearch(val);
  };

  const processed = useMemo(() => {
    let list = Array.isArray(data) ? [...data] : [];
    if (searchValue === undefined && localSearch.trim()) {
      const q = localSearch.trim().toLowerCase();
      list = list.filter((row) =>
        columns.some((col) => {
          const val = col.accessor ? row[col.accessor] : "";
          return String(val ?? "").toLowerCase().includes(q);
        })
      );
    }
    if (sortKey) {
      list.sort((a, b) => {
        const av = a[sortKey] ?? "";
        const bv = b[sortKey] ?? "";
        if (av < bv) return sortDir === "asc" ? -1 : 1;
        if (av > bv) return sortDir === "asc" ? 1 : -1;
        return 0;
      });
    }
    return list;
  }, [data, columns, localSearch, searchValue, sortKey, sortDir]);

  const toggleSort = (key) => {
    if (!key) return;
    if (sortKey === key) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  };

  const handleExportCsv = () => {
    const exportCols = columns.filter((c) => c.accessor);
    const header = exportCols.map((c) => `"${c.header}"`).join(",");
    const rows = processed.map((row) =>
      exportCols
        .map((c) => {
          const raw = c.exportValue ? c.exportValue(row) : row[c.accessor] ?? "";
          return `"${String(raw).replace(/"/g, '""')}"`;
        })
        .join(",")
    );
    const blob = new Blob([[header, ...rows].join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = exportFilename || "export.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const totalPages = Math.max(1, pagination?.pages || 1);
  const currentPage = pagination?.page || 1;
  const pageNumbers = useMemo(() => {
    if (!pagination) return [];
    const pages = [];
    const start = Math.max(1, currentPage - 2);
    const end = Math.min(totalPages, currentPage + 2);
    for (let p = start; p <= end; p++) pages.push(p);
    return pages;
  }, [pagination, currentPage, totalPages]);

  return (
    <div className="hrms-card overflow-hidden">
      <div className="p-3 border-bottom d-flex flex-wrap align-items-center justify-content-between gap-2">
        <div className="input-group input-group-sm" style={{ maxWidth: 320 }}>
          <span className="input-group-text bg-transparent">
            <Search size={15} className="text-muted" />
          </span>
          <input
            type="text"
            className="form-control form-control-sm"
            placeholder={searchPlaceholder}
            value={effectiveSearch}
            onChange={(e) => handleSearch(e.target.value)}
          />
        </div>
        <div className="d-flex flex-wrap align-items-center gap-2">
          {toolbarExtras}
          {exportFilename && (
            <button type="button" className="btn btn-outline-secondary btn-sm d-flex align-items-center gap-1 px-3" onClick={handleExportCsv}>
              <Download size={14} /> Export CSV
            </button>
          )}
        </div>
      </div>

      <div className="table-responsive">
        <table className="table table-hover mb-0">
          <thead>
            <tr>
              {columns.map((col, idx) => (
                <th
                  key={idx}
                  className={col.align === "right" ? "text-end" : col.align === "center" ? "text-center" : ""}
                  style={{ cursor: col.accessor && col.sortable !== false ? "pointer" : "default", whiteSpace: "nowrap" }}
                  onClick={() => col.accessor && col.sortable !== false && toggleSort(col.accessor)}
                >
                  <span className="d-inline-flex align-items-center gap-1">
                    {col.header}
                    {sortKey === col.accessor && (sortDir === "asc" ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={columns.length} className="text-center py-5">
                  <div className="spinner-border spinner-border-sm text-primary me-2" role="status" />
                  <span className="text-muted fw-medium">Loading records...</span>
                </td>
              </tr>
            ) : processed.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="text-center py-5 text-muted">
                  <div className="d-inline-flex flex-column align-items-center gap-2">
                    <div className="hrms-icon-box hrms-pastel-lilac text-brand">
                      <Inbox size={18} />
                    </div>
                    <span className="small fw-medium">{emptyMessage}</span>
                  </div>
                </td>
              </tr>
            ) : (
              processed.map((row, rIdx) => (
                <tr key={row.id ?? rIdx}>
                  {columns.map((col, cIdx) => (
                    <td
                      key={cIdx}
                      className={col.align === "right" ? "text-end" : col.align === "center" ? "text-center" : ""}
                    >
                      {col.render ? col.render(row) : row[col.accessor] ?? "—"}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {pagination && (
        <div className="p-3 border-top d-flex flex-wrap align-items-center justify-content-between gap-2 small">
          <div className="d-flex align-items-center gap-2 text-muted">
            <span>
              Page <strong>{currentPage}</strong> of <strong>{totalPages}</strong> ({pagination.total} total)
            </span>
            {onPageSizeChange && (
              <select
                className="form-select form-select-sm"
                style={{ width: 80 }}
                value={pagination.per_page}
                onChange={(e) => onPageSizeChange(Number(e.target.value))}
                aria-label="Rows per page"
              >
                {[10, 20, 50, 100].map((sz) => (
                  <option key={sz} value={sz}>
                    {sz}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div className="d-flex align-items-center gap-1" role="navigation" aria-label="Pagination">
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary px-3"
              disabled={!pagination.has_prev}
              onClick={() => onPageChange && onPageChange(currentPage - 1)}
            >
              Previous
            </button>
            {pageNumbers.map((p) => (
              <button
                key={p}
                type="button"
                className={`btn btn-sm px-2 ${p === currentPage ? "btn-primary" : "btn-outline-secondary"}`}
                style={{ minWidth: 30 }}
                onClick={() => onPageChange && onPageChange(p)}
              >
                {p}
              </button>
            ))}
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary px-3"
              disabled={!pagination.has_next}
              onClick={() => onPageChange && onPageChange(currentPage + 1)}
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
