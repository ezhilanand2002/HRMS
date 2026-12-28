import React from "react";
import { NavigationContainer } from "@react-navigation/native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../context/AuthContext";
import { LoginScreen, SplashScreen } from "../screens/AuthScreens";
import { HomeDashboardScreen, MyProfileScreen } from "../screens/HomeAndProfileScreens";
import { AttendanceHistoryScreen, CheckInOutScreen, MyAttendanceScreen } from "../screens/AttendanceScreens";
import { ApplyLeaveScreen, CompanyHolidaysScreen, LeaveBalanceScreen, LeaveHistoryScreen } from "../screens/LeaveScreens";
import {
  HRRequestsScreen,
  MyPayslipsScreen,
  NotificationsScreen,
  PerformanceFeedbackScreen,
  SettingsScreen,
} from "../screens/ServicesScreens";

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: true,
        tabBarActiveTintColor: "#ff4757",
        tabBarIcon: ({ color, size }) => {
          const icons = {
            HomeDashboard: "home-outline",
            MyAttendance: "time-outline",
            LeaveBalance: "calendar-outline",
            MyPayslips: "document-text-outline",
            Notifications: "notifications-outline",
          };
          return <Ionicons name={icons[route.name] || "ellipse-outline"} size={size} color={color} />;
        },
      })}
    >
      <Tab.Screen name="HomeDashboard" component={HomeDashboardScreen} options={{ title: "Home" }} />
      <Tab.Screen name="MyAttendance" component={MyAttendanceScreen} options={{ title: "Attendance" }} />
      <Tab.Screen name="LeaveBalance" component={LeaveBalanceScreen} options={{ title: "Leave" }} />
      <Tab.Screen name="MyPayslips" component={MyPayslipsScreen} options={{ title: "Payslips" }} />
      <Tab.Screen name="Notifications" component={NotificationsScreen} options={{ title: "Alerts" }} />
    </Tab.Navigator>
  );
}

export default function AppNavigator() {
  const { user, bootstrapping } = useAuth();

  if (bootstrapping) {
    return <SplashScreen />;
  }

  return (
    <NavigationContainer>
      {!user ? (
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          <Stack.Screen name="Login" component={LoginScreen} />
        </Stack.Navigator>
      ) : (
        <Stack.Navigator>
          <Stack.Screen name="MainTabs" component={MainTabs} options={{ headerShown: false }} />
          <Stack.Screen name="MyProfile" component={MyProfileScreen} options={{ title: "My Profile" }} />
          <Stack.Screen name="CheckInOut" component={CheckInOutScreen} options={{ title: "Check-In / Check-Out" }} />
          <Stack.Screen name="AttendanceHistory" component={AttendanceHistoryScreen} options={{ title: "Attendance History" }} />
          <Stack.Screen name="ApplyLeave" component={ApplyLeaveScreen} options={{ title: "Apply for Leave" }} />
          <Stack.Screen name="LeaveHistory" component={LeaveHistoryScreen} options={{ title: "Leave History" }} />
          <Stack.Screen name="CompanyHolidays" component={CompanyHolidaysScreen} options={{ title: "Company Holidays" }} />
          <Stack.Screen name="PerformanceFeedback" component={PerformanceFeedbackScreen} options={{ title: "Performance Feedback" }} />
          <Stack.Screen name="HRRequests" component={HRRequestsScreen} options={{ title: "HR Requests" }} />
          <Stack.Screen name="Settings" component={SettingsScreen} options={{ title: "Settings & Logout" }} />
        </Stack.Navigator>
      )}
    </NavigationContainer>
  );
}
