import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

export const COLORS = {
  bg: "#F8FBFF",
  bgSoft: "#E4EEFF",
  card: "#FFFFFF",
  primary: "#2B59FF",
  primaryLight: "#3B82F6",
  secondary: "#0F172A",
  pillBg: "#E6ECFF",
  pillText: "#1E3A8A",
  mintBg: "#EEFAF5",
  mintBorder: "#CBEFE0",
  skyBg: "#EEF6FF",
  skyBorder: "#D2E4FF",
  success: "#059669",
  warning: "#D97706",
  danger: "#DC2626",
  text: "#0F172A",
  muted: "#475569",
  border: "#E2ECFF",
  secondaryBorder: "#E2E8F0",
  inputBg: "#F8FBFF",
};

export function Card({ children, style }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function StatusPill({ status }) {
  const norm = String(status || "").toLowerCase();
  const bg =
    ["approved", "present", "paid", "finalized", "active", "resolved", "completed"].includes(norm)
      ? "#DCFCE7"
      : ["pending", "pending_self", "pending_manager"].includes(norm)
      ? "#FEF3C7"
      : ["rejected", "absent"].includes(norm)
      ? "#FEE2E2"
      : COLORS.pillBg;
  const fg =
    ["approved", "present", "paid", "finalized", "active", "resolved", "completed"].includes(norm)
      ? "#15803D"
      : ["pending", "pending_self", "pending_manager"].includes(norm)
      ? "#B45309"
      : ["rejected", "absent"].includes(norm)
      ? "#B91C1C"
      : COLORS.pillText;

  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      <Text style={{ color: fg, fontSize: 11, fontWeight: "700" }}>{String(status || "").replace(/_/g, " ").toUpperCase()}</Text>
    </View>
  );
}

export function PrimaryButton({ title, onPress, disabled, color = COLORS.primary, style }) {
  return (
    <TouchableOpacity
      style={[styles.btn, { backgroundColor: disabled ? "#94A3B8" : color }, style]}
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.84}
    >
      <Text style={styles.btnText}>{title}</Text>
    </TouchableOpacity>
  );
}

export function SecondaryButton({ title, onPress, disabled, style }) {
  return (
    <TouchableOpacity
      style={[styles.secondaryBtn, disabled && { opacity: 0.55 }, style]}
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.84}
    >
      <Text style={styles.secondaryBtnText}>{title}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 16,
    padding: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 12,
    shadowColor: "#2B59FF",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 3,
  },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 9999,
    alignSelf: "flex-start",
  },
  btn: {
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 9999,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#2B59FF",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 10,
    elevation: 2,
  },
  btnText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 14,
  },
  secondaryBtn: {
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 9999,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: COLORS.secondaryBorder,
  },
  secondaryBtnText: {
    color: COLORS.text,
    fontWeight: "700",
    fontSize: 14,
  },
});
