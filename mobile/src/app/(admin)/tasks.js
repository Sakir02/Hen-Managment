import React from 'react';
import { View, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import WorkAssignmentsScreen from '../../screens/WorkAssignmentsScreen';

export default function AdminTasksRoute() {
  return (
    <View style={styles.container}>
      <WorkAssignmentsScreen
        mode="admin"
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/(admin)'))}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
});
