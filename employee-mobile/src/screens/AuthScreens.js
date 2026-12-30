import React, { useState } from "react";
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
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
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleLogin = async () => {
    const cleanEmail = email.trim();
    if (!cleanEmail || !password || !password.trim()) {
      setError("Please enter a valid work email and password.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      await login(cleanEmail, password);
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
        <View style={styles.badge}>
          <Text style={styles.badgeText}>EMPLOYEE SELF-SERVICE</Text>
        </View>
        <Text style={styles.heading}>
          Qoro<Text style={{ color: COLORS.primary }}>Labs</Text> HRMS
        </Text>
        <Text style={styles.subHeading}>Sign in with your work email and password</Text>

        {error ? <Text style={styles.errorText}>{error}</Text> : null}

        <Text style={styles.label}>Work Email</Text>
        <TextInput
          style={styles.input}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="name@qorolabs.com"
        />

        <Text style={styles.label}>Password</Text>
        <View style={styles.passwordWrap}>
          <TextInput
            style={styles.passwordInput}
            value={password}
            onChangeText={setPassword}
            secureTextEntry={!showPassword}
            placeholder="Enter password"
          />
          <TouchableOpacity onPress={() => setShowPassword((p) => !p)} style={styles.eyeBtn}>
            <Ionicons name={showPassword ? "eye-off-outline" : "eye-outline"} size={20} color={COLORS.muted} />
          </TouchableOpacity>
        </View>

        <PrimaryButton title={submitting ? "Signing In..." : "Sign In"} onPress={handleLogin} disabled={submitting} style={{ marginTop: 8 }} />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  splash: { flex: 1, backgroundColor: COLORS.secondary, alignItems: "center", justifyContent: "center" },
  logoBadge: { width: 72, height: 72, borderRadius: 20, backgroundColor: COLORS.primary, alignItems: "center", justifyContent: "center", marginBottom: 14 },
  logoText: { color: "#fff", fontSize: 34, fontWeight: "800" },
  splashTitle: { color: "#fff", fontSize: 24, fontWeight: "700" },
  splashSub: { color: "#93C5FD", fontSize: 14, marginTop: 4 },
  container: { flex: 1, backgroundColor: COLORS.bg, justifyContent: "center", padding: 20 },
  loginBox: {
    backgroundColor: COLORS.card,
    borderRadius: 20,
    padding: 24,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: "#2B59FF",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.1,
    shadowRadius: 24,
    elevation: 4,
  },
  badge: {
    alignSelf: "flex-start",
    backgroundColor: COLORS.pillBg,
    borderRadius: 9999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginBottom: 12,
  },
  badgeText: { fontSize: 10, fontWeight: "800", letterSpacing: 0.8, color: COLORS.pillText },
  heading: { fontSize: 24, fontWeight: "800", color: COLORS.text },
  subHeading: { fontSize: 13, color: COLORS.muted, marginBottom: 18, marginTop: 4 },
  label: { fontSize: 12, fontWeight: "600", color: COLORS.text, marginBottom: 6 },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, padding: 11, marginBottom: 14, fontSize: 14, backgroundColor: COLORS.inputBg, color: COLORS.text },
  passwordWrap: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, marginBottom: 14, backgroundColor: COLORS.inputBg },
  passwordInput: { flex: 1, padding: 11, fontSize: 14, color: COLORS.text },
  eyeBtn: { paddingHorizontal: 12, paddingVertical: 10 },
  errorText: { color: COLORS.danger, fontSize: 13, marginBottom: 12, fontWeight: "600" },
});
