import React, { useEffect, useState } from "react";
import { Alert, FlatList, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import api, { extractError } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { Card, COLORS, PrimaryButton, SecondaryButton, StatusPill } from "../components/UI";

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export function MyPayslipsScreen() {
  const [slips, setSlips] = useState([]);
  const [selected, setSelected] = useState(null);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState(null);

  useEffect(() => {
    api.get(`/payslips?page=${page}&per_page=20`)
      .then((res) => {
        setSlips(res.data.items || []);
        setPagination(res.data.pagination || null);
      })
      .catch((err) => Alert.alert("Error", extractError(err)));
  }, [page]);

  if (selected) {
    const earnings = selected.snapshot_data?.earnings || [];
    const deductions = selected.snapshot_data?.deductions || [];
    return (
      <ScrollView style={styles.container} contentContainerStyle={{ padding: 16 }}>
        <Card>
          <Text style={styles.title}>{selected.payslip_number}</Text>
          <Text style={styles.sub}>Period: {MONTH_NAMES[(selected.month || 1) - 1]} {selected.year}</Text>
          <View style={styles.divider} />
          <Text style={{ fontWeight: "700", color: COLORS.success, marginBottom: 4 }}>Earnings</Text>
          {earnings.map((e, idx) => (
            <View key={idx} style={styles.rowBetween}>
              <Text style={styles.sub}>{e.name}</Text>
              <Text style={styles.sub}>₹{Number(e.amount || 0).toLocaleString("en-IN")}</Text>
            </View>
          ))}
          <View style={styles.divider} />
          <Text style={{ fontWeight: "700", color: COLORS.danger, marginBottom: 4 }}>Deductions</Text>
          {deductions.length === 0 ? (
            <Text style={styles.sub}>No deductions</Text>
          ) : (
            deductions.map((d, idx) => (
              <View key={idx} style={styles.rowBetween}>
                <Text style={styles.sub}>{d.name}</Text>
                <Text style={styles.sub}>₹{Number(d.amount || 0).toLocaleString("en-IN")}</Text>
              </View>
            ))
          )}
          <View style={styles.divider} />
          <Text style={styles.sub}>Gross Pay: ₹{Number(selected.gross_pay || 0).toLocaleString("en-IN")}</Text>
          <Text style={styles.sub}>Total Deductions: ₹{Number(selected.total_deductions || 0).toLocaleString("en-IN")}</Text>
          <View style={styles.netBox}>
            <Text style={{ fontSize: 13, fontWeight: "700", color: COLORS.muted }}>Net Salary Payable</Text>
            <Text style={{ fontSize: 20, fontWeight: "800", color: COLORS.success, marginTop: 2 }}>
              ₹{Number(selected.net_pay || 0).toLocaleString("en-IN")}
            </Text>
          </View>
          <SecondaryButton title="Back to Payslips" onPress={() => setSelected(null)} style={{ marginTop: 14 }} />
        </Card>
      </ScrollView>
    );
  }

  return (
    <FlatList
      style={styles.container}
      contentContainerStyle={{ padding: 16 }}
      data={slips}
      keyExtractor={(s) => String(s.id)}
      ListEmptyComponent={<Text style={styles.sub}>No payslips published yet.</Text>}
      renderItem={({ item }) => (
        <TouchableOpacity onPress={() => setSelected(item)}>
          <Card>
            <View style={styles.rowBetween}>
              <Text style={styles.title}>{item.payslip_number}</Text>
              <Text style={{ fontWeight: "800", color: COLORS.success }}>₹{Number(item.net_pay || 0).toLocaleString("en-IN")}</Text>
            </View>
            <Text style={styles.sub}>
              Period: {MONTH_NAMES[(item.month || 1) - 1]} {item.year} • Tap to view breakdown
            </Text>
          </Card>
        </TouchableOpacity>
      )}
      ListFooterComponent={
        pagination && pagination.pages > 1 ? (
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 8 }}>
            <SecondaryButton title="Previous" disabled={!pagination.has_prev} onPress={() => setPage((p) => Math.max(1, p - 1))} />
            <Text style={{ fontSize: 12, color: COLORS.muted }}>Page {pagination.page} / {pagination.pages}</Text>
            <PrimaryButton title="Next" disabled={!pagination.has_next} onPress={() => setPage((p) => p + 1)} />
          </View>
        ) : null
      }
    />
  );
}

export function PerformanceFeedbackScreen() {
  const [goals, setGoals] = useState([]);
  const [reviews, setReviews] = useState([]);

  useEffect(() => {
    Promise.all([api.get("/performance/goals?per_page=50"), api.get("/performance/reviews?per_page=50")])
      .then(([gRes, rRes]) => {
        setGoals(gRes.data.items || []);
        setReviews(rRes.data.items || []);
      })
      .catch((err) => Alert.alert("Error", extractError(err)));
  }, []);

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: 16 }}>
      <Text style={[styles.title, { marginBottom: 8 }]}>Performance Reviews</Text>
      {reviews.map((r) => (
        <Card key={r.id}>
          <View style={styles.rowBetween}>
            <Text style={styles.title}>{r.cycle_name}</Text>
            <StatusPill status={r.status} />
          </View>
          <Text style={styles.sub}>Final Rating: {r.final_rating ?? "Pending"} / 5</Text>
          {r.manager_assessment ? <Text style={{ marginTop: 6, fontSize: 13 }}>{r.manager_assessment}</Text> : null}
        </Card>
      ))}

      <Text style={[styles.title, { marginBottom: 8, marginTop: 8 }]}>My Goals & KPIs</Text>
      {goals.map((g) => (
        <Card key={g.id}>
          <View style={styles.rowBetween}>
            <Text style={styles.title}>{g.title}</Text>
            <Text style={{ fontWeight: "700", color: COLORS.primary }}>{g.progress_percent}%</Text>
          </View>
          <Text style={styles.sub}>{g.kpi_metric} • Target: {g.target_value}</Text>
        </Card>
      ))}
    </ScrollView>
  );
}

