import React, { useCallback, useEffect, useState } from "react";
import { Alert, Image, Platform, RefreshControl, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import api, { extractError } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { Card, COLORS, PrimaryButton, SecondaryButton, StatusPill } from "../components/UI";

const PHONE_RE = /^\d{10}$/;

function formatISTTime(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleTimeString("en-IN", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  } catch {
    return iso.slice(11, 16);
  }
}

export function HomeDashboardScreen({ navigation }) {
  const { user, employee, company } = useAuth();
  const [todayAtt, setTodayAtt] = useState(null);
  const [balances, setBalances] = useState([]);
  const [unreadNotifs, setUnreadNotifs] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);

  const loadHome = useCallback(async () => {
    setRefreshing(true);
    try {
      const [aRes, bRes, nRes] = await Promise.all([
        api.get("/attendance/today"),
        api.get("/leave/balances"),
        api.get("/notifications?per_page=5"),
      ]);
      setTodayAtt(aRes.data.attendance);
      setBalances(bRes.data.items || []);
      setUnreadNotifs(nRes.data.unread_count || 0);
    } catch {
      // handled gracefully
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadHome();
  }, [loadHome]);

  const handleCheckIn = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await api.post("/attendance/check-in", { location: "Mobile App" });
      Alert.alert("Checked In", "Your attendance check-in has been recorded.");
      loadHome();
    } catch (err) {
      Alert.alert("Error", extractError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCheckOut = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await api.post("/attendance/check-out", {});
      Alert.alert("Checked Out", "Your check-out time has been recorded.");
      loadHome();
    } catch (err) {
      Alert.alert("Error", extractError(err));
    } finally {
      setBusy(false);
    }
  };

  const quickLinks = [
    { label: "My Profile", icon: "person-outline", route: "MyProfile" },
    { label: "Check-In / Out", icon: "time-outline", route: "CheckInOut" },
    { label: "Attendance History", icon: "calendar-outline", route: "AttendanceHistory" },
    { label: "Apply Leave", icon: "airplane-outline", route: "ApplyLeave" },
    { label: "Leave Balance", icon: "pie-chart-outline", route: "LeaveBalance" },
    { label: "Leave History", icon: "list-outline", route: "LeaveHistory" },
    { label: "Company Holidays", icon: "sunny-outline", route: "CompanyHolidays" },
    { label: "My Payslips", icon: "document-text-outline", route: "MyPayslips" },
    { label: "Performance", icon: "trophy-outline", route: "PerformanceFeedback" },
    { label: "HR Requests", icon: "help-buoy-outline", route: "HRRequests" },
    { label: "Notifications", icon: "notifications-outline", route: "Notifications", badge: unreadNotifs },
    { label: "Settings", icon: "settings-outline", route: "Settings" },
  ];

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ padding: 16 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={loadHome} />}
    >
      <Card style={{ backgroundColor: COLORS.secondary, borderColor: COLORS.secondary }}>
        <View style={styles.heroPill}>
          <Text style={styles.heroPillText}>EMPLOYEE PORTAL</Text>
        </View>
        <Text style={{ color: "#93C5FD", fontSize: 12 }}>{company?.name || "QoroLabs HRMS"}</Text>
        <Text style={{ color: "#FFFFFF", fontSize: 21, fontWeight: "800", marginTop: 4 }}>
          Hello, {employee?.first_name || employee?.full_name?.split(" ")[0] || user?.full_name?.split(" ")[0] || "Employee"}!
        </Text>
        <Text style={{ color: "#CBD5E1", fontSize: 13, marginTop: 2 }}>
          {employee?.employee_code ? `${employee.employee_code} • ` : ""}{employee?.designation_title || "Team Member"}
        </Text>
      </Card>

      <Card>
        <View style={styles.rowBetween}>
          <Text style={styles.sectionTitle}>Today's Attendance</Text>
          {todayAtt ? <StatusPill status={todayAtt.status} /> : <StatusPill status="not_checked_in" />}
        </View>
        <Text style={styles.mutedText}>
          {todayAtt?.check_in_time
            ? `In: ${formatISTTime(todayAtt.check_in_time)} IST ${todayAtt.check_out_time ? `• Out: ${formatISTTime(todayAtt.check_out_time)} IST (${todayAtt.work_hours}h)` : "• Active shift"}`
            : "Tap below to record today's check-in."}
        </Text>
        <View style={{ marginTop: 12 }}>
          {!todayAtt?.check_in_time ? (
            <PrimaryButton title={busy ? "Recording..." : "Check In Now"} color={COLORS.success} onPress={handleCheckIn} disabled={busy} />
          ) : !todayAtt?.check_out_time ? (
            <PrimaryButton title={busy ? "Recording..." : "Check Out Now"} color={COLORS.warning} onPress={handleCheckOut} disabled={busy} />
          ) : (
            <Text style={{ color: COLORS.success, fontWeight: "700", fontSize: 13 }}>Shift completed for today.</Text>
          )}
        </View>
      </Card>

      <Card>
        <Text style={styles.sectionTitle}>Leave Balance Snapshot</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
          {balances.slice(0, 3).map((b) => (
            <View key={b.id} style={styles.balChip}>
              <Text style={{ fontWeight: "700", fontSize: 16, color: COLORS.primary }}>{b.remaining_days}d</Text>
              <Text style={{ fontSize: 11, color: COLORS.muted }}>{b.leave_type_name}</Text>
            </View>
          ))}
        </View>
      </Card>

      <Text style={[styles.sectionTitle, { marginBottom: 8, marginTop: 4 }]}>Self-Service Modules</Text>
      <View style={styles.grid}>
        {quickLinks.map((item) => (
          <TouchableOpacity key={item.route} style={styles.tile} onPress={() => navigation.navigate(item.route)}>
            <View style={styles.tileIconWrap}>
              <Ionicons name={item.icon} size={20} color={COLORS.primary} />
            </View>
            <Text style={styles.tileLabel}>{item.label}</Text>
            {item.badge > 0 && (
              <View style={styles.badge}>
                <Text style={{ color: "#fff", fontSize: 10, fontWeight: "700" }}>{item.badge}</Text>
              </View>
            )}
          </TouchableOpacity>
        ))}
      </View>
    </ScrollView>
  );
}

