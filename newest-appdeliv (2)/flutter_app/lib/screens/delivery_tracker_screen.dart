import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../providers/app_state.dart';
import 'chat_screen.dart';
import 'voice_call_screen.dart';

class DeliveryTrackerScreen extends StatelessWidget {
  const DeliveryTrackerScreen({Key? key}) : super(key: key);

  @override
  Widget build(BuildContext context) {
    final state = Provider.of<AppStateProvider>(context);

    return Scaffold(
      backgroundColor: const Color(0xFF0F172A), // Dark slate
      appBar: AppBar(
        title: const Text('ትዕዛዝ መከታተያ (Active Delivery)', style: TextStyle(color: Colors.white, fontSize: 14, fontWeight: FontWeight.black)),
        backgroundColor: const Color(0xFF1E293B),
        elevation: 0,
        centerTitle: true,
      ),
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(20.0),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // Delivery Status Indicator
              Container(
                padding: const EdgeInsets.symmetric(vertical: 24, horizontal: 16),
                decoration: BoxDecoration(
                  color: const Color(0xFF1E293B),
                  borderRadius: BorderRadius.circular(24),
                  border: Border.all(color: Colors.orange.withOpacity(0.15)),
                ),
                child: Column(
                  children: [
                    const Text(
                      'ESTIMATED DELIVERY TIME',
                      style: TextStyle(color: Colors.white30, fontSize: 9, fontWeight: FontWeight.black, letterSpacing: 0.8),
                    ),
                    const SizedBox(height: 4),
                    const Text(
                      '15 - 25 Mins',
                      style: TextStyle(color: Colors.amber, fontSize: 24, fontWeight: FontWeight.black, fontFamily: 'monospace'),
                    ),
                    const SizedBox(height: 12),
                    Text(
                      'Current status: ${state.currentDeliveryStatus}',
                      style: const TextStyle(color: Colors.white70, fontSize: 11, fontWeight: FontWeight.bold),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 24),

              // Animated Step indicator list
              Expanded(
                child: Container(
                  padding: const EdgeInsets.all(20),
                  decoration: BoxDecoration(
                    color: Colors.white.withOpacity(0.02),
                    borderRadius: BorderRadius.circular(24),
                  ),
                  child: Column(
                    children: [
                      _buildStepLine(1, 'ትዕዛዝ ተቀባይነት አግኝቷል (Order Placed & Accepted)', state.deliveryStep >= 1),
                      _buildVerticalDivider(state.deliveryStep >= 2),
                      _buildStepLine(2, 'ምግብ እየተዘጋጀ ነው (Preparing Traditional Feast)', state.deliveryStep >= 2),
                      _buildVerticalDivider(state.deliveryStep >= 3),
                      _buildStepLine(3, 'በመንገድ ላይ ነው (🛵 Out for Dispatch with Insulated Bag)', state.deliveryStep >= 3),
                      _buildVerticalDivider(state.deliveryStep >= 4),
                      _buildStepLine(4, 'ደረሰ (Safely Arrived at Destination ✓)', state.deliveryStep >= 4),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 24),

              // Driver Card (Abebe Bekele)
              Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: const Color(0xFF1E293B),
                  borderRadius: BorderRadius.circular(24),
                ),
                child: Column(
                  children: [
                    Row(
                      children: [
                        const CircleAvatar(
                          radius: 24,
                          backgroundImage: NetworkImage('https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=150&q=80'),
                        ),
                        const SizedBox(width: 16),
                        const Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'አበበ በቀለ (Abebe Bekele)',
                                style: TextStyle(color: Colors.white, fontWeight: FontWeight.black, fontSize: 13),
                              ),
                              SizedBox(height: 2),
                              Text(
                                '🛵 Bajaj Pulsar - Addis-20349',
                                style: TextStyle(color: Colors.white50, fontSize: 10),
                              ),
                            ],
                          ),
                        ),
                        Container(
                          padding: const EdgeInsets.all(6),
                          decoration: BoxDecoration(color: Colors.orange.withOpacity(0.1), shape: BoxShape.circle),
                          child: const Icon(Icons.star, color: Colors.amber, size: 16),
                        )
                      ],
                    ),
                    const SizedBox(height: 16),
                    const Divider(color: Colors.white10),
                    const SizedBox(height: 8),

                    // Contact drivers actions
                    Row(
                      children: [
                        Expanded(
                          child: ElevatedButton.icon(
                            onPressed: () {
                              Navigator.of(context).push(
                                MaterialPageRoute(builder: (context) => const ChatScreen()),
                              );
                            },
                            style: ElevatedButton.styleFrom(
                              backgroundColor: Colors.orange,
                              foregroundColor: Colors.white,
                              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                            ),
                            icon: const Icon(Icons.chat_bubble_outline, size: 16),
                            label: const Text('Text Driver', style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold)),
                          ),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: OutlinedButton.icon(
                            onPressed: () {
                              Navigator.of(context).push(
                                MaterialPageRoute(builder: (context) => const VoiceCallScreen()),
                              );
                            },
                            style: OutlinedButton.styleFrom(
                              foregroundColor: Colors.white,
                              side: const BorderSide(color: Colors.white24),
                              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                            ),
                            icon: const Icon(Icons.phone_in_talk, size: 16, color: Colors.emerald),
                            label: const Text('Voice Call', style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold)),
                          ),
                        ),
                      ],
                    )
                  ],
                ),
              ),
              const SizedBox(height: 16),

              // Dismiss / Reset Order button if order is delivered
              if (state.deliveryStep == 4)
                ElevatedButton(
                  onPressed: () {
                    state.resetOrderFlow();
                  },
                  style: ElevatedButton.styleFrom(
                    backgroundColor: Colors.emerald.shade700,
                    foregroundColor: Colors.white,
                    padding: const EdgeInsets.symmetric(vertical: 14),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                  ),
                  child: const Text('ወደ መነሻ ገጽ ተመለስ (Return to Homepage)', style: TextStyle(fontWeight: FontWeight.bold)),
                ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildStepLine(int number, String label, bool isActive) {
    return Row(
      children: [
        Container(
          width: 28,
          height: 28,
          alignment: Alignment.center,
          decoration: BoxDecoration(
            color: isActive ? Colors.orange : Colors.white10,
            shape: BoxShape.circle,
            border: Border.all(color: isActive ? Colors.amber : Colors.transparent),
          ),
          child: isActive 
              ? const Icon(Icons.check, color: Colors.white, size: 14) 
              : Text('$number', style: const TextStyle(color: Colors.white30, fontSize: 11, fontWeight: FontWeight.black)),
        ),
        const SizedBox(width: 16),
        Expanded(
          child: Text(
            label,
            style: TextStyle(
              color: isActive ? Colors.white : Colors.white24,
              fontSize: 11.5,
              fontWeight: isActive ? FontWeight.bold : FontWeight.normal,
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildVerticalDivider(bool isActive) {
    return Container(
      width: 2,
      height: 24,
      margin: const EdgeInsets.only(left: 13),
      color: isActive ? Colors.orange : Colors.white10,
    );
  }
}
