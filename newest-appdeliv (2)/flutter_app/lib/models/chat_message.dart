class ChatMessage {
  final String id;
  final String orderId;
  final String sender; // 'user' or 'driver'
  final String text;
  final String timestamp;

  ChatMessage({
    required this.id,
    required this.orderId,
    required this.sender,
    required this.text,
    required this.timestamp,
  });

  factory ChatMessage.fromJson(Map<String, dynamic> json) {
    return ChatMessage(
      id: json['id'] ?? '',
      orderId: json['orderId'] ?? '',
      sender: json['sender'] ?? 'user',
      text: json['text'] ?? '',
      timestamp: json['timestamp'] ?? '',
    );
  }
}
