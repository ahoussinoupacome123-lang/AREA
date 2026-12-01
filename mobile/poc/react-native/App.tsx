import React, {useState} from 'react';
import {Button, SafeAreaView, StyleSheet, Text, TextInput} from 'react-native';

async function ping(base: string): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const res = await fetch(base.replace(/\/+$/, '') + '/ping', {
      signal: controller.signal,
    });
    return `${res.status} ${await res.text()}`;
  } catch (e) {
    return `Error: ${(e as Error).message}`;
  } finally {
    clearTimeout(timer);
  }
}

export default function App() {
  const [address, setAddress] = useState('http://10.0.2.2:8080');
  const [result, setResult] = useState('');

  return (
    <SafeAreaView style={styles.screen}>
      <Text nativeID="addressLabel">Server address</Text>
      <TextInput
        style={styles.input}
        value={address}
        onChangeText={setAddress}
        autoCapitalize="none"
        keyboardType="url"
        accessibilityLabelledBy="addressLabel"
      />
      <Button title="Ping" onPress={async () => setResult(await ping(address))} />
      <Text accessibilityLiveRegion="polite" style={styles.result}>
        {result}
      </Text>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {padding: 16},
  input: {borderWidth: 1, padding: 8, marginVertical: 8},
  result: {marginTop: 8},
});
