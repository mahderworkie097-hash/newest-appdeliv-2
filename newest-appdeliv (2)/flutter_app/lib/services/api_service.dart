import 'dart:convert';
import 'package:http/http.dart' as http;
import '../models/user_profile.dart';
import '../models/payment_method.dart';
import '../models/order_history.dart';

class ApiService {
  // Replace this with your actual local network IP or development server domain
  static const String baseUrl = 'http://localhost:3000/api';

  static Map<String, String> get _headers => {
        'Content-Type': 'application/json',
      };

  // Login
  static Future<UserProfile> login(String email, String password) async {
    final response = await http.post(
      Uri.parse('$baseUrl/auth/login'),
      headers: _headers,
      body: jsonEncode({
        'email': email,
        'pass': password,
      }),
    );

    if (response.statusCode == 200) {
      return UserProfile.fromJson(jsonDecode(response.body));
    } else {
      final error = jsonDecode(response.body);
      throw Exception(error['error'] ?? 'Incorrect login credentials.');
    }
  }

  // Register
  static Future<UserProfile> register(String email, String password, String name) async {
    final response = await http.post(
      Uri.parse('$baseUrl/auth/register'),
      headers: _headers,
      body: jsonEncode({
        'email': email,
        'pass': password,
        'name': name,
      }),
    );

    if (response.statusCode == 201) {
      return UserProfile.fromJson(jsonDecode(response.body));
    } else {
      final error = jsonDecode(response.body);
      throw Exception(error['error'] ?? 'Registration failed.');
    }
  }

  // Google Sign In
  static Future<UserProfile> loginWithGoogle(String email, String name) async {
    final response = await http.post(
      Uri.parse('$baseUrl/auth/google'),
      headers: _headers,
      body: jsonEncode({
        'email': email,
        'name': name,
      }),
    );

    if (response.statusCode == 200) {
      return UserProfile.fromJson(jsonDecode(response.body));
    } else {
      throw Exception('Google login proxy failed.');
    }
  }

  // Update Profile
  static Future<UserProfile> updateProfile({
    required String email,
    String? username,
    String? address,
    double? balance,
    String? photoUrl,
  }) async {
    final response = await http.post(
      Uri.parse('$baseUrl/users/update'),
      headers: _headers,
      body: jsonEncode({
        'email': email,
        if (username != null) 'username': username,
        if (address != null) 'address': address,
        if (balance != null) 'balance': balance,
        if (photoUrl != null) 'photoUrl': photoUrl,
      }),
    );

    if (response.statusCode == 200) {
      return UserProfile.fromJson(jsonDecode(response.body));
    } else {
      throw Exception('Failed to update user profile.');
    }
  }

  // Fetch Order History
  static Future<List<OrderHistory>> fetchOrders(String email) async {
    final response = await http.get(
      Uri.parse('$baseUrl/orders?email=${Uri.encodeComponent(email)}'),
      headers: _headers,
    );

    if (response.statusCode == 200) {
      List data = jsonDecode(response.body);
      return data.map((item) => OrderHistory.fromJson(item)).toList();
    } else {
      throw Exception('Failed to load orders.');
    }
  }

  // Place Order
  static Future<Map<String, dynamic>> placeOrder({
    required String email,
    required List<Map<String, dynamic>> items,
    required double totalUSD,
    required double totalBirr,
    required String paymentMethod,
    required String methodName,
    required String accountNumber,
  }) async {
    final response = await http.post(
      Uri.parse('$baseUrl/orders'),
      headers: _headers,
      body: jsonEncode({
        'email': email,
        'items': items,
        'totalUSD': totalUSD,
        'totalBirr': totalBirr,
        'paymentMethod': paymentMethod,
        'methodName': methodName,
        'accountNumber': accountNumber,
      }),
    );

    if (response.statusCode == 201) {
      return jsonDecode(response.body);
    } else {
      final error = jsonDecode(response.body);
      throw Exception(error['error'] ?? 'Order checkout rejected.');
    }
  }

  // Get Payment Methods
  static Future<List<SavedPaymentMethod>> fetchPaymentMethods(String email) async {
    final response = await http.get(
      Uri.parse('$baseUrl/payment-methods?email=${Uri.encodeComponent(email)}'),
      headers: _headers,
    );

    if (response.statusCode == 200) {
      List data = jsonDecode(response.body);
      return data.map((item) => SavedPaymentMethod.fromJson(item)).toList();
    } else {
      throw Exception('Failed to load payment methods.');
    }
  }

  // Add Bank / Card Payment Method
  static Future<List<SavedPaymentMethod>> addPaymentMethod({
    required String email,
    required String type,
    String? bankId,
    String? bankName,
    String? accountNumber,
    double? balance,
    String? cardType,
    String? cardholderName,
    String? cardNumber,
  }) async {
    final response = await http.post(
      Uri.parse('$baseUrl/payment-methods'),
      headers: _headers,
      body: jsonEncode({
        'email': email,
        'type': type,
        if (bankId != null) 'bankId': bankId,
        if (bankName != null) 'bankName': bankName,
        if (accountNumber != null) 'accountNumber': accountNumber,
        if (balance != null) 'balance': balance,
        if (cardType != null) 'cardType': cardType,
        if (cardholderName != null) 'cardholderName': cardholderName,
        if (cardNumber != null) 'cardNumber': cardNumber,
      }),
    );

    if (response.statusCode == 201) {
      List data = jsonDecode(response.body);
      return data.map((item) => SavedPaymentMethod.fromJson(item)).toList();
    } else {
      throw Exception('Failed to save payment option.');
    }
  }

  // Toggle default payment method
  static Future<List<SavedPaymentMethod>> setDefaultPaymentMethod(String email, String methodId) async {
    final response = await http.post(
      Uri.parse('$baseUrl/payment-methods/default'),
      headers: _headers,
      body: jsonEncode({
        'email': email,
        'id': methodId,
      }),
    );

    if (response.statusCode == 200) {
      List data = jsonDecode(response.body);
      return data.map((item) => SavedPaymentMethod.fromJson(item)).toList();
    } else {
      throw Exception('Failed to modify default payment option.');
    }
  }

  // Deposit funds to wallet
  static Future<double> depositToWallet(String email, double amount) async {
    final response = await http.post(
      Uri.parse('$baseUrl/wallet/deposit'),
      headers: _headers,
      body: jsonEncode({
        'email': email,
        'amount': amount,
      }),
    );

    if (response.statusCode == 200) {
      final data = jsonDecode(response.body);
      return (data['balance'] as num).toDouble();
    } else {
      throw Exception('Wallet deposit failed.');
    }
  }

  // Get Chat Reply from server
  static Future<String> getChatReply(String message, String lang, String email) async {
    try {
      final response = await http.post(
        Uri.parse('$baseUrl/chat'),
        headers: _headers,
        body: jsonEncode({
          'message': message,
          'lang': lang,
          'userEmail': email,
        }),
      );
      if (response.statusCode == 200) {
        final data = jsonDecode(response.body);
        return data['reply'] ?? '';
      }
    } catch (e) {
      // Quietly fail, let caller handle fallback
    }
    return '';
  }
}
