class UserProfile {
  final String email;
  final String username;
  final String avatar;
  final String photoUrl;
  final String address;
  final double balance;
  final bool isLoggedIn;

  UserProfile({
    required this.email,
    required this.username,
    required this.avatar,
    required this.photoUrl,
    required this.address,
    required this.balance,
    this.isLoggedIn = false,
  });

  factory UserProfile.fromJson(Map<String, dynamic> json) {
    return UserProfile(
      email: json['email'] ?? '',
      username: json['username'] ?? '',
      avatar: json['avatar'] ?? (json['username'] != null && json['username'].isNotEmpty ? json['username'][0].toUpperCase() : 'U'),
      photoUrl: json['photoUrl'] ?? '',
      address: json['address'] ?? '',
      balance: (json['balance'] as num?)?.toDouble() ?? 50.00,
      isLoggedIn: true,
    );
  }

  UserProfile copyWith({
    String? email,
    String? username,
    String? avatar,
    String? photoUrl,
    String? address,
    double? balance,
    bool? isLoggedIn,
  }) {
    return UserProfile(
      email: email ?? this.email,
      username: username ?? this.username,
      avatar: avatar ?? this.avatar,
      photoUrl: photoUrl ?? this.photoUrl,
      address: address ?? this.address,
      balance: balance ?? this.balance,
      isLoggedIn: isLoggedIn ?? this.isLoggedIn,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'email': email,
      'username': username,
      'avatar': avatar,
      'photoUrl': photoUrl,
      'address': address,
      'balance': balance,
    };
  }
}
