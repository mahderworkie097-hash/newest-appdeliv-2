import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'providers/app_state.dart';
import 'screens/login_screen.dart';

void main() {
  runApp(
    MultiProvider(
      providers: [
        ChangeNotifierProvider(create: (_) => AppStateProvider()),
      ],
      child: const HabeshaEatApp(),
    ),
  );
}

class HabeshaEatApp extends StatelessWidget {
  const HabeshaEatApp({Key? key}) : super(key: key);

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'ኪንግ ማስ (King Mass Delivery)',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        primarySwatch: Colors.orange,
        fontFamily: 'Inter',
        scaffoldBackgroundColor: const Color(0xFFF8FAFC),
        textTheme: const TextTheme(
          displayLarge: TextStyle(fontSize: 32.0, fontWeight: FontWeight.bold, color: Color(0xFF0F172A)),
          bodyLarge: TextStyle(fontSize: 14.0, color: Color(0xFF334155)),
          bodyMedium: TextStyle(fontSize: 12.0, color: Color(0xFF475569)),
        ),
      ),
      home: const LoginScreen(),
    );
  }
}
