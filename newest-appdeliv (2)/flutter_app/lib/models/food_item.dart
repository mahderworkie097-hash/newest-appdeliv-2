class FoodDish {
  final String id;
  final String name;
  final String nameAmharic;
  final double price; // in USD
  final String image;
  final String category;
  final String description;
  final String descriptionAmharic;
  final String rating;
  final String prepTime;

  FoodDish({
    required this.id,
    required this.name,
    required this.nameAmharic,
    required this.price,
    required this.image,
    required this.category,
    required this.description,
    required this.descriptionAmharic,
    required this.rating,
    required this.prepTime,
  });

  factory FoodDish.fromJson(Map<String, dynamic> json) {
    return FoodDish(
      id: json['id'] ?? '',
      name: json['name'] ?? '',
      nameAmharic: json['nameAmharic'] ?? '',
      price: (json['price'] as num?)?.toDouble() ?? 0.0,
      image: json['image'] ?? '',
      category: json['category'] ?? '',
      description: json['description'] ?? '',
      descriptionAmharic: json['descriptionAmharic'] ?? '',
      rating: json['rating'] ?? '4.8',
      prepTime: json['prepTime'] ?? '25 mins',
    );
  }
}

class OrderItem {
  final FoodDish dish;
  int quantity;

  OrderItem({
    required this.dish,
    required this.quantity,
  });

  double get totalUSD => dish.price * quantity;
  double get totalBirr => totalUSD * 115.0; // Current Exchange Rate 1 USD = 115 ETB
}
