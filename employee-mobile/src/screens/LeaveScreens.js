import React, { useEffect, useState } from "react";
import { Alert, FlatList, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View } from "react-native";
import api, { extractError } from "../services/api";
import { Card, COLORS, PrimaryButton, StatusPill } from "../components/UI";

export function ApplyLeaveScreen({ navigation }) {
  const [types, setTypes] = useState([]);
  const [leaveTypeId, setLeaveTypeId] = useState(null);
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(new Date().toISOString().slice(0, 10));
  const [isHalfDay, setIsHalfDay] = useState(false);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    api.get("/leave/types").then((res) => {
      const list = res.data.items || [];
      setTypes(list);
      if (list.length) setLeaveTypeId(list[0].id);
    });
  }, []);

  const submitLeave = async () => {
    if (!leaveTypeId || !reason.trim()) {
      Alert.alert("Validation", "Please select a leave type and enter a reason.");
      return;
    }
    setSubmitting(true);
    try {
      await api.post("/leave/requests", {
        leave_type_id: leaveTypeId,
        start_date: startDate,
        end_date: endDate,
        is_half_day: isHalfDay,
        reason: reason.trim(),
      });
      Alert.alert("Submitted", "Your leave request has been submitted.");
      navigation.navigate("LeaveHistory");
    } catch (err) {
      Alert.alert("Error", extractError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: 16 }}>
      <Card>
        <Text style={styles.title}>Select Leave Type</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10, marginBottom: 12 }}>
          {types.map((t) => (
            <TouchableOpacity
              key={t.id}
              onPress={() => setLeaveTypeId(t.id)}
              style={[styles.chip, leaveTypeId === t.id && { backgroundColor: COLORS.primary, borderColor: COLORS.primary }]}
            >
              <Text style={{ color: leaveTypeId === t.id ? "#fff" : COLORS.text, fontSize: 12, fontWeight: "700" }}>{t.name}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.label}>Start Date (YYYY-MM-DD)</Text>
        <TextInput style={styles.input} value={startDate} onChangeText={setStartDate} />

        <Text style={styles.label}>End Date (YYYY-MM-DD)</Text>
        <TextInput style={styles.input} value={endDate} onChangeText={setEndDate} />

        <View style={styles.rowBetween}>
          <Text style={styles.label}>Half-Day Leave</Text>
          <Switch value={isHalfDay} onValueChange={setIsHalfDay} />
        </View>

        <Text style={styles.label}>Reason</Text>
        <TextInput style={[styles.input, { height: 80 }]} multiline value={reason} onChangeText={setReason} placeholder="Enter reason for leave..." />

        <PrimaryButton title={submitting ? "Submitting..." : "Submit Leave Request"} onPress={submitLeave} disabled={submitting} />
      </Card>
    </ScrollView>
  );
}

export function LeaveBalanceScreen() {
  const [balances, setBalances] = useState([]);

  useEffect(() => {
    api.get("/leave/balances")
      .then((res) => setBalances(res.data.items || []))
      .catch((err) => Alert.alert("Error", extractError(err)));
  }, []);

  return (
    <FlatList
      style={styles.container}
      contentContainerStyle={{ padding: 16 }}
      data={balances}
      keyExtractor={(b) => String(b.id)}
      renderItem={({ item }) => (
        <Card>
          <View style={styles.rowBetween}>
            <Text style={styles.title}>{item.leave_type_name}</Text>
            <Text style={{ color: COLORS.primary, fontWeight: "800", fontSize: 18 }}>{item.remaining_days}d left</Text>
          </View>
          <Text style={styles.sub}>
            Allowance: {item.total_allowance}d • Used: {item.used_days}d • Pending: {item.pending_days}d
          </Text>
        </Card>
      )}
    />
  );
}

export function LeaveHistoryScreen() {
  const [requests, setRequests] = useState([]);

  useEffect(() => {
    api.get("/leave/requests?per_page=50")
      .then((res) => setRequests(res.data.items || []))
      .catch((err) => Alert.alert("Error", extractError(err)));
  }, []);

  return (
    <FlatList
      style={styles.container}
      contentContainerStyle={{ padding: 16 }}
      data={requests}
      keyExtractor={(r) => String(r.id)}
      ListEmptyComponent={<Text style={styles.sub}>No leave requests found.</Text>}
      renderItem={({ item }) => (
        <Card>
          <View style={styles.rowBetween}>
            <Text style={styles.title}>{item.leave_type_name} ({item.total_days}d)</Text>
            <StatusPill status={item.status} />
          </View>
          <Text style={styles.sub}>{item.start_date} to {item.end_date}</Text>
          <Text style={{ color: COLORS.text, fontSize: 13, marginTop: 4 }}>{item.reason}</Text>
        </Card>
      )}
    />
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 6 },
  title: { fontSize: 15, fontWeight: "700", color: COLORS.text },
  sub: { fontSize: 13, color: COLORS.muted },
  label: { fontSize: 12, fontWeight: "600", color: COLORS.text, marginTop: 8, marginBottom: 4 },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, padding: 10, backgroundColor: "#f8fafc", marginBottom: 10 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 99, borderWidth: 1, borderColor: COLORS.border, backgroundColor: "#f8fafc" },
});
