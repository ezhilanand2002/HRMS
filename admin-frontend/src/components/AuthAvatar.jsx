import React, { useEffect, useState } from "react";
import api from "../services/api";

export default function AuthAvatar({ employeeId, avatarUrl, firstName = "", lastName = "", size = 64, className = "" }) {
  const [src, setSrc] = useState(null);

  useEffect(() => {
    let active = true;
    let objectUrl = null;
    if (!employeeId || !avatarUrl) {
      setSrc(null);
      return;
    }
    const endpoint = avatarUrl.startsWith("/api/") ? avatarUrl.slice(4) : avatarUrl;
    api
      .get(endpoint, { responseType: "blob" })
      .then((res) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(res.data);
        setSrc(objectUrl);
      })
      .catch(() => {
        if (active) setSrc(null);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [employeeId, avatarUrl]);

  const initials = `${(firstName || "E")[0] || ""}${(lastName || "")[0] || ""}`.toUpperCase();

  return (
    <div
      className={`hrms-avatar-circle ${className}`}
      style={{ width: size, height: size, fontSize: Math.max(13, Math.round(size * 0.34)) }}
    >
      {src ? (
        <img src={src} alt={`${firstName} ${lastName}`.trim()} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      ) : (
        initials
      )}
    </div>
  );
}
