class OrderHistoryItem {
  final String id;
  final String name;
  final int quantity;
  final double price;

  OrderHistoryItem({
    required this.id,
    required this.name,
    required this.quantity,
    required this.price,
  });

  factory OrderHistoryItem.fromJson(Map<String, dynamic> json) {
    return OrderHistoryItem(
      id: json['id'] ?? '',
      name: json['name'] ?? '',
      quantity: json['quantity'] ?? 1,
      price: (json['price'] as num?)?.toDouble() ?? 0.0,
    );
  }
}

class OrderHistory {
  final String id;
  final String email;
  final String date;
  final List<OrderHistoryItem> items;
  final double totalUSD;
  final double totalBirr;
  final String paymentMethod;
  final String methodName;
  final String accountNumber;
  final String status;

  OrderHistory({
    required this.id,
    required this.email,
    required this.date,
    required this.items,
    required this.totalUSD,
    required this.totalBirr,
    required this.paymentMethod,
    required this.methodName,
    required this.accountNumber,
    required this.status,
  });

  factory OrderHistory.fromJson(Map<String, dynamic> json) {
    var rawItems = json['items'] as List? ?? [];
    List<OrderHistoryItem> parsedItems = rawItems
        .map((item) => OrderHistoryItem.fromJson(item))
        .toList();

    return OrderHistory(
      id: json['id'] ?? '',
      email: json['email'] ?? '',
      date: json['date'] ?? '',
      items: parsedItems,
      totalUSD: (json['totalUSD'] as num?)?.toDouble() ?? 0.0,
      totalBirr: (json['totalBirr'] as num?)?.toDouble() ?? 0.0,
      paymentMethod: json['paymentMethod'] ?? 'wallet',
      methodName: json['methodName'] ?? 'King Mass Wallet',
      accountNumber: json['accountNumber'] ?? 'Wallet',
      status: json['status'] ?? 'Delivered',
    );
  }
}
