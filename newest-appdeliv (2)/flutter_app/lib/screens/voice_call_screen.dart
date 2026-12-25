import 'dart:async';
import 'package:flutter/material.dart';

class VoiceCallScreen extends StatefulWidget {
  const VoiceCallScreen({Key? key}) : super(key: key);

  @override
  _VoiceCallScreenState createState() => _VoiceCallScreenState();
}

class _VoiceCallScreenState extends State<VoiceCallScreen> {
  bool _isMuted = false;
  bool _isSpeakerOn = false;
  int _secondsElapsed = 0;
  Timer? _timer;
  String _statusText = 'Connecting...';

  @override
  void initState() {
    super.initState();
    // Simulate connection delay
    Future.delayed(const Duration(seconds: 2), () {
      if (!mounted) return;
      setState(() {
        _statusText = '00:00';
      });
      _startTimer();
    });
  }

  void _startTimer() {
    _timer = Timer.periodic(const Duration(seconds: 1), (timer) {
      if (!mounted) return;
      setState(() {
        _secondsElapsed++;
        final minutes = (_secondsElapsed ~/ 60).toString().padLeft(2, '0');
        final seconds = (_secondsElapsed % 60).toString().padLeft(2, '0');
        _statusText = '$minutes:$seconds';
      });
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFF0F172A), // Dark Slate background
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 40.0, horizontal: 24.0),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              // Top Details
              Column(
                children: [
                  const Text(
                    'JETER DELIVERY CARRIER CALL',
                    style: TextStyle(color: Colors.white30, fontSize: 8.5, fontWeight: FontWeight.black, letterSpacing: 1.0),
                  ),
                  const SizedBox(height: 30),
                  const CircleAvatar(
                    radius: 54,
                    backgroundImage: NetworkImage('https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=300&q=80'),
                  ),
                  const SizedBox(height: 16),
                  const Text(
                    'አበበ በቀለ (Abebe Bekele)',
                    style: TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.black),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    _statusText,
                    style: TextStyle(
                      color: _secondsElapsed > 0 ? Colors.emerald : Colors.white50,
                      fontSize: 14,
                      fontWeight: FontWeight.bold,
                      fontFamily: 'monospace',
                    ),
                  ),
                ],
              ),

              // Simulated Speech Soundwave Visual
              if (_secondsElapsed > 0)
                Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: List.generate(8, (index) {
                    // Quick pseudo animation
                    final height = [24, 48, 16, 64, 32, 50, 12, 40][(index + _secondsElapsed) % 8];
                    return Container(
                      width: 4,
                      height: height.toDouble(),
                      margin: const EdgeInsets.symmetric(horizontal: 3),
                      decoration: BoxDecoration(
                        color: Colors.orange.withOpacity(0.6),
                        borderRadius: BorderRadius.circular(2),
                      ),
                    );
                  }),
                )
              else
                const SizedBox(height: 64, child: Center(child: Text('Awaiting answer...', style: TextStyle(color: Colors.white24, fontSize: 11)))),

              // Bottom control buttons
              Column(
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                    children: [
                      // Mute Button
                      Column(
                        children: [
                          IconButton(
                            icon: Icon(_isMuted ? Icons.mic_off : Icons.mic, color: _isMuted ? Colors.red : Colors.white),
                            onPressed: () => setState(() => _isMuted = !_isMuted),
                            style: IconButton.styleFrom(
                              backgroundColor: _isMuted ? Colors.white10 : Colors.white.withOpacity(0.04),
                              padding: const EdgeInsets.all(14),
                            ),
                          ),
                          const SizedBox(height: 6),
                          const Text('Mute', style: TextStyle(color: Colors.white50, fontSize: 10)),
                        ],
                      ),

                      // Speakerphone Button
                      Column(
                        children: [
                          IconButton(
                            icon: Icon(_isSpeakerOn ? Icons.volume_up : Icons.volume_down, color: _isSpeakerOn ? Colors.emerald : Colors.white),
                            onPressed: () => setState(() => _isSpeakerOn = !_isSpeakerOn),
                            style: IconButton.styleFrom(
                              backgroundColor: _isSpeakerOn ? Colors.white10 : Colors.white.withOpacity(0.04),
                              padding: const EdgeInsets.all(14),
                            ),
                          ),
                          const SizedBox(height: 6),
                          const Text('Speaker', style: TextStyle(color: Colors.white50, fontSize: 10)),
                        ],
                      ),
                    ],
                  ),
                  const SizedBox(height: 40),

                  // End Call Button
                  CircleAvatar(
                    radius: 30,
                    backgroundColor: Colors.red,
                    child: IconButton(
                      icon: const Icon(Icons.call_end, color: Colors.white, size: 24),
                      onPressed: () {
                        Navigator.of(context).pop();
                      },
                    ),
                  ),
                ],
              )
            ],
          ),
        ),
      ),
    );
  }
}
