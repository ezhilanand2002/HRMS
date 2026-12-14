import React, { useState } from "react";
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, View } from "react-native";
import { COLORS, PrimaryButton } from "../components/UI";
import { useAuth } from "../context/AuthContext";
import { extractError } from "../services/api";

export function SplashScreen() {
  return (
    <View style={styles.splash}>
      <View style={styles.logoBadge}>
        <Text style={styles.logoText}>Q</Text>
      </View>
      <Text style={styles.splashTitle}>QoroLabs HRMS</Text>
      <Text style={styles.splashSub}>Employee Self-Service</Text>
      <ActivityIndicator size="large" color="#ffffff" style={{ marginTop: 24 }} />
    </View>
  );
}

export function LoginScreen() {
  const { login } = useAuth();
  const [email, setEmail] = useState("employee@qorolabs.com");
  const [password, setPassword] = useState("Employee@123");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleLogin = async () => {
    if (!email.trim() || !password) {
      setError("Please enter both email and password.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      await login(email.trim(), password);
    } catch (err) {
      const msg = extractError(err, "Invalid credentials.");
      setError(msg);
      Alert.alert("Sign In Failed", msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.container}>
      <View style={styles.loginBox}>
        <Text style={styles.heading}>QoroLabs HRMS</Text>
        <Text style={styles.subHeading}>Sign in to your employee portal</Text>

        {error ? <Text style={styles.errorText}>{error}</Text> : null}

        <Text style={styles.label}>Work Email</Text>
        <TextInput
          style={styles.input}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="employee@qorolabs.com"
        />

        <Text style={styles.label}>Password</Text>
        <TextInput
          style={styles.input}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          placeholder="Enter password"
        />

        <PrimaryButton title={submitting ? "Signing In..." : "Sign In"} onPress={handleLogin} disabled={submitting} style={{ marginTop: 8 }} />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  splash: { flex: 1, backgroundColor: "#0b2231", alignItems: "center", justifyContent: "center" },
  logoBadge: { width: 72, height: 72, borderRadius: 20, backgroundColor: COLORS.primary, alignItems: "center", justifyContent: "center", marginBottom: 14 },
  logoText: { color: "#fff", fontSize: 34, fontWeight: "800" },
  splashTitle: { color: "#fff", fontSize: 24, fontWeight: "700" },
  splashSub: { color: "#94a3b8", fontSize: 14, marginTop: 4 },
  container: { flex: 1, backgroundColor: COLORS.bg, justifyContent: "center", padding: 20 },
  loginBox: { backgroundColor: "#fff", borderRadius: 16, padding: 22, borderWidth: 1, borderColor: COLORS.border },
  heading: { fontSize: 22, fontWeight: "800", color: COLORS.text },
  subHeading: { fontSize: 13, color: COLORS.muted, marginBottom: 18, marginTop: 4 },
  label: { fontSize: 12, fontWeight: "600", color: COLORS.text, marginBottom: 6 },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, padding: 11, marginBottom: 14, fontSize: 14, backgroundColor: "#f8fafc" },
  errorText: { color: COLORS.danger, fontSize: 13, marginBottom: 12, fontWeight: "600" },
});
