import React, { useEffect, useState } from "react";
import { Alert, FlatList, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import api, { extractError } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { Card, COLORS, PrimaryButton, StatusPill } from "../components/UI";

export function MyPayslipsScreen() {
  const [slips, setSlips] = useState([]);
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    api.get("/payslips")
      .then((res) => setSlips(res.data.items || []))
      .catch((err) => Alert.alert("Error", extractError(err)));
  }, []);

  if (selected) {
    return (
      <ScrollView style={styles.container} contentContainerStyle={{ padding: 16 }}>
        <Card>
          <Text style={styles.title}>{selected.payslip_number}</Text>
          <Text style={styles.sub}>Period: {String(selected.month).padStart(2, "0")}/{selected.year}</Text>
          <View style={styles.divider} />
          <Text style={styles.sub}>Gross Pay: ₹{selected.gross_pay}</Text>
          <Text style={styles.sub}>Deductions: ₹{selected.total_deductions}</Text>
          <Text style={{ fontSize: 18, fontWeight: "800", color: COLORS.success, marginTop: 6 }}>Net Pay: ₹{selected.net_pay}</Text>
          <PrimaryButton title="Back to Payslips" onPress={() => setSelected(null)} style={{ marginTop: 14 }} />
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
              <Text style={{ fontWeight: "800", color: COLORS.success }}>₹{item.net_pay}</Text>
            </View>
            <Text style={styles.sub}>Period: {String(item.month).padStart(2, "0")}/{item.year} • Tap to view breakdown</Text>
          </Card>
        </TouchableOpacity>
      )}
    />
  );
}

export function PerformanceFeedbackScreen() {
  const [goals, setGoals] = useState([]);
  const [reviews, setReviews] = useState([]);

  useEffect(() => {
    Promise.all([api.get("/performance/goals"), api.get("/performance/reviews")])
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

  const load = async () => {
    try {
      const { data } = await api.get("/notifications");
      setItems(data.items || []);
    } catch (err) {
      Alert.alert("Error", extractError(err));
    }
  };

  useEffect(() => {
    load();
  }, []);

  const markAll = async () => {
    await api.post("/notifications/read-all");
    load();
  };

  return (
    <View style={styles.container}>
      <View style={{ padding: 16, paddingBottom: 0 }}>
        <PrimaryButton title="Mark All as Read" onPress={markAll} />
      </View>
      <FlatList
        contentContainerStyle={{ padding: 16 }}
        data={items}
        keyExtractor={(n) => String(n.id)}
        renderItem={({ item }) => (
          <Card style={!item.is_read ? { borderColor: COLORS.primary, borderWidth: 1.5 } : undefined}>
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

  const load = async () => {
    const { data } = await api.get("/hr-requests");
    setItems(data.items || []);
  };

  useEffect(() => {
    load();
  }, []);

  const submit = async () => {
    if (!subject.trim() || !description.trim()) {
      Alert.alert("Validation", "Subject and description are required.");
      return;
    }
    try {
      await api.post("/hr-requests", { subject, description, category: "general" });
      setSubject("");
      setDescription("");
      Alert.alert("Sent", "HR request submitted.");
      load();
    } catch (err) {
      Alert.alert("Error", extractError(err));
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: 16 }}>
      <Card>
        <Text style={styles.title}>New HR Request</Text>
        <TextInput style={styles.input} value={subject} onChangeText={setSubject} placeholder="Subject (e.g., Address Update)" />
        <TextInput style={[styles.input, { height: 70 }]} multiline value={description} onChangeText={setDescription} placeholder="Describe your request..." />
        <PrimaryButton title="Submit HR Request" onPress={submit} />
      </Card>

      <Text style={[styles.title, { marginBottom: 8 }]}>My Requests</Text>
      {items.map((r) => (
        <Card key={r.id}>
          <View style={styles.rowBetween}>
            <Text style={styles.title}>{r.subject}</Text>
            <StatusPill status={r.status} />
          </View>
          <Text style={styles.sub}>{r.description}</Text>
        </Card>
      ))}
    </ScrollView>
  );
}

export function SettingsScreen() {
  const { user, logout } = useAuth();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");

  const changePwd = async () => {
    try {
      await api.post("/auth/change-password", { current_password: currentPassword, new_password: newPassword });
      Alert.alert("Updated", "Password changed successfully.");
      setCurrentPassword("");
      setNewPassword("");
    } catch (err) {
      Alert.alert("Error", extractError(err));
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
        <PrimaryButton title="Update Password" onPress={changePwd} />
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
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, padding: 10, backgroundColor: "#f8fafc", marginTop: 10, marginBottom: 10 },
});
