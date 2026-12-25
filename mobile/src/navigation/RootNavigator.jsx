import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { LoadingView } from '../components/CommonUI';
import { PALETTE } from '../theme/palette';
import LoginScreen from '../screens/LoginScreen';
import DashboardScreen from '../screens/DashboardScreen';
import BatchListScreen from '../screens/BatchListScreen';
import BatchCreateScreen from '../screens/BatchCreateScreen';
import BatchWorkScreen from '../screens/BatchWorkScreen';
import ChatScreen from '../screens/ChatScreen';
import ProfileScreen from '../screens/ProfileScreen';
import CustomersScreen from '../screens/admin/CustomersScreen';
import CustomerDetailScreen from '../screens/admin/CustomerDetailScreen';
import HenRatesScreen from '../screens/admin/HenRatesScreen';
import UsersManageScreen from '../screens/admin/UsersManageScreen';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();
const DashboardStack = createNativeStackNavigator();
const BatchStack = createNativeStackNavigator();
const CustomerStack = createNativeStackNavigator();

const sharedHeaderOptions = {
  headerStyle: { backgroundColor: PALETTE.surface },
  headerTintColor: PALETTE.primary,
  headerTitleStyle: { fontWeight: '700', color: PALETTE.textPrimary },
  headerShadowVisible: false,
};

function DashboardNavigator({ isAdmin }) {
  return (
    <DashboardStack.Navigator screenOptions={sharedHeaderOptions}>
      <DashboardStack.Screen name="DashboardHome" component={DashboardScreen} options={{ title: 'Dashboard' }} />
      {isAdmin && (
        <>
          <DashboardStack.Screen name="HenRates" component={HenRatesScreen} options={{ title: 'Hen Rates' }} />
          <DashboardStack.Screen name="UsersManage" component={UsersManageScreen} options={{ title: 'User Management' }} />
        </>
      )}
    </DashboardStack.Navigator>
  );
}

function BatchesNavigator() {
  return (
    <BatchStack.Navigator screenOptions={sharedHeaderOptions}>
      <BatchStack.Screen name="BatchList" component={BatchListScreen} options={{ title: 'Batches' }} />
      <BatchStack.Screen name="BatchCreate" component={BatchCreateScreen} options={{ title: 'New Batch' }} />
      <BatchStack.Screen
        name="BatchWork"
        component={BatchWorkScreen}
        options={({ route }) => ({ title: route.params?.batchCode || 'Batch Details' })}
      />
    </BatchStack.Navigator>
  );
}

function CustomersNavigator() {
  return (
    <CustomerStack.Navigator screenOptions={sharedHeaderOptions}>
      <CustomerStack.Screen name="CustomersList" component={CustomersScreen} options={{ title: 'Customers' }} />
      <CustomerStack.Screen
        name="CustomerDetail"
        component={CustomerDetailScreen}
        options={({ route }) => ({ title: route.params?.customerName || 'Customer Details' })}
      />
    </CustomerStack.Navigator>
  );
}

function MainTabs() {
  const { isAdmin } = useAuth();
  const insets = useSafeAreaInsets();

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        tabBarActiveTintColor: PALETTE.primary,
        tabBarInactiveTintColor: PALETTE.textSecondary,
        tabBarStyle: {
          backgroundColor: PALETTE.surface,
          borderTopColor: PALETTE.border,
          borderTopWidth: 1,
          height: 62 + Math.max(insets.bottom - 6, 0),
          paddingBottom: Math.max(insets.bottom, 8),
          paddingTop: 6,
          shadowColor: '#0F172A',
          shadowOpacity: 0.05,
          shadowRadius: 8,
          shadowOffset: { width: 0, height: -2 },
          elevation: 6,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '700' },
        ...sharedHeaderOptions,
        tabBarIcon: ({ focused, color }) => {
          const icons = {
            Dashboard: focused ? 'home' : 'home-outline',
            Batches: focused ? 'layers' : 'layers-outline',
            Customers: focused ? 'people' : 'people-outline',
            Chat: focused ? 'chatbubbles' : 'chatbubbles-outline',
            Profile: focused ? 'person' : 'person-outline',
          };
          return <Ionicons name={icons[route.name] || 'ellipse-outline'} size={22} color={color} />;
        },
      })}
    >
      <Tab.Screen name="Dashboard" options={{ headerShown: false }}>
        {() => <DashboardNavigator isAdmin={isAdmin} />}
      </Tab.Screen>
      <Tab.Screen name="Batches" component={BatchesNavigator} options={{ headerShown: false }} />
      {isAdmin && (
        <Tab.Screen name="Customers" component={CustomersNavigator} options={{ headerShown: false }} />
      )}
      <Tab.Screen name="Chat" component={ChatScreen} options={{ title: 'Chat' }} />
      <Tab.Screen name="Profile" component={ProfileScreen} />
    </Tab.Navigator>
  );
}

export default function RootNavigator() {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return <LoadingView label="Restoring session..." />;
  }

  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {user ? (
          <Stack.Screen name="Main" component={MainTabs} />
        ) : (
          <Stack.Screen name="Login" component={LoginScreen} />
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