export function NotificationsScreen() {
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const { data } = await api.get("/notifications?per_page=50");
      setItems(data.items || []);
    } catch (err) {
      Alert.alert("Error", extractError(err));
    }
  };

  useEffect(() => {
    load();
  }, []);

  const markAll = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await api.post("/notifications/read-all");
      load();
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={{ padding: 16, paddingBottom: 0 }}>
        <PrimaryButton title={busy ? "Updating..." : "Mark All as Read"} onPress={markAll} disabled={busy} />
      </View>
      <FlatList
        contentContainerStyle={{ padding: 16 }}
        data={items}
        keyExtractor={(n) => String(n.id)}
        ListEmptyComponent={<Text style={styles.sub}>No notifications yet.</Text>}
        renderItem={({ item }) => (
          <Card style={!item.is_read ? { borderColor: COLORS.primary, borderWidth: 1.5, backgroundColor: COLORS.skyBg } : undefined}>
            <Text style={styles.title}>{item.title}</Text>
            <Text style={styles.sub}>{item.message}</Text>
          </Card>
        )}
      />
    </View>
  );
}

export function HRRequestsScreen() {
  const [items, setItems] = useState([]);
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState(null);

  const load = async (p = 1) => {
    try {
      const { data } = await api.get(`/hr-requests?page=${p}&per_page=20`);
      setItems(data.items || []);
      setPagination(data.pagination || null);
    } catch (err) {
      Alert.alert("Error", extractError(err));
    }
  };

  useEffect(() => {
    load(page);
  }, [page]);

  const submit = async () => {
    if (submitting) return;
    const cleanSub = subject.trim();
    const cleanDesc = description.trim();
    if (cleanSub.length < 2 || cleanDesc.length < 2) {
      Alert.alert("Validation", "Subject and description cannot be blank or spaces only.");
      return;
    }
    setSubmitting(true);
    try {
      await api.post("/hr-requests", { subject: cleanSub, description: cleanDesc, category: "general" });
      setSubject("");
      setDescription("");
      Alert.alert("Sent", "HR request submitted.");
      load(1);
      setPage(1);
    } catch (err) {
      Alert.alert("Error", extractError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: 16 }}>
      <Card>
        <Text style={styles.title}>New HR Request</Text>
        <TextInput style={styles.input} value={subject} onChangeText={setSubject} placeholder="Subject (e.g., Address Update)" />
        <TextInput style={[styles.input, { height: 70 }]} multiline value={description} onChangeText={setDescription} placeholder="Describe your request..." />
        <PrimaryButton title={submitting ? "Submitting..." : "Submit HR Request"} onPress={submit} disabled={submitting} />
      </Card>

      <Text style={[styles.title, { marginBottom: 8 }]}>My Requests</Text>
      {items.map((r) => (
        <Card key={r.id}>
          <View style={styles.rowBetween}>
            <Text style={styles.title}>{r.subject}</Text>
            <StatusPill status={r.status} />
          </View>
          <Text style={[styles.sub, { lineHeight: 19 }]}>{r.description}</Text>
        </Card>
      ))}
      {pagination && pagination.pages > 1 && (
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 8 }}>
          <PrimaryButton title="Previous" disabled={!pagination.has_prev} onPress={() => setPage((p) => Math.max(1, p - 1))} color="#475569" />
          <Text style={{ fontSize: 12, color: COLORS.muted }}>Page {pagination.page} / {pagination.pages}</Text>
          <PrimaryButton title="Next" disabled={!pagination.has_next} onPress={() => setPage((p) => p + 1)} />
        </View>
      )}
    </ScrollView>
  );
}

export function SettingsScreen() {
  const { user, logout } = useAuth();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const changePwd = async () => {
    if (submitting) return;
    if (!currentPassword || !newPassword.trim() || newPassword.length < 8) {
      Alert.alert("Validation", "Enter your current password and a new password (min 8 chars).");
      return;
    }
    setSubmitting(true);
    try {
      await api.post("/auth/change-password", { current_password: currentPassword, new_password: newPassword });
      Alert.alert("Updated", "Password changed successfully.");
      setCurrentPassword("");
      setNewPassword("");
    } catch (err) {
      Alert.alert("Error", extractError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: 16 }}>
      <Card>
        <Text style={styles.title}>Account Preferences</Text>
        <Text style={styles.sub}>Signed in as {user?.email}</Text>
      </Card>

      <Card>
        <Text style={styles.title}>Change Password</Text>
        <TextInput style={styles.input} secureTextEntry value={currentPassword} onChangeText={setCurrentPassword} placeholder="Current password" />
        <TextInput style={styles.input} secureTextEntry value={newPassword} onChangeText={setNewPassword} placeholder="New password (min 8 chars)" />
        <PrimaryButton title={submitting ? "Updating..." : "Update Password"} onPress={changePwd} disabled={submitting} />
      </Card>

      <PrimaryButton title="Logout" color={COLORS.danger} onPress={logout} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 6 },
  title: { fontSize: 15, fontWeight: "700", color: COLORS.text },
  sub: { fontSize: 13, color: COLORS.muted, marginTop: 2 },
  divider: { height: 1, backgroundColor: COLORS.border, marginVertical: 10 },
  netBox: { marginTop: 10, padding: 12, borderRadius: 12, backgroundColor: COLORS.mintBg, borderWidth: 1, borderColor: COLORS.mintBorder },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, padding: 10, backgroundColor: COLORS.inputBg, color: COLORS.text, marginTop: 10, marginBottom: 10 },
});
