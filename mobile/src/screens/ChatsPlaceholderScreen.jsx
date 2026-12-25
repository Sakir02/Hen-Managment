import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AppCard } from '../components/CommonUI';
import { PALETTE } from '../theme/palette';

export default function ChatsPlaceholderScreen() {
  return (
    <View style={styles.container}>
      <AppCard>
        <Text style={styles.title}>Private 1:1 Chat (Stage 7)</Text>
        <Text style={styles.desc}>
          One-to-one text, voice note, and photo messaging between Admin and cutting staff will be enabled in Stage 7.
        </Text>
      </AppCard>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: PALETTE.background, padding: 16 },
  title: { fontSize: 16, fontWeight: '700', color: PALETTE.textPrimary, marginBottom: 6 },
  desc: { fontSize: 14, color: PALETTE.textSecondary },
});
