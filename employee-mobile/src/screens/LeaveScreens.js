import React, { useEffect, useState } from "react";
import { Alert, FlatList, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View } from "react-native";
import api, { extractError } from "../services/api";
import { Card, COLORS, PrimaryButton, SecondaryButton, StatusPill } from "../components/UI";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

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
    if (submitting) return;
    const sDate = startDate.trim();
    const eDate = endDate.trim();
    if (!leaveTypeId || !ISO_DATE_RE.test(sDate) || !ISO_DATE_RE.test(eDate)) {
      Alert.alert("Validation", "Select a leave type and enter valid dates (YYYY-MM-DD).");
      return;
    }
    if (eDate < sDate) {
      Alert.alert("Validation", "End date cannot be earlier than start date.");
      return;
    }
    setSubmitting(true);
    try {
      await api.post("/leave/requests", {
        leave_type_id: leaveTypeId,
        start_date: sDate,
        end_date: eDate,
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

        <Text style={styles.label}>Start Date (YYYY-MM-DD) *</Text>
        <TextInput style={styles.input} value={startDate} onChangeText={setStartDate} />

        <Text style={styles.label}>End Date (YYYY-MM-DD) *</Text>
        <TextInput style={styles.input} value={endDate} onChangeText={setEndDate} />

        <View style={styles.rowBetween}>
          <Text style={styles.label}>Half-Day Leave (Optional)</Text>
          <Switch value={isHalfDay} onValueChange={setIsHalfDay} />
        </View>

        <Text style={styles.label}>Reason (Optional)</Text>
        <TextInput style={[styles.input, { height: 80 }]} multiline value={reason} onChangeText={setReason} placeholder="Optional note for your manager..." />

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
      ListEmptyComponent={<Text style={styles.sub}>No leave balances allocated yet.</Text>}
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
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState(null);

  const loadPage = async (p = 1) => {
    try {
      const res = await api.get(`/leave/requests?page=${p}&per_page=20`);
      setRequests(res.data.items || []);
      setPagination(res.data.pagination || null);
    } catch (err) {
      Alert.alert("Error", extractError(err));
    }
  };

  useEffect(() => {
    loadPage(page);
  }, [page]);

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
          {item.reason ? <Text style={{ color: COLORS.text, fontSize: 13, marginTop: 4 }}>{item.reason}</Text> : null}
        </Card>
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

export function CompanyHolidaysScreen() {
  const nowYear = new Date().getFullYear();
  const [year, setYear] = useState(nowYear);
  const [holidays, setHolidays] = useState([]);

  useEffect(() => {
    api.get(`/settings/holidays?year=${year}`)
      .then((res) => setHolidays(res.data.items || []))
      .catch((err) => Alert.alert("Error", extractError(err)));
  }, [year]);

  return (
    <View style={styles.container}>
      <View style={{ flexDirection: "row", gap: 8, padding: 16, paddingBottom: 0 }}>
        {[nowYear - 1, nowYear, nowYear + 1].map((y) => (
          <TouchableOpacity
            key={y}
            onPress={() => setYear(y)}
            style={[styles.chip, year === y && { backgroundColor: COLORS.primary, borderColor: COLORS.primary }]}
          >
            <Text style={{ color: year === y ? "#fff" : COLORS.text, fontWeight: "700", fontSize: 12 }}>{y}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <FlatList
        contentContainerStyle={{ padding: 16 }}
        data={holidays}
        keyExtractor={(h) => String(h.id)}
        ListEmptyComponent={<Text style={styles.sub}>No holidays scheduled for {year}.</Text>}
        renderItem={({ item }) => (
          <Card>
            <View style={styles.rowBetween}>
              <Text style={styles.title}>{item.name}</Text>
              <StatusPill status={item.holiday_type || "public"} />
            </View>
            <Text style={styles.sub}>{item.holiday_date}</Text>
          </Card>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 6 },
  title: { fontSize: 15, fontWeight: "700", color: COLORS.text },
  sub: { fontSize: 13, color: COLORS.muted },
  label: { fontSize: 12, fontWeight: "600", color: COLORS.text, marginTop: 8, marginBottom: 4 },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, padding: 10, backgroundColor: COLORS.inputBg, color: COLORS.text, marginBottom: 10 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 9999, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.card },
});
