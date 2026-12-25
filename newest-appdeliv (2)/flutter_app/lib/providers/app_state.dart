import 'package:flutter/material.dart';
import '../models/user_profile.dart';
import '../models/food_item.dart';
import '../models/payment_method.dart';
import '../models/order_history.dart';
import '../models/chat_message.dart';
import '../services/api_service.dart';

class AppStateProvider extends ChangeNotifier {
  UserProfile? _currentUser;
  List<OrderItem> _cart = [];
  List<SavedPaymentMethod> _savedMethods = [];
  List<OrderHistory> _orderHistory = [];
  List<ChatMessage> _chatMessages = [];
  String _activeCategory = 'All';
  
  // Delivery simulator variables
  bool _isOrderPlaced = false;
  String _currentDeliveryStatus = 'Order Accepted'; // 'Order Accepted' -> 'Preparing' -> 'On Its Way' -> 'Delivered'
  int _deliveryStep = 1; // 1 to 4

  // Getters
  UserProfile? get currentUser => _currentUser;
  List<OrderItem> get cart => _cart;
  List<SavedPaymentMethod> get savedMethods => _savedMethods;
  List<OrderHistory> get orderHistory => _orderHistory;
  List<ChatMessage> get chatMessages => _chatMessages;
  String get activeCategory => _activeCategory;
  bool get isOrderPlaced => _isOrderPlaced;
  String get currentDeliveryStatus => _currentDeliveryStatus;
  int get deliveryStep => _deliveryStep;

  double get cartTotalUSD {
    return _cart.fold(0.0, (sum, item) => sum + item.totalUSD);
  }

  double get cartTotalBirr {
    return cartTotalUSD * 115.0; // Exchange rate 1 USD = 115 Birr
  }

  void setActiveCategory(String category) {
    _activeCategory = category;
    notifyListeners();
  }

  // Auth operations
  Future<void> login(String email, String password) async {
    _currentUser = await ApiService.login(email, password);
    await loadUserData();
    notifyListeners();
  }

  Future<void> register(String email, String password, String name) async {
    _currentUser = await ApiService.register(email, password, name);
    await loadUserData();
    notifyListeners();
  }

  Future<void> loginWithGoogle(String email, String name) async {
    _currentUser = await ApiService.loginWithGoogle(email, name);
    await loadUserData();
    notifyListeners();
  }

  void logout() {
    _currentUser = null;
    _cart.clear();
    _savedMethods.clear();
    _orderHistory.clear();
    _isOrderPlaced = false;
    _chatMessages.clear();
    notifyListeners();
  }

  // Load complementary data
  Future<void> loadUserData() async {
    if (_currentUser == null) return;
    try {
      _savedMethods = await ApiService.fetchPaymentMethods(_currentUser!.email);
      _orderHistory = await ApiService.fetchOrders(_currentUser!.email);
      notifyListeners();
    } catch (e) {
      debugPrint("Error loading user state: $e");
    }
  }

  // Update profile
  Future<void> updateProfileAddress(String newAddress) async {
    if (_currentUser == null) return;
    _currentUser = await ApiService.updateProfile(
      email: _currentUser!.email,
      address: newAddress,
    );
    notifyListeners();
  }

  Future<void> updateProfileAvatar(String photoUrl) async {
    if (_currentUser == null) return;
    _currentUser = await ApiService.updateProfile(
      email: _currentUser!.email,
      photoUrl: photoUrl,
    );
    notifyListeners();
  }

  // Cart operations
  void addToCart(FoodDish dish) {
    final index = _cart.indexWhere((item) => item.dish.id == dish.id);
    if (index >= 0) {
      _cart[index].quantity++;
    } else {
      _cart.add(OrderItem(dish: dish, quantity: 1));
    }
    notifyListeners();
  }

  void removeFromCart(FoodDish dish) {
    final index = _cart.indexWhere((item) => item.dish.id == dish.id);
    if (index >= 0) {
      if (_cart[index].quantity > 1) {
        _cart[index].quantity--;
      } else {
        _cart.removeAt(index);
      }
    }
    notifyListeners();
  }