export function MyProfileScreen() {
  const { employee, user, setEmployee, refreshSession } = useAuth();
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [avatarUri, setAvatarUri] = useState(null);
  const [form, setForm] = useState({
    phone: employee?.phone || "",
    address: employee?.address || "",
    city: employee?.city || "",
    emergency_contact_name: employee?.emergency_contact_name || "",
    emergency_contact_phone: employee?.emergency_contact_phone || "",
  });

  useEffect(() => {
    setForm({
      phone: employee?.phone || "",
      address: employee?.address || "",
      city: employee?.city || "",
      emergency_contact_name: employee?.emergency_contact_name || "",
      emergency_contact_phone: employee?.emergency_contact_phone || "",
    });
  }, [employee]);

  useEffect(() => {
    if (!employee?.id || !employee?.has_avatar) {
      setAvatarUri(null);
      return;
    }
    let active = true;
    api
      .get(`/employees/${employee.id}/avatar`, { responseType: "blob" })
      .then((res) => {
        if (!active || Platform.OS !== "web") return;
        const url = URL.createObjectURL(res.data);
        setAvatarUri(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [employee?.id, employee?.has_avatar]);

  const handleSave = async () => {
    if (!employee?.id || saving) return;
    const phone = (form.phone || "").trim();
    const emPhone = (form.emergency_contact_phone || "").trim();
    if (!PHONE_RE.test(phone)) {
      Alert.alert("Validation", "Phone number must be exactly 10 digits.");
      return;
    }
    if (emPhone && !PHONE_RE.test(emPhone)) {
      Alert.alert("Validation", "Emergency phone must be exactly 10 digits.");
      return;
    }
    setSaving(true);
    try {
      const { data } = await api.put(`/employees/${employee.id}`, {
        phone,
        address: (form.address || "").trim(),
        city: (form.city || "").trim(),
        emergency_contact_name: (form.emergency_contact_name || "").trim(),
        emergency_contact_phone: emPhone || null,
      });
      setEmployee(data.employee);
      setEditing(false);
      await refreshSession();
      Alert.alert("Updated", "Your profile details have been updated.");
    } catch (err) {
      Alert.alert("Error", extractError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveAvatar = async () => {
    if (!employee?.id || saving) return;
    setSaving(true);
    try {
      const { data } = await api.delete(`/employees/${employee.id}/avatar`);
      setEmployee(data.employee);
      setAvatarUri(null);
      Alert.alert("Removed", "Profile photo removed.");
    } catch (err) {
      Alert.alert("Error", extractError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleWebAvatarPick = async (event) => {
    const file = event.target?.files?.[0];
    if (!file || !employee?.id) return;
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append("avatar", file);
      const { data } = await api.post(`/employees/${employee.id}/avatar`, fd);
      setEmployee(data.employee);
      await refreshSession();
      Alert.alert("Updated", "Profile photo uploaded.");
    } catch (err) {
      Alert.alert("Upload Error", extractError(err));
    } finally {
      setSaving(false);
    }
  };

  const initials = `${employee?.first_name?.[0] || "E"}${employee?.last_name?.[0] || ""}`.toUpperCase();

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: 16 }}>
      <Card>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          {avatarUri ? (
            <Image source={{ uri: avatarUri }} style={{ width: 58, height: 58, borderRadius: 29 }} />
          ) : (
            <View style={{ width: 58, height: 58, borderRadius: 29, backgroundColor: COLORS.primary, alignItems: "center", justifyContent: "center" }}>
              <Text style={{ color: "#fff", fontSize: 20, fontWeight: "800" }}>{initials}</Text>
            </View>
          )}
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 19, fontWeight: "800", color: COLORS.text }}>{employee?.full_name || user?.full_name}</Text>
            <Text style={styles.mutedText}>{employee?.employee_code} • {employee?.designation_title || "Staff"}</Text>
          </View>
        </View>

        {Platform.OS === "web" && employee?.id && (
          <View style={{ flexDirection: "row", gap: 8, marginTop: 12, alignItems: "center" }}>
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleWebAvatarPick} disabled={saving} />
            {employee?.has_avatar && (
              <PrimaryButton title="Remove Photo" color={COLORS.danger} onPress={handleRemoveAvatar} disabled={saving} />
            )}
          </View>
        )}
      </Card>

      <Card>
        <View style={styles.rowBetween}>
          <Text style={styles.sectionTitle}>Personal & Contact Details</Text>
          <TouchableOpacity onPress={() => setEditing((v) => !v)}>
            <Text style={{ color: COLORS.primary, fontWeight: "700", fontSize: 13 }}>{editing ? "Cancel" : "Edit"}</Text>
          </TouchableOpacity>
        </View>

        {editing ? (
          <View style={{ marginTop: 8 }}>
            <Text style={styles.label}>Phone (10 digits) *</Text>
            <TextInput style={styles.input} keyboardType="number-pad" maxLength={10} value={form.phone} onChangeText={(v) => setForm({ ...form, phone: v })} />

            <Text style={styles.label}>Address</Text>
            <TextInput style={styles.input} value={form.address} onChangeText={(v) => setForm({ ...form, address: v })} />

            <Text style={styles.label}>City</Text>
            <TextInput style={styles.input} value={form.city} onChangeText={(v) => setForm({ ...form, city: v })} />

            <Text style={styles.label}>Emergency Contact Name</Text>
            <TextInput style={styles.input} value={form.emergency_contact_name} onChangeText={(v) => setForm({ ...form, emergency_contact_name: v })} />

            <Text style={styles.label}>Emergency Phone (10 digits)</Text>
            <TextInput style={styles.input} keyboardType="number-pad" maxLength={10} value={form.emergency_contact_phone} onChangeText={(v) => setForm({ ...form, emergency_contact_phone: v })} />

            <PrimaryButton title={saving ? "Saving..." : "Save Profile"} onPress={handleSave} disabled={saving} />
          </View>
        ) : (
          <>
            <InfoRow label="Email" value={employee?.email || user?.email} />
            <InfoRow label="Phone" value={employee?.phone || "—"} />
            <InfoRow label="City / Address" value={[employee?.city, employee?.address].filter(Boolean).join(", ") || "—"} />
            <InfoRow label="Emergency Contact" value={employee?.emergency_contact_name ? `${employee.emergency_contact_name} (${employee.emergency_contact_phone || ""})` : "—"} />
            <InfoRow label="Department" value={employee?.department_name || "—"} />
            <InfoRow label="Branch" value={employee?.branch_name || "—"} />
            <InfoRow label="Manager" value={employee?.reporting_manager_name || "—"} />
            <InfoRow label="Joining Date" value={employee?.joining_date || "—"} />
            <InfoRow label="Status" value={employee?.employment_status || "active"} />
          </>
        )}
      </Card>
    </ScrollView>
  );
}

function InfoRow({ label, value }) {
  return (
    <View style={styles.infoRow}>
      <Text style={{ color: COLORS.muted, fontSize: 13 }}>{label}</Text>
      <Text style={{ color: COLORS.text, fontSize: 13, fontWeight: "600", maxWidth: "60%", textAlign: "right" }}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 6 },
  sectionTitle: { fontSize: 15, fontWeight: "700", color: COLORS.text },
  mutedText: { fontSize: 13, color: COLORS.muted, marginTop: 2 },
  heroPill: { alignSelf: "flex-start", backgroundColor: COLORS.pillBg, borderRadius: 9999, paddingHorizontal: 10, paddingVertical: 3, marginBottom: 8 },
  heroPillText: { fontSize: 10, fontWeight: "800", letterSpacing: 0.8, color: COLORS.pillText },
  balChip: { flex: 1, minWidth: 90, backgroundColor: COLORS.skyBg, borderRadius: 12, padding: 10, borderWidth: 1, borderColor: COLORS.skyBorder },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" },
  tile: {
    width: "48.5%",
    backgroundColor: COLORS.card,
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    position: "relative",
    shadowColor: "#2B59FF",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 2,
  },
  tileIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.pillBg,
    alignItems: "center",
    justifyContent: "center",
  },
  tileLabel: { fontSize: 13, fontWeight: "600", color: COLORS.text, marginTop: 10 },
  badge: { position: "absolute", top: 10, right: 10, backgroundColor: COLORS.primary, borderRadius: 99, paddingHorizontal: 7, paddingVertical: 2 },
  infoRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  label: { fontSize: 12, fontWeight: "600", color: COLORS.text, marginBottom: 4, marginTop: 6 },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, padding: 10, backgroundColor: COLORS.inputBg, color: COLORS.text, marginBottom: 10 },
});
