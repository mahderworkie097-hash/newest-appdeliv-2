import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../providers/app_state.dart';
import '../models/food_item.dart';
import '../models/payment_method.dart';
import '../models/order_history.dart';
import 'login_screen.dart';
import 'delivery_tracker_screen.dart';

class DashboardScreen extends StatefulWidget {
  const DashboardScreen({Key? key}) : super(key: key);

  @override
  _DashboardScreenState createState() => _DashboardScreenState();
}

class _DashboardScreenState extends State<DashboardScreen> {
  int _currentIndex = 0;
  final _searchController = TextEditingController();
  final _addressController = TextEditingController();
  bool _isEditingAddress = false;
  bool _showAvatarPicker = false;

  // Add card form state
  final _cardHolderController = TextEditingController();
  final _cardNumberController = TextEditingController();
  String _selectedCardType = 'visa';

  // Add bank form state
  final _bankAccountController = TextEditingController();
  Map<String, String> _selectedBank = {'id': 'dashen', 'name': 'Dashen Bank (ዳሸን ባንክ)'};

  final List<Map<String, String>> _ethiopianBanks = [
    {'id': 'dashen', 'name': 'Dashen Bank (ዳሸን ባንክ)'},
    {'id': 'cbe', 'name': 'Commercial Bank of Ethiopia (CBE)'},
    {'id': 'awash', 'name': 'Awash Bank (አዋሽ ባንክ)'},
    {'id': 'coop', 'name': 'Cooperative Bank of Oromia'},
    {'id': 'nib', 'name': 'Nib International Bank (ንብ ባንክ)'},
  ];

