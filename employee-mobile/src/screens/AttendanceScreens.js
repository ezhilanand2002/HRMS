import React, { useEffect, useState } from "react";
import { Alert, FlatList, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import api, { extractError } from "../services/api";
import { Card, COLORS, PrimaryButton, StatusPill } from "../components/UI";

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
            ? `Check-In: ${today.check_in_time.slice(11, 16)} • Check-Out: ${today.check_out_time ? today.check_out_time.slice(11, 16) : "Active"}`
            : "No attendance recorded today."}
        </Text>
        <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
          <PrimaryButton title="Check-In / Out" onPress={() => navigation.navigate("CheckInOut")} style={{ flex: 1 }} />
          <PrimaryButton title="Full History" color="#475569" onPress={() => navigation.navigate("AttendanceHistory")} style={{ flex: 1 }} />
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
            In: {item.check_in_time?.slice(11, 16) || "—"} • Out: {item.check_out_time?.slice(11, 16) || "—"} • {item.work_hours}h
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
    try {
      await api.post("/attendance/check-in", { note, location });
      Alert.alert("Success", "Checked in successfully.");
      setNote("");
      loadToday();
    } catch (err) {
      Alert.alert("Check-In Failed", extractError(err));
    }
  };

  const checkOut = async () => {
    try {
      await api.post("/attendance/check-out", { note });
      Alert.alert("Success", "Checked out successfully.");
      setNote("");
      loadToday();
    } catch (err) {
      Alert.alert("Check-Out Failed", extractError(err));
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: 16 }}>
      <Card>
        <Text style={styles.title}>Shift Punch</Text>
        <Text style={styles.sub}>
          {today?.check_in_time
            ? `Checked in at ${today.check_in_time.slice(11, 16)}`
            : "Ready to start your shift."}
        </Text>
        <Text style={styles.label}>Work Location</Text>
        <TextInput style={styles.input} value={location} onChangeText={setLocation} />
        <Text style={styles.label}>Shift Note (Optional)</Text>
        <TextInput style={styles.input} value={note} onChangeText={setNote} placeholder="e.g., Working from HQ" />

        {!today?.check_in_time ? (
          <PrimaryButton title="Confirm Check In" color={COLORS.success} onPress={checkIn} />
        ) : !today?.check_out_time ? (
          <PrimaryButton title="Confirm Check Out" color={COLORS.warning} onPress={checkOut} />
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

  useEffect(() => {
    api.get("/attendance?per_page=50")
      .then((res) => setItems(res.data.items || []))
      .catch((err) => Alert.alert("Error", extractError(err)));
  }, []);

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
            In: {item.check_in_time?.slice(11, 16) || "—"} • Out: {item.check_out_time?.slice(11, 16) || "—"} • Worked: {item.work_hours}h
          </Text>
          {item.late_minutes > 0 && (
            <Text style={{ color: COLORS.warning, fontSize: 12, marginTop: 4 }}>Late by {item.late_minutes} min</Text>
          )}
        </Card>
      )}
    />
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 6 },
  title: { fontSize: 16, fontWeight: "700", color: COLORS.text },
  sub: { fontSize: 13, color: COLORS.muted, marginTop: 2 },
  label: { fontSize: 12, fontWeight: "600", color: COLORS.text, marginTop: 12, marginBottom: 6 },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, padding: 10, backgroundColor: "#f8fafc", marginBottom: 10 },
});
