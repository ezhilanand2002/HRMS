import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

export const COLORS = {
  bg: "#f4f6fa",
  card: "#ffffff",
  primary: "#ff4757",
  secondary: "#0f2c3f",
  success: "#10b981",
  warning: "#f59e0b",
  danger: "#ef4444",
  text: "#101828",
  muted: "#667085",
  border: "#e4e7ec",
};

export function Card({ children, style }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function StatusPill({ status }) {
  const norm = String(status || "").toLowerCase();
  const bg =
    ["approved", "present", "paid", "finalized", "active", "resolved", "completed"].includes(norm)
      ? "#dcfce7"
      : ["pending", "pending_self", "pending_manager", "open"].includes(norm)
      ? "#fef3c7"
      : ["rejected", "absent"].includes(norm)
      ? "#fee2e2"
      : "#e2e8f0";
  const fg =
    ["approved", "present", "paid", "finalized", "active", "resolved", "completed"].includes(norm)
      ? "#15803d"
      : ["pending", "pending_self", "pending_manager", "open"].includes(norm)
      ? "#b45309"
      : ["rejected", "absent"].includes(norm)
      ? "#b91c1c"
      : "#475569";

  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      <Text style={{ color: fg, fontSize: 11, fontWeight: "700" }}>{String(status || "").replace(/_/g, " ").toUpperCase()}</Text>
    </View>
  );
}

export function PrimaryButton({ title, onPress, disabled, color = COLORS.primary, style }) {
  return (
    <TouchableOpacity
      style={[styles.btn, { backgroundColor: disabled ? "#94a3b8" : color }, style]}
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.8}
    >
      <Text style={styles.btnText}>{title}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 12,
  },
  pill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 99,
    alignSelf: "flex-start",
  },
  btn: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  btnText: {
    color: "#ffffff",
    fontWeight: "700",
    fontSize: 14,
  },
});
