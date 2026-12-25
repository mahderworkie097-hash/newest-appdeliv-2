class SavedPaymentMethod {
  final String id;
  final String email;
  final String type; // 'card' or 'bank'
  final double balance; // in ETB
  final String? cardType;
  final String? cardholderName;
  final String? cardNumber;
  final String? bankId;
  final String? bankName;
  final String? accountNumber;
  final bool isDefault;

  SavedPaymentMethod({
    required this.id,
    required this.email,
    required this.type,
    required this.balance,
    this.cardType,
    this.cardholderName,
    this.cardNumber,
    this.bankId,
    this.bankName,
    this.accountNumber,
    required this.isDefault,
  });

  factory SavedPaymentMethod.fromJson(Map<String, dynamic> json) {
    return SavedPaymentMethod(
      id: json['id'] ?? '',
      email: json['email'] ?? '',
      type: json['type'] ?? 'bank',
      balance: (json['balance'] as num?)?.toDouble() ?? 0.0,
      cardType: json['cardType'],
      cardholderName: json['cardholderName'],
      cardNumber: json['cardNumber'],
      bankId: json['bankId'],
      bankName: json['bankName'],
      accountNumber: json['accountNumber'],
      isDefault: json['isDefault'] ?? false,
    );
  }
}