  // Hardcoded food items database for local matching
  final List<FoodDish> _allDishes = [
    FoodDish(
      id: 'dish-1',
      name: 'Special Habesha Platter',
      nameAmharic: 'የአባሻ ልዩ ገበታ',
      price: 24.50,
      image: 'https://images.unsplash.com/photo-1541518763669-27fef04b14ea?auto=format&fit=crop&w=600&q=80',
      category: 'Popular',
      description: 'A masterfully curated assortment of traditional stews including Doro Wot, Key Wot, Alicha, Gomen, Ayib cheese, and endless rows of fresh, fluffy injera.',
      descriptionAmharic: 'ዶሮ ወጥ፣ ቀይ ወጥ፣ አሊጫ፣ ጎመን፣ አይብ እና በርካታ ትኩስ እንጀራዎችን የያዘ ማራኪ የባህል ገበታ።',
      rating: '4.9',
      prepTime: '30 mins',
    ),
    FoodDish(
      id: 'dish-2',
      name: 'Special Beef Tibs',
      nameAmharic: 'ልዩ የበሬ ጥብስ',
      price: 18.25,
      image: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=600&q=80',
      category: 'Tibs',
      description: 'Sizzling cubed prime beef sautéed with caramelized onions, fresh garlic, sliced green peppers, and seasoned with local spices. Served with Awaze sauce.',
      descriptionAmharic: 'በትኩስ ሽንኩርት፣ ነጭ ሽንኩርት እና ቃሪያ በባህል ቅቤ የተጠበሰ ጣፋጭ የበሬ ሥጋ ጥብስ።',
      rating: '4.8',
      prepTime: '20 mins',
    ),
    FoodDish(
      id: 'dish-3',
      name: 'Authentic Doro Wot',
      nameAmharic: 'ትክክለኛ የዶሮ ወጥ',
      price: 19.50,
      image: 'https://images.unsplash.com/photo-1583394838336-acd977736f90?auto=format&fit=crop&w=600&q=80',
      category: 'Stews',
      description: 'Ethiopia\'s signature slow-cooked rich chicken stew loaded with spicy berbere red pepper, traditional spiced butter (Kibe), hard-boiled eggs, and drumsticks.',
      descriptionAmharic: 'ደማቅ በርበሬ፣ ባህላዊ የቅመም ቅቤ (ኮረሪማ) እና የተቀቀለ እንቁላልን ያካተተ ዝነኛ የአገር ውስጥ የዶሮ ወጥ።',
      rating: '4.9',
      prepTime: '40 mins',
    ),
    FoodDish(
      id: 'dish-4',
      name: 'Traditional Coffee Ceremony',
      nameAmharic: 'የባህል ቡና ቁርስ',
      price: 8.00,
      image: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=600&q=80',
      category: 'Coffee',
      description: 'Freshly roasted organic Arabica beans brewed in a traditional clay pot (Jebena), served with popcorn (Fendisha) and sweet local frankincense smoke.',
      descriptionAmharic: 'በትኩስ የተቆላ ቡና በባህላዊ ጀበና ተፈልቶ ከፈንዲሻ እና ከዕጣን ሽታ ጋር የሚቀርብ ልዩ የቡና ሥነ-ሥርዓት።',
      rating: '4.7',
      prepTime: '15 mins',
    ),
  ];

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final state = Provider.of<AppStateProvider>(context, listen: false);
      _addressController.text = state.currentUser?.address ?? '';
    });
  }

  List<FoodDish> get _filteredDishes {
    final state = Provider.of<AppStateProvider>(context);
    final query = _searchController.text.toLowerCase();
    
    return _allDishes.where((dish) {
      final categoryMatches = state.activeCategory == 'All' || dish.category == state.activeCategory;
      final searchMatches = dish.name.toLowerCase().contains(query) || 
                            dish.nameAmharic.contains(query) || 
                            dish.description.toLowerCase().contains(query);
      return categoryMatches && searchMatches;
    }).toList();
  }

  @override
  Widget build(BuildContext context) {
    final state = Provider.of<AppStateProvider>(context);
    
    // Redirect if live delivery tracking starts
    if (state.isOrderPlaced) {
      return const DeliveryTrackerScreen();
    }

    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC), // Off-white Slate
      appBar: AppBar(
        title: Row(
          children: [
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, py: 4),
              decoration: BoxDecoration(
                color: Colors.orange.shade100,
                borderRadius: BorderRadius.circular(20),
              ),
              child: const Row(
                children: [
                  Text('🇪🇹', style: TextStyle(fontSize: 14)),
                  SizedBox(width: 4),
                  Text(
                    'Addis Ababa',
                    style: TextStyle(color: Color(0xFFC2410C), fontSize: 11, fontWeight: FontWeight.extrabold),
                  ),
                ],
              ),
            ),
          ],
        ),
        actions: [
          IconButton(
            icon: const Icon(Icons.logout, color: Colors.slateGrey ?? Colors.grey, size: 20),
            onPressed: () {
              state.logout();
              Navigator.of(context).pushReplacement(
                MaterialPageRoute(builder: (context) => const LoginScreen()),
              );
            },
          ),
        ],
        backgroundColor: Colors.white,
        elevation: 0.5,
      ),
      body: IndexedStack(
        index: _currentIndex,
        children: [
          _buildHomeTab(state),
          _buildCartTab(state),
          _buildPaymentTab(state),
          _buildProfileTab(state),
        ],
      ),
      bottomNavigationBar: BottomNavigationBar(
        currentIndex: _currentIndex,
        onTap: (index) => setState(() => _currentIndex = index),
        type: BottomNavigationBarType.fixed,
        selectedItemColor: Colors.orange.shade800,
        unselectedItemColor: Colors.slateGrey ?? Colors.grey,
        backgroundColor: Colors.white,
        selectedFontSize: 11,
        unselectedFontSize: 10,
        selectedLabelStyle: const TextStyle(fontWeight: FontWeight.bold),
        items: [
          const BottomNavigationBarItem(icon: Icon(Icons.home_outlined), activeIcon: Icon(Icons.home), label: 'Home'),
          BottomNavigationBarItem(
            icon: Stack(
              children: [
                const Icon(Icons.shopping_bag_outlined),
                if (state.cart.isNotEmpty)
                  Positioned(
                    right: 0,
                    top: 0,
                    child: Container(
                      padding: const EdgeInsets.all(2),
                      decoration: const BoxDecoration(color: Colors.red, shape: BoxShape.circle),
                      constraints: const BoxConstraints(minWidth: 12, minHeight: 12),
                      child: Text(
                        '${state.cart.fold(0, (sum, i) => sum + i.quantity)}',
                        style: const TextStyle(color: Colors.white, fontSize: 8, fontWeight: FontWeight.bold),
                        textAlign: TextAlign.center,
                      ),
                    ),
                  )
              ],
            ),
            activeIcon: const Icon(Icons.shopping_bag),
            label: 'Cart',
          ),
          const BottomNavigationBarItem(icon: Icon(Icons.credit_card_outlined), activeIcon: Icon(Icons.credit_card), label: 'Payments'),
          const BottomNavigationBarItem(icon: Icon(Icons.person_outline), activeIcon: Icon(Icons.person), label: 'Profile'),
        ],
      ),
    );
  }

  /* ========================================================
     1. HOME TAB VIEW (Habesha Platter Explore)
     ======================================================== */
  Widget _buildHomeTab(AppStateProvider state) {
    return SingleChildScrollView(
      padding: const EdgeInsets.all(16.0),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Greeting Banner
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'እንኳን ደህና መጡ! (Welcome)',
                    style: TextStyle(fontSize: 10, fontWeight: FontWeight.black, color: Colors.slateGrey ?? Colors.grey, letterSpacing: 0.8),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    state.currentUser?.username ?? 'Habesha Guest',
                    style: const TextStyle(fontSize: 18, fontWeight: FontWeight.black, color: Color(0xFF0F172A)),
                  ),
                ],
              ),
              // Balance tracker pill
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                decoration: BoxDecoration(
                  gradient: const LinearGradient(colors: [Color(0xFFEA580C), Color(0xFFF97316)]),
                  borderRadius: BorderRadius.circular(16),
                  boxShadow: [BoxShadow(color: Colors.orange.withOpacity(0.2), blurRadius: 4, offset: const Offset(0, 2))],
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.end,
                  children: [
                    const Text('JETER WALLET', style: TextStyle(color: Colors.white70, fontSize: 8, fontWeight: FontWeight.black)),
                    Text(
                      '\$${state.currentUser?.balance.toStringAsFixed(2) ?? '0.00'}',
                      style: const TextStyle(color: Colors.white, fontSize: 13, fontWeight: FontWeight.black, fontFamily: 'monospace'),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 20),

          // Search Box
          TextField(
            controller: _searchController,
            onChanged: (val) => setState(() {}),
            decoration: InputDecoration(
              hintText: 'ደማቅ የአባሻ ምግብ ፈልግ... (Search Ethiopian delicacies)',
              hintStyle: const TextStyle(color: Colors.black26, fontSize: 11.5),
              prefixIcon: const Icon(Icons.search, color: Colors.slateGrey ?? Colors.grey, size: 20),
              suffixIcon: _searchController.text.isNotEmpty 
                  ? IconButton(icon: const Icon(Icons.clear, size: 16), onPressed: () => setState(() { _searchController.clear(); }))
                  : null,
              filled: true,
              fillColor: Colors.white,
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(16),
                borderSide: const BorderSide(color: Color(0xFFE2E8F0)),
              ),
              enabledBorder: OutlineInputBorder(
                borderRadius: BorderRadius.circular(16),
                borderSide: const BorderSide(color: Color(0xFFF1F5F9)),
              ),
              contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
            ),
          ),
          const SizedBox(height: 20),

          // Ethiopian Coffee Banner
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              gradient: const LinearGradient(colors: [Color(0xFF334155), Color(0xFF1E293B)]),
              borderRadius: BorderRadius.circular(24),
              image: const DecorationImage(
                image: NetworkImage('https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=400&q=80'),
                fit: BoxFit.cover,
                opacity: 0.15,
              ),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                  decoration: BoxDecoration(color: Colors.orange, borderRadius: BorderRadius.circular(10)),
                  child: const Text('PROMOTION', style: TextStyle(color: Colors.white, fontSize: 8, fontWeight: FontWeight.black)),
                ),
                const SizedBox(height: 8),
                const Text(
                  'ትኩስ እና ረጋ ያለ ባህላዊ ቡና (Classic Jebena Ceremonies)',
                  style: TextStyle(color: Colors.amber, fontSize: 14, fontWeight: FontWeight.black),
                ),
                const SizedBox(height: 4),
                const Text(
                  'Order an authentic clay Jebena ceremony complete with sweet frankincense directly to your home! Perfect alongside any group platters.',
                  style: TextStyle(color: Colors.white70, fontSize: 10),
                ),
              ],
            ),
          ),
          const SizedBox(height: 24),

          // Horizontal Categories Scroller
          Row(
            mainAxisAlignment: MainAxisAlignment.between,
            children: [
              const Text('ምድቦች (Categories)', style: TextStyle(fontSize: 13, fontWeight: FontWeight.black, color: Color(0xFF1E293B))),
              if (state.activeCategory != 'All')
                TextButton(
                  onPressed: () => state.setActiveCategory('All'),
                  child: const Text('View All', style: TextStyle(fontSize: 11, color: Colors.orange)),
                ),
            ],
          ),
          const SizedBox(height: 10),
          SizedBox(
            height: 36,
            child: ListView(
              scrollDirection: Axis.horizontal,
              children: ['All', 'Popular', 'Stews', 'Tibs', 'Coffee'].map((cat) {
                final isSelected = state.activeCategory == cat;
                return Padding(
                  padding: const EdgeInsets.only(right: 8.0),
                  child: ChoiceChip(
                    label: Text(cat, style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: isSelected ? Colors.white : const Color(0xFF475569))),
                    selected: isSelected,
                    selectedColor: Colors.orange.shade700,
                    backgroundColor: Colors.white,
                    onSelected: (_) => state.setActiveCategory(cat),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                  ),
                );
              }).toList(),
            ),
          ),
          const SizedBox(height: 18),

          // Dynamic Food Grid
          _filteredDishes.isEmpty
              ? Container(
                  padding: const EdgeInsets.all(32),
                  alignment: Alignment.center,
                  child: const Text('ምንም ምግብ አልተገኘም (No food matching search query.)', style: TextStyle(color: Colors.grey, fontSize: 11.5)),
                )
              : ListView.builder(
                  shrinkWrap: true,
                  physics: const NeverScrollableScrollPhysics(),
                  itemCount: _filteredDishes.length,
                  itemBuilder: (context, index) {
                    final dish = _filteredDishes[index];
                    return Container(
                      margin: const EdgeInsets.bottom(16),
                      decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: BorderRadius.circular(20),
                        boxShadow: [BoxShadow(color: Colors.black.withOpacity(0.02), blurRadius: 8, offset: const Offset(0, 4))],
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          ClipRRect(
                            borderRadius: const BorderRadius.vertical(top: Radius.circular(20)),
                            child: Image.network(dish.image, height: 160, fit: BoxFit.cover),
                          ),
                          Padding(
                            padding: const EdgeInsets.all(16),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  mainAxisAlignment: MainAxisAlignment.between,
                                  children: [
                                    Expanded(
                                      child: Column(
                                        crossAxisAlignment: CrossAxisAlignment.start,
                                        children: [
                                          Text(
                                            dish.name,
                                            style: const TextStyle(fontSize: 14, fontWeight: FontWeight.black, color: Color(0xFF0F172A)),
                                          ),
                                          const SizedBox(height: 1),
                                          Text(
                                            dish.nameAmharic,
                                            style: const TextStyle(fontSize: 11.5, color: Colors.orange, fontWeight: FontWeight.bold),
                                          ),
                                        ],
                                      ),
                                    ),
                                    Column(
                                      crossAxisAlignment: CrossAxisAlignment.end,
                                      children: [
                                        Text(
                                          '\$${dish.price.toStringAsFixed(2)}',
                                          style: const TextStyle(fontSize: 14, fontWeight: FontWeight.black, color: Color(0xFF0F172A)),
                                        ),
                                        Text(
                                          '${(dish.price * 115).round()} Birr',
                                          style: const TextStyle(fontSize: 9.5, color: Colors.grey, fontWeight: FontWeight.bold),
                                        ),
                                      ],
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 8),
                                Text(
                                  dish.description,
                                  style: const TextStyle(fontSize: 11, color: Color(0xFF64748B), height: 1.4),
                                ),
                                const SizedBox(height: 4),
                                Text(
                                  dish.descriptionAmharic,
                                  style: TextStyle(fontSize: 10, color: Colors.slateGrey ?? Colors.grey, fontStyle: FontStyle.italic),
                                ),
                                const SizedBox(height: 12),
                                const Divider(color: Color(0xFFF1F5F9)),
                                const SizedBox(height: 4),
                                Row(
                                  mainAxisAlignment: MainAxisAlignment.between,
                                  children: [
                                    Row(
                                      children: [
                                        Container(
                                          padding: const EdgeInsets.all(4),
                                          decoration: BoxDecoration(
                                            color: Colors.grey.shade100,
                                            shape: BoxShape.circle,
                                          ),
                                          child: Icon(Icons.access_time, color: const Color(0xFFFF5757), size: 16),
                                        ),
                                        const SizedBox(width: 6),
                                        Text(dish.prepTime, style: TextStyle(fontSize: 13, color: Colors.grey.shade800, fontWeight: FontWeight.bold)),
                                      ],
                                    ),
                                    InkWell(
                                      onTap: () {
                                        state.addToCart(dish);
                                        ScaffoldMessenger.of(context).showSnackBar(
                                          SnackBar(
                                            content: Text('${dish.name} ወደ ቅርጫት ተጨምሯል! (Added to cart!)'),
                                            duration: const Duration(seconds: 1),
                                            backgroundColor: const Color(0xFFFF5757),
                                          ),
                                        );
                                      },
                                      borderRadius: BorderRadius.circular(24),
                                      child: Container(
                                        width: 44,
                                        height: 44,
                                        decoration: BoxDecoration(
                                          color: const Color(0xFFFF5757),
                                          shape: BoxShape.circle,
                                          boxShadow: [
                                            BoxShadow(
                                              color: const Color(0xFFFF5757).withOpacity(0.35),
                                              blurRadius: 8,
                                              offset: const Offset(0, 4),
                                            ),
                                          ],
                                        ),
                                        child: const Icon(Icons.add, color: Colors.white, size: 24),
                                      ),
                                    ),
                                  ],
                                )
                              ],
                            ),
                          )
                        ],
                      ),
                    );
                  },
                ),
        ],
      ),
    );
  }

  /* ========================================================
     2. CART TAB VIEW & CHECKOUT PANEL
     ======================================================== */
  Widget _buildCartTab(AppStateProvider state) {
    if (state.cart.isEmpty) {
      return Container(
        padding: const EdgeInsets.all(24),
        alignment: Alignment.center,
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            const Icon(Icons.shopping_bag_outlined, size: 64, color: Colors.slateGrey ?? Colors.grey),
            const SizedBox(height: 16),
            const Text(
              'ቅርጫቱ ባዶ ነው (Your Cart is Empty)',
              style: TextStyle(fontWeight: FontWeight.black, fontSize: 14, color: Color(0xFF1E293B)),
            ),
            const SizedBox(height: 6),
            const Text(
              'Traditional Habesha meals will appear here once added from the homepage.',
              style: TextStyle(color: Colors.grey, fontSize: 11),
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 16),
            ElevatedButton(
              onPressed: () => setState(() => _currentIndex = 0),
              style: ElevatedButton.styleFrom(backgroundColor: Colors.orange),
              child: const Text('የምግብ ማውጫ (Explore Menu)'),
            ),
          ],
        ),
      );
    }

    // Identify active payment methods for dropdown
    final defaultBank = state.savedMethods.firstWhere(
      (m) => m.isDefault && m.type == 'bank',
      orElse: () => state.savedMethods.firstWhere((m) => m.type == 'bank', 
          orElse: () => SavedPaymentMethod(id: 'none', email: '', type: 'bank', balance: 0, isDefault: false, bankName: 'No Bank Registered')),
    );

    return SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Text('የእርስዎ ምርጫዎች (My Selection)', style: TextStyle(fontSize: 13, fontWeight: FontWeight.black, color: Color(0xFF0F172A))),
          const SizedBox(height: 12),

          // Items List
          ...state.cart.map((item) {
            return Container(
              padding: const EdgeInsets.all(12),
              margin: const EdgeInsets.bottom(12),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: const Color(0xFFF1F5F9)),
              ),
              child: Row(
                children: [
                  ClipRRect(
                    borderRadius: BorderRadius.circular(12),
                    child: Image.network(item.dish.image, width: 50, height: 50, fit: BoxFit.cover),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(item.dish.name, style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 12.5, color: Color(0xFF0F172A))),
                        Text(item.dish.nameAmharic, style: const TextStyle(fontSize: 10, color: Colors.orange, fontWeight: FontWeight.bold)),
                        const SizedBox(height: 4),
                        Text('\$${item.dish.price.toStringAsFixed(2)} × ${item.quantity}', style: const TextStyle(fontSize: 11, color: Colors.slateGrey ?? Colors.grey)),
                      ],
                    ),
                  ),
                  Row(
                    children: [
                      IconButton(
                        icon: const Icon(Icons.remove_circle_outline, size: 20, color: Colors.orange),
                        onPressed: () => state.removeFromCart(item.dish),
                      ),
                      Text('${item.quantity}', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.black)),
                      IconButton(
                        icon: const Icon(Icons.add_circle_outline, size: 20, color: Colors.orange),
                        onPressed: () => state.addToCart(item.dish),
                      ),
                    ],
                  )
                ],
              ),
            );
          }).toList(),
          const SizedBox(height: 20),

          // Delivery Address Alert
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(color: Colors.amber.shade50, borderRadius: BorderRadius.circular(12)),
            child: Row(
              children: [
                const Icon(Icons.map, color: Colors.amber, size: 20),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text('DELIVERY DESTINATION', style: TextStyle(fontWeight: FontWeight.black, fontSize: 8.5, color: Colors.slateGrey ?? Colors.grey, letterSpacing: 0.5)),
                      const SizedBox(height: 2),
                      Text(
                        state.currentUser?.address.isNotEmpty == true ? state.currentUser!.address : '⚠️ No delivery destination assigned in Profile!',
                        style: TextStyle(fontWeight: FontWeight.bold, fontSize: 10.5, color: state.currentUser?.address.isNotEmpty == true ? const Color(0xFF334155) : Colors.red),
                      ),
                    ],
                  ),
                )
              ],
            ),
          ),
          const SizedBox(height: 20),

          // Payment Option Selector Panel
          const Text('የክፍያ አማራጭ (Checkout Gateway)', style: TextStyle(fontSize: 12, fontWeight: FontWeight.black, color: Color(0xFF0F172A))),
          const SizedBox(height: 10),

          // King Mass Wallet Card
          _buildPaymentSelectCard(
            title: 'King Mass Wallet (የዲጂታል ቦርሳ)',
            subtitle: 'Secure Instant Checkout from balances',
            balance: '\$${state.currentUser?.balance.toStringAsFixed(2) ?? '0.00'}',
            icon: Icons.account_balance_wallet,
            isSelected: true, // Let's simplify and make selection interactive or display options
            onTap: () {},
          ),
          const SizedBox(height: 10),

          // Linked Bank card
          if (defaultBank.id != 'none')
            _buildPaymentSelectCard(
              title: defaultBank.bankName ?? 'Linked Bank',
              subtitle: 'Direct Traditional settlement',
              balance: '${defaultBank.balance.round()} Br',
              icon: Icons.account_balance,
              isSelected: false,
              onTap: () {},
            ),
          const SizedBox(height: 20),

          // Summary breakdown
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16)),
            child: Column(
              children: [
                _buildSummaryLine('Subtotal', '\$${state.cartTotalUSD.toStringAsFixed(2)}', '${state.cartTotalBirr.round()} Br'),
                const SizedBox(height: 6),
                _buildSummaryLine('Eco Delivery fee', '\$2.50', '288 Br'),
                const SizedBox(height: 12),
                const Divider(color: Color(0xFFF1F5F9)),
                const SizedBox(height: 12),
                Row(
                  mainAxisAlignment: MainAxisAlignment.between,
                  children: [
                    const Text('Total Amount', style: TextStyle(fontWeight: FontWeight.black, fontSize: 13, color: Color(0xFF0F172A))),
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.end,
                      children: [
                        Text('\$${(state.cartTotalUSD + 2.50).toStringAsFixed(2)}', style: const TextStyle(fontWeight: FontWeight.black, fontSize: 14, color: Color(0xFF0F172A))),
                        Text('${(state.cartTotalBirr + 288).round()} Br', style: const TextStyle(fontWeight: FontWeight.black, fontSize: 10, color: Colors.orange)),
                      ],
                    )
                  ],
                )
              ],
            ),
          ),
          const SizedBox(height: 24),

          // Direct Checkout Button
          ElevatedButton(
            onPressed: () async {
              if (state.currentUser?.address.isEmpty == true) {
                ScaffoldMessenger.of(context).showSnackBar(
                  const SnackBar(content: Text('እባክዎ መጀመሪያ በፕሮፋይልዎ ላይ አድራሻ ያስገቡ! (Please assign delivery address first!)')),
                );
                setState(() => _currentIndex = 3); // redirect profile
                return;
              }

              // Check Wallet Balance or Bank balance
              if (state.currentUser!.balance < (state.cartTotalUSD + 2.50)) {
                // Try checkout with Bank balance
                if (defaultBank.id != 'none' && defaultBank.balance >= (state.cartTotalBirr + 288)) {
                  _checkoutWithGateway(state, 'bank');
                } else {
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(content: Text('⚠️ በቂ ገንዘብ የለም! እባክዎ ቦርሳዎን ይሙሉ ወይም ባንክ ያገናኙ። (Insufficient balance.)')),
                  );
                }
              } else {
                _checkoutWithGateway(state, 'wallet');
              }
            },
            style: ElevatedButton.styleFrom(
              backgroundColor: Colors.orange.shade700,
              foregroundColor: Colors.white,
              padding: const EdgeInsets.symmetric(vertical: 16),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
            ),
            child: const Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Icon(Icons.lock_outline, size: 16),
                SizedBox(width: 8),
                Text('ትዕዛዝ አረጋግጥ (Place Order)', style: TextStyle(fontWeight: FontWeight.black, fontSize: 13.5)),
              ],
            ),
          ),
        ],
      ),
    );
  }

  void _checkoutWithGateway(AppStateProvider state, String gateway) async {
    try {
      showDialog(
        context: context,
        barrierDismissible: false,
        builder: (_) => const Center(child: CircularProgressIndicator(color: Colors.orange)),
      );
      await state.checkoutOrder(gateway);
      Navigator.of(context).pop(); // dismiss loader
    } catch (e) {
      Navigator.of(context).pop(); // dismiss loader
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Checkout Error: $e')));
    }
  }

  Widget _buildPaymentSelectCard({
    required String title,
    required String subtitle,
    required String balance,
    required IconData icon,
    required bool isSelected,
    required VoidCallback onTap,
  }) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: isSelected ? Colors.orange : const Color(0xFFF1F5F9)),
      ),
      child: Row(
        children: [
          Icon(icon, color: isSelected ? Colors.orange : Colors.slateGrey ?? Colors.grey),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(title, style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 11.5, color: Color(0xFF0F172A))),
                Text(subtitle, style: const TextStyle(fontSize: 9.5, color: Colors.grey)),
              ],
            ),
          ),
          Text(balance, style: const TextStyle(fontWeight: FontWeight.black, fontSize: 11.5, color: Color(0xFF334155))),
        ],
      ),
    );
  }

  Widget _buildSummaryLine(String label, String valUSD, String valBirr) {
    return Row(
      mainAxisAlignment: MainAxisAlignment.between,
      children: [
        Text(label, style: const TextStyle(color: Colors.slateGrey ?? Colors.grey, fontSize: 11.5)),
        Row(
          children: [
            Text(valUSD, style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 11.5)),
            const SizedBox(width: 6),
            Text('($valBirr)', style: const TextStyle(color: Colors.grey, fontSize: 9.5)),
          ],
        )
      ],
    );
  }

  /* ========================================================
     3. PAYMENTS TAB (Add Traditional Bank accounts)
     ======================================================== */
  Widget _buildPaymentTab(AppStateProvider state) {
    return SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Wallet Status Card
          Container(
            padding: const EdgeInsets.all(20),
            decoration: BoxDecoration(
              gradient: const LinearGradient(colors: [Color(0xFF0F172A), Color(0xFF1E293B)]),
              borderRadius: BorderRadius.circular(24),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('MAIN WALLET ACCREDITATION', style: TextStyle(color: Colors.white30, fontSize: 8.5, fontWeight: FontWeight.black)),
                const SizedBox(height: 6),
                Row(
                  mainAxisAlignment: MainAxisAlignment.between,
                  children: [
                    const Text('King Mass Wallet Balance', style: TextStyle(color: Colors.white, fontSize: 12.5, fontWeight: FontWeight.bold)),
                    Text('\$${state.currentUser?.balance.toStringAsFixed(2) ?? '0.00'}', style: const TextStyle(color: Colors.amber, fontSize: 18, fontWeight: FontWeight.black)),
                  ],
                ),
                const SizedBox(height: 12),
                ElevatedButton(
                  onPressed: () {
                    state.depositFunds(20.00);
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(content: Text('Successfully deposited $20.00 to your King Mass Wallet!')),
                    );
                  },
                  style: ElevatedButton.styleFrom(backgroundColor: Colors.orange, foregroundColor: Colors.white),
                  child: const Text('Add \$20 Credits (ይጨምሩ)'),
                )
              ],
            ),
          ),
          const SizedBox(height: 24),

          const Text('የተገናኙ የባንክ ሂሳቦች (Linked Bank Accounts)', style: TextStyle(fontWeight: FontWeight.black, fontSize: 12, color: Color(0xFF1E293B))),
          const SizedBox(height: 10),

          ...state.savedMethods.map((method) {
            return Container(
              margin: const EdgeInsets.bottom(12),
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: method.isDefault ? Colors.orange : const Color(0xFFE2E8F0)),
              ),
              child: ListTile(
                contentPadding: EdgeInsets.zero,
                leading: Icon(
                  method.type == 'bank' ? Icons.account_balance : Icons.credit_card,
                  color: Colors.orange,
                ),
                title: Text(method.bankName ?? 'Credit Card', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold)),
                subtitle: Text(method.accountNumber ?? '•••• 1234', style: const TextStyle(fontSize: 10, fontFamily: 'monospace')),
                trailing: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text('${method.balance.round()} Br', style: const TextStyle(fontWeight: FontWeight.black, fontSize: 11)),
                    const SizedBox(width: 8),
                    if (!method.isDefault)
                      TextButton(
                        onPressed: () => state.setDefaultPayment(method.id),
                        child: const Text('Set Default', style: TextStyle(fontSize: 10, color: Colors.orange)),
                      )
                    else
                      const Icon(Icons.check_circle, color: Colors.emerald, size: 18),
                  ],
                ),
              ),
            );
          }).toList(),
          const SizedBox(height: 20),

          // Add Bank Form expansion
          ExpansionTile(
            title: const Text('አዲስ ባንክ ያገናኙ (Link Ethiopian Bank Account)', style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: Colors.orange)),
            children: [
              Padding(
                padding: const EdgeInsets.all(8.0),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    const Text('Ethiopian Bank Partner', style: TextStyle(fontSize: 10, fontWeight: FontWeight.bold)),
                    DropdownButton<String>(
                      value: _selectedBank['id'],
                      isExpanded: true,
                      onChanged: (val) {
                        final found = _ethiopianBanks.firstWhere((b) => b['id'] == val);
                        setState(() => _selectedBank = found);
                      },
                      items: _ethiopianBanks.map((bank) {
                        return DropdownMenuItem<String>(
                          value: bank['id'],
                          child: Text(bank['name'] ?? '', style: const TextStyle(fontSize: 11.5)),
                        );
                      }).toList(),
                    ),
                    const SizedBox(height: 12),
                    const Text('Bank Account Number (የሂሳብ ቁጥር)', style: TextStyle(fontSize: 10, fontWeight: FontWeight.bold)),
                    const SizedBox(height: 4),
                    TextField(
                      controller: _bankAccountController,
                      keyboardType: TextInputType.number,
                      style: const TextStyle(fontSize: 12),
                      decoration: const InputDecoration(hintText: '1000293821034', contentPadding: EdgeInsets.symmetric(horizontal: 10, vertical: 8)),
                    ),
                    const SizedBox(height: 12),
                    ElevatedButton(
                      onPressed: () {
                        if (_bankAccountController.text.isEmpty) return;
                        state.addBankPayment(
                          bankId: _selectedBank['id']!,
                          bankName: _selectedBank['name']!,
                          accountNumber: '•••• •••• •••• ${_bankAccountController.text.substring(_bankAccountController.text.length - 4)}',
                        );
                        _bankAccountController.clear();
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(content: Text('የባንክ አካውንትዎ በተሳካ ሁኔታ ተገናኝቷል! (Bank account linked!)')),
                        );
                      },
                      style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFF0F172A)),
                      child: const Text('ሊንክ አድርግ (Link Bank Account)'),
                    )
                  ],
                ),
              )
            ],
          )
        ],
      ),
    );
  }

  /* ========================================================
     4. PROFILE TAB (User settings & Expandable Past Orders)
     ======================================================== */
  Widget _buildProfileTab(AppStateProvider state) {
    return SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Avatar display
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(20)),
            child: Column(
              children: [
                Stack(
                  children: [
                    CircleAvatar(
                      radius: 36,
                      backgroundImage: state.currentUser?.photoUrl.isNotEmpty == true 
                          ? NetworkImage(state.currentUser!.photoUrl) 
                          : null,
                      backgroundColor: Colors.orange.shade800,
                      child: state.currentUser?.photoUrl.isNotEmpty == true 
                          ? null 
                          : Text(state.currentUser?.username.isNotEmpty == true ? state.currentUser!.username[0].toUpperCase() : 'U', style: const TextStyle(color: Colors.white, fontSize: 24, fontWeight: FontWeight.bold)),
                    ),
                    Positioned(
                      bottom: 0,
                      right: 0,
                      child: GestureDetector(
                        onTap: () => setState(() => _showAvatarPicker = !_showAvatarPicker),
                        child: Container(
                          padding: const EdgeInsets.all(4),
                          decoration: const BoxDecoration(color: Colors.slateGrey ?? Colors.grey, shape: BoxShape.circle),
                          child: const Icon(Icons.camera_alt, color: Colors.white, size: 14),
                        ),
                      ),
                    )
                  ],
                ),
                const SizedBox(height: 12),
                Text(state.currentUser?.username ?? 'Guest User', style: const TextStyle(fontWeight: FontWeight.black, fontSize: 14)),
                Text(state.currentUser?.email ?? 'guest@gmail.com', style: const TextStyle(color: Colors.grey, fontSize: 10.5)),

                if (_showAvatarPicker) ...[
                  const SizedBox(height: 16),
                  const Divider(),
                  const Text('Choose Traditional Avatar', style: TextStyle(fontSize: 10, fontWeight: FontWeight.black, color: Colors.orange)),
                  const SizedBox(height: 8),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                    children: [
                      _buildAvatarButton(state, 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=150&q=80'),
                      _buildAvatarButton(state, 'https://images.unsplash.com/photo-1541518763669-27fef04b14ea?auto=format&fit=crop&w=150&q=80'),
                      _buildAvatarButton(state, 'https://images.unsplash.com/photo-1583394838336-acd977736f90?auto=format&fit=crop&w=150&q=80'),
                    ],
                  )
                ]
              ],
            ),
          ),
          const SizedBox(height: 16),

          // Address Editor
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(20)),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.between,
                  children: [
                    const Text('DELIVERY DESTINATION', style: TextStyle(fontWeight: FontWeight.black, fontSize: 9, color: Colors.slateGrey ?? Colors.grey)),
                    IconButton(
                      icon: Icon(_isEditingAddress ? Icons.check : Icons.edit, size: 16, color: Colors.orange),
                      onPressed: () {
                        if (_isEditingAddress) {
                          state.updateProfileAddress(_addressController.text);
                        }
                        setState(() => _isEditingAddress = !_isEditingAddress);
                      },
                    )
                  ],
                ),
                const SizedBox(height: 4),
                _isEditingAddress
                    ? TextField(
                        controller: _addressController,
                        style: const TextStyle(fontSize: 12),
                        decoration: const InputDecoration(border: OutlineInputBorder()),
                      )
                    : Text(
                        state.currentUser?.address.isNotEmpty == true ? state.currentUser!.address : 'No address assigned.',
                        style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.bold),
                      )
              ],
            ),
          ),
          const SizedBox(height: 16),

          // Past Orders history list
          const Text('የቀደሙ ትዕዛዞች (Past Order History)', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.black, color: Colors.slateGrey ?? Colors.grey)),
          const SizedBox(height: 10),

          state.orderHistory.isEmpty
              ? Container(
                  padding: const EdgeInsets.all(24),
                  decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16)),
                  alignment: Alignment.center,
                  child: const Text('No past orders registered yet.', style: TextStyle(color: Colors.grey, fontSize: 11)),
                )
              : ListView.builder(
                  shrinkWrap: true,
                  physics: const NeverScrollableScrollPhysics(),
                  itemCount: state.orderHistory.length,
                  itemBuilder: (context, index) {
                    final order = state.orderHistory[index];
                    return Container(
                      margin: const EdgeInsets.bottom(12),
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16)),
                      child: ExpansionTile(
                        title: Row(
                          mainAxisAlignment: MainAxisAlignment.between,
                          children: [
                            Text('#${order.id}', style: const TextStyle(fontWeight: FontWeight.black, fontSize: 12)),
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                              decoration: BoxDecoration(color: Colors.emerald.shade50, borderRadius: BorderRadius.circular(8)),
                              child: Text(order.status, style: const TextStyle(color: Colors.emerald, fontSize: 9, fontWeight: FontWeight.bold)),
                            )
                          ],
                        ),
                        subtitle: Text(order.date, style: const TextStyle(fontSize: 10, color: Colors.grey)),
                        children: [
                          Padding(
                            padding: const EdgeInsets.all(8.0),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: [
                                const Divider(),
                                ...order.items.map((item) {
                                  return Row(
                                    mainAxisAlignment: MainAxisAlignment.between,
                                    children: [
                                      Text('${item.quantity}x ${item.name}', style: const TextStyle(fontSize: 11)),
                                      Text('\$${(item.price * item.quantity).toStringAsFixed(2)}', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold)),
                                    ],
                                  );
                                }).toList(),
                                const SizedBox(height: 8),
                                const Divider(style: BorderStyle.none),
                                Row(
                                  mainAxisAlignment: MainAxisAlignment.between,
                                  children: [
                                    const Text('Paid Via:', style: TextStyle(fontSize: 10, color: Colors.grey)),
                                    Text(order.methodName, style: const TextStyle(fontSize: 10, fontWeight: FontWeight.bold)),
                                  ],
                                ),
                                Row(
                                  mainAxisAlignment: MainAxisAlignment.between,
                                  children: [
                                    const Text('Total Placed:', style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold)),
                                    Text('${order.totalBirr.round()} Birr (\$${order.totalUSD.toStringAsFixed(2)})', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.black, color: Colors.orange)),
                                  ],
                                )
                              ],
                            ),
                          )
                        ],
                      ),
                    );
                  },
                )
        ],
      ),
    );
  }

  Widget _buildAvatarButton(AppStateProvider state, String url) {
    return GestureDetector(
      onTap: () {
        state.updateProfileAvatar(url);
        setState(() => _showAvatarPicker = false);
      },
      child: ClipRRect(
        borderRadius: BorderRadius.circular(8),
        child: Image.network(url, width: 44, height: 44, fit: BoxFit.cover),
      ),
    );
  }
}
