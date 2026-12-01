import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';

void main() => runApp(const MaterialApp(home: PingScreen()));

Future<String> ping(String base) async {
  final client = HttpClient()..connectionTimeout = const Duration(seconds: 3);
  try {
    final uri = Uri.parse('${base.replaceAll(RegExp(r'/+$'), '')}/ping');
    final res = await (await client.getUrl(uri)).close();
    return '${res.statusCode} ${await res.transform(utf8.decoder).join()}';
  } catch (e) {
    return 'Error: $e';
  } finally {
    client.close();
  }
}

class PingScreen extends StatefulWidget {
  const PingScreen({super.key});

  @override
  State<PingScreen> createState() => _PingScreenState();
}

class _PingScreenState extends State<PingScreen> {
  final _address = TextEditingController(text: 'http://10.0.2.2:8080');
  String _result = '';

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              TextField(
                controller: _address,
                keyboardType: TextInputType.url,
                decoration: const InputDecoration(labelText: 'Server address'),
              ),
              const SizedBox(height: 8),
              ElevatedButton(
                onPressed: () async {
                  final r = await ping(_address.text);
                  setState(() => _result = r);
                },
                child: const Text('Ping'),
              ),
              const SizedBox(height: 8),
              Semantics(liveRegion: true, child: Text(_result)),
            ],
          ),
        ),
      ),
    );
  }
}