  void clearCart() {
    _cart.clear();
    notifyListeners();
  }

  // Payment Methods
  Future<void> addCardPayment({
    required String cardholderName,
    required String cardNumber,
    required String cardType,
  }) async {
    if (_currentUser == null) return;
    _savedMethods = await ApiService.addPaymentMethod(
      email: _currentUser!.email,
      type: 'card',
      cardholderName: cardholderName,
      cardNumber: cardNumber,
      cardType: cardType,
      balance: 0.0,
    );
    notifyListeners();
  }

  Future<void> addBankPayment({
    required String bankId,
    required String bankName,
    required String accountNumber,
  }) async {
    if (_currentUser == null) return;
    _savedMethods = await ApiService.addPaymentMethod(
      email: _currentUser!.email,
      type: 'bank',
      bankId: bankId,
      bankName: bankName,
      accountNumber: accountNumber,
      balance: 1000.0, // Default signup credit
    );
    notifyListeners();
  }

  Future<void> setDefaultPayment(String methodId) async {
    if (_currentUser == null) return;
    _savedMethods = await ApiService.setDefaultPaymentMethod(_currentUser!.email, methodId);
    notifyListeners();
  }

  Future<void> depositFunds(double amount) async {
    if (_currentUser == null) return;
    final newBalance = await ApiService.depositToWallet(_currentUser!.email, amount);
    _currentUser = _currentUser!.copyWith(balance: newBalance);
    notifyListeners();
  }

  // Checkout placing order
  Future<void> checkoutOrder(String paymentType) async {
    if (_currentUser == null || _cart.isEmpty) return;

    String methodName = 'King Mass Wallet';
    String accNum = 'Wallet';

    if (paymentType == 'bank') {
      final defaultBank = _savedMethods.firstWhere(
        (m) => m.isDefault && m.type == 'bank',
        orElse: () => _savedMethods.firstWhere((m) => m.type == 'bank'),
      );
      methodName = defaultBank.bankName ?? 'Bank Transfer';
      accNum = defaultBank.accountNumber ?? '•••• 1234';
    } else if (paymentType == 'card') {
      final defaultCard = _savedMethods.firstWhere(
        (m) => m.type == 'card',
        orElse: () => _savedMethods.first,
      );
      methodName = '${defaultCard.cardType?.toUpperCase() ?? "CARD"} Payment';
      accNum = defaultCard.cardNumber ?? '•••• 9999';
    }

    final itemsPayload = _cart.map((item) => {
      'name': item.dish.name,
      'quantity': item.quantity,
      'price': item.dish.price,
    }).toList();

    try {
      final response = await ApiService.placeOrder(
        email: _currentUser!.email,
        items: itemsPayload,
        totalUSD: cartTotalUSD,
        totalBirr: cartTotalBirr,
        paymentMethod: paymentType,
        methodName: methodName,
        accountNumber: accNum,
      );

      // Sync wallet balance
      if (response['userBalance'] != null) {
        _currentUser = _currentUser!.copyWith(balance: (response['userBalance'] as num).toDouble());
      }
      
      // Load updated state
      await loadUserData();

      // Trigger tracking screen
      _isOrderPlaced = true;
      _currentDeliveryStatus = 'Order Accepted';
      _deliveryStep = 1;
      _chatMessages = [
        ChatMessage(
          id: 'welcome',
          orderId: 'HE-TRACK',
          sender: 'driver',
          text: 'ሰላም! (Greetings!) I am Abebe Bekele, your delivery driver. I am currently heading to the restaurant to pick up your delicious Habesha platter.',
          timestamp: 'Just now',
        )
      ];
      
      _cart.clear();
      notifyListeners();

      // Start automatic step simulator
      _simulateDeliverySteps();
    } catch (e) {
      rethrow;
    }
  }

  void resetOrderFlow() {
    _isOrderPlaced = false;
    notifyListeners();
  }

