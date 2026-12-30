import React, { useEffect, useState } from "react";
import { Alert, FlatList, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import api, { extractError } from "../services/api";
import { Card, COLORS, PrimaryButton, SecondaryButton, StatusPill } from "../components/UI";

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

export function MyAttendanceScreen({ navigation }) {
  const [today, setToday] = useState(null);
  const [recent, setRecent] = useState([]);

  const load = async () => {
    try {
      const [tRes, hRes] = await Promise.all([api.get("/attendance/today"), api.get("/attendance?per_page=10")]);
      setToday(tRes.data.attendance);
      setRecent(hRes.data.items || []);
    } catch (err) {
      Alert.alert("Error", extractError(err));
    }
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: 16 }}>
      <Card>
        <View style={styles.rowBetween}>
          <Text style={styles.title}>Today's Status</Text>
          <StatusPill status={today?.status || "pending"} />
        </View>
        <Text style={styles.sub}>
          {today?.check_in_time
            ? `Check-In: ${formatISTTime(today.check_in_time)} IST • Check-Out: ${today.check_out_time ? `${formatISTTime(today.check_out_time)} IST` : "Active"}`
            : "No attendance recorded today."}
        </Text>
        <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
          <PrimaryButton title="Check-In / Out" onPress={() => navigation.navigate("CheckInOut")} style={{ flex: 1 }} />
          <SecondaryButton title="Full History" onPress={() => navigation.navigate("AttendanceHistory")} style={{ flex: 1 }} />
        </View>
      </Card>

      <Text style={[styles.title, { marginBottom: 8 }]}>Recent Logs</Text>
      {recent.map((item) => (
        <Card key={item.id}>
          <View style={styles.rowBetween}>
            <Text style={{ fontWeight: "700", color: COLORS.text }}>{item.attendance_date}</Text>
            <StatusPill status={item.status} />
          </View>
          <Text style={styles.sub}>
            In: {formatISTTime(item.check_in_time)} • Out: {formatISTTime(item.check_out_time)} • {item.work_hours}h
          </Text>
        </Card>
      ))}
    </ScrollView>
  );
}

export function CheckInOutScreen() {
  const [today, setToday] = useState(null);
  const [note, setNote] = useState("");
  const [location, setLocation] = useState("Mobile App");
  const [submitting, setSubmitting] = useState(false);

  const loadToday = async () => {
    try {
      const { data } = await api.get("/attendance/today");
      setToday(data.attendance);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadToday();
  }, []);

  const checkIn = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await api.post("/attendance/check-in", { note: note.trim(), location: location.trim() || "Mobile App" });
      Alert.alert("Success", "Checked in successfully.");
      setNote("");
      loadToday();
    } catch (err) {
      Alert.alert("Check-In Failed", extractError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const checkOut = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await api.post("/attendance/check-out", { note: note.trim() });
      Alert.alert("Success", "Checked out successfully.");
      setNote("");
      loadToday();
    } catch (err) {
      Alert.alert("Check-Out Failed", extractError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: 16 }}>
      <Card>
        <Text style={styles.title}>Shift Punch</Text>
        <Text style={styles.sub}>
          {today?.check_in_time
            ? `Checked in at ${formatISTTime(today.check_in_time)} IST`
            : "Ready to start your shift."}
        </Text>
        <Text style={styles.label}>Work Location</Text>
        <TextInput style={styles.input} value={location} onChangeText={setLocation} />
        <Text style={styles.label}>Shift Note (Optional)</Text>
        <TextInput style={styles.input} value={note} onChangeText={setNote} placeholder="e.g., Working from HQ" />

        {!today?.check_in_time ? (
          <PrimaryButton title={submitting ? "Checking In..." : "Confirm Check In"} color={COLORS.success} onPress={checkIn} disabled={submitting} />
        ) : !today?.check_out_time ? (
          <PrimaryButton title={submitting ? "Checking Out..." : "Confirm Check Out"} color={COLORS.warning} onPress={checkOut} disabled={submitting} />
        ) : (
          <Text style={{ color: COLORS.success, fontWeight: "700" }}>
            Completed today's shift ({today.work_hours} hours).
          </Text>
        )}
      </Card>
    </ScrollView>
  );
}

export function AttendanceHistoryScreen() {
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState(null);

  const loadPage = async (p = 1) => {
    try {
      const res = await api.get(`/attendance?page=${p}&per_page=20`);
      setItems(res.data.items || []);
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
      data={items}
      keyExtractor={(item) => String(item.id)}
      ListEmptyComponent={<Text style={styles.sub}>No attendance history available.</Text>}
      renderItem={({ item }) => (
        <Card>
          <View style={styles.rowBetween}>
            <Text style={{ fontWeight: "700", color: COLORS.text }}>{item.attendance_date}</Text>
            <StatusPill status={item.status} />
          </View>
          <Text style={styles.sub}>
            In: {formatISTTime(item.check_in_time)} • Out: {formatISTTime(item.check_out_time)} • Worked: {item.work_hours}h
          </Text>
          {item.late_minutes > 0 && (
            <Text style={{ color: COLORS.warning, fontSize: 12, marginTop: 4 }}>Late by {item.late_minutes} min</Text>
          )}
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

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 6 },
  title: { fontSize: 16, fontWeight: "700", color: COLORS.text },
  sub: { fontSize: 13, color: COLORS.muted, marginTop: 2 },
  label: { fontSize: 12, fontWeight: "600", color: COLORS.text, marginTop: 12, marginBottom: 6 },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, padding: 10, backgroundColor: COLORS.inputBg, color: COLORS.text, marginBottom: 10 },
});