  // Live driver chat interaction
  Future<void> sendUserChatMessage(String text) async {
    if (text.trim().isEmpty) return;
    
    final newMsg = ChatMessage(
      id: 'user-${DateTime.now().millisecondsSinceEpoch}',
      orderId: 'HE-TRACK',
      sender: 'user',
      text: text,
      timestamp: 'Now',
    );
    
    _chatMessages.add(newMsg);
    notifyListeners();

    try {
      // Simulate real-time typing duration
      await Future.delayed(const Duration(milliseconds: 1500));
      
      final email = _currentUser?.email ?? '';
      final replyText = await ApiService.getChatReply(text, 'am', email);
      
      String responseText;
      if (replyText.isNotEmpty) {
        responseText = replyText;
      } else {
        // Fallback to local offline responder in case server is unavailable
        responseText = "እሺ፣ በቅርቡ እደርሳለሁ! (Got it, I will be there very soon!)";
        if (text.toLowerCase().contains('where') || text.contains('የት')) {
          responseText = "አሁን ካርታው ላይ እንደሚያዩት በመንገድ ላይ ነኝ። (I am currently on the road as shown on your active route tracker!)";
        } else if (text.toLowerCase().contains('hot') || text.contains('ትኩስ')) {
          responseText = "እርግጠኛ ይሁኑ! ምግቡን በልዩ የሙቀት ከረጢት ውስጥ አድርጌዋለሁ። (Rest assured! I have placed the meal inside a heavy-duty insulated thermal bag to keep it boiling hot.)";
        } else if (text.toLowerCase().contains('phone') || text.contains('ስልክ')) {
          responseText = "ስልክ ቁጥሬ +251 911 234 567 ነው። ማንኛውም ነገር ካለ ይደውሉልኝ። (My contact phone is +251 911 234 567. Feel free to call!)";
        }
      }

      _chatMessages.add(ChatMessage(
        id: 'driver-${DateTime.now().millisecondsSinceEpoch}',
        orderId: 'HE-TRACK',
        sender: 'driver',
        text: responseText,
        timestamp: 'Now',
      ));
      notifyListeners();
    } catch (e) {
      // Catch-all safety
    }
  }

  // Delivery simulation state manager
  void _simulateDeliverySteps() {
    // Step 2: Preparing after 12 seconds
    Future.delayed(const Duration(seconds: 12), () {
      if (!_isOrderPlaced) return;
      _currentDeliveryStatus = 'Preparing Traditional Food';
      _deliveryStep = 2;
      _chatMessages.add(ChatMessage(
        id: 'step-2',
        orderId: 'HE-TRACK',
        sender: 'driver',
        text: 'ምግብ ቤቱ ትኩስ ምግቦችን እያዘጋጀ ነው። (The kitchen is currently assembling your traditional Habesha platter!)',
        timestamp: 'Just now',
      ));
      notifyListeners();
    });

    // Step 3: Dispatch On Its Way after 25 seconds
    Future.delayed(const Duration(seconds: 25), () {
      if (!_isOrderPlaced) return;
      _currentDeliveryStatus = 'On Its Way';
      _deliveryStep = 3;
      _chatMessages.add(ChatMessage(
        id: 'step-3',
        orderId: 'HE-TRACK',
        sender: 'driver',
        text: 'ምግቡን ተረክቤ በሞተር ሳይክል ወደ እርስዎ እየበረርኩ ነው! 🛵 (Platter collected and I am riding as fast as possible to your address!)',
        timestamp: 'Just now',
      ));
      notifyListeners();
    });

    // Step 4: Arrived after 45 seconds
    Future.delayed(const Duration(seconds: 45), () {
      if (!_isOrderPlaced) return;
      _currentDeliveryStatus = 'Delivered ✓';
      _deliveryStep = 4;
      _chatMessages.add(ChatMessage(
        id: 'step-4',
        orderId: 'HE-TRACK',
        sender: 'driver',
        text: 'እድል ሆኖ ደርሻለሁ! እባክዎ ደጃፍ ላይ ወጥተው ምግቡን ይቀበሉ እና ይደሰቱ! 🍽️ (Arrived safely! Please receive your piping hot meal. Melkam Migib!)',
        timestamp: 'Just now',
      ));
      notifyListeners();
    });
  }
}
