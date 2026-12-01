class LeadNote {
  final String content;
  final String? addedBy;
  final DateTime? addedAt;

  LeadNote({required this.content, this.addedBy, this.addedAt});

  factory LeadNote.fromJson(Map<String, dynamic> json) {
    return LeadNote(
      content: json['content']?.toString() ?? '',
      addedBy: json['addedBy'] is Map ? json['addedBy']['name']?.toString() : json['addedBy']?.toString(),
      addedAt: json['addedAt'] != null ? DateTime.tryParse(json['addedAt'].toString()) : null,
    );
  }
}

class LeadModel {
  final String id;
  final String name;
  final String email;
  final String phone;
  final String company;
  final String source;
  final String status;
  final String leadTemperature;
  final double value;
  final String currency;
  final String? assignedToName;
  final List<LeadNote> notes;
  final DateTime? followUpDate;
  final String followUpTime;
  final String? lastRemarkContent;
  final DateTime? createdAt;

  LeadModel({
    required this.id,
    required this.name,
    this.email = '',
    this.phone = '',
    this.company = '',
    this.source = 'website',
    this.status = 'new',
    this.leadTemperature = 'cold',
    this.value = 0.0,
    this.currency = 'INR',
    this.assignedToName,
    List<LeadNote> notes = const [],
    this.followUpDate,
    this.followUpTime = '',
    this.lastRemarkContent,
    this.createdAt,
  }) : notes = List<LeadNote>.from(notes);

  bool get hasFollowUp => followUpDate != null;

  bool get isFollowUpOverdue {
    if (followUpDate == null) return false;
    final now = DateTime.now();
    final localFollow = followUpDate!.toLocal();
    final todayStart = DateTime(now.year, now.month, now.day);
    final followDay = DateTime(localFollow.year, localFollow.month, localFollow.day);
    return followDay.isBefore(todayStart);
  }

  LeadModel copyWith({
    String? status,
    String? leadTemperature,
    List<LeadNote>? notes,
    DateTime? followUpDate,
    String? followUpTime,
    String? lastRemarkContent,
  }) {
    return LeadModel(
      id: id,
      name: name,
      email: email,
      phone: phone,
      company: company,
      source: source,
      status: status ?? this.status,
      leadTemperature: leadTemperature ?? this.leadTemperature,
      value: value,
      currency: currency,
      assignedToName: assignedToName,
      notes: notes ?? this.notes,
      followUpDate: followUpDate ?? this.followUpDate,
      followUpTime: followUpTime ?? this.followUpTime,
      lastRemarkContent: lastRemarkContent ?? this.lastRemarkContent,
      createdAt: createdAt,
    );
  }

  factory LeadModel.fromJson(Map<String, dynamic> json) {
    String? assignedName;
    if (json['assignedTo'] is Map) {
      final aMap = json['assignedTo'] as Map;
      assignedName = (aMap['name'] ?? aMap['user']?['name'])?.toString();
    }

    final rawNotes = json['notes'] as List? ?? [];
    final parsedNotes = rawNotes
        .whereType<Map>()
        .map((n) => LeadNote.fromJson(Map<String, dynamic>.from(n)))
        .toList();

    final lastRemark = json['lastRemark'] is Map ? json['lastRemark'] as Map : null;
    final rawVal = json['value'];
    final parsedVal = rawVal is num
        ? rawVal.toDouble()
        : (rawVal is String ? double.tryParse(rawVal) ?? 0.0 : 0.0);

    return LeadModel(
      id: (json['_id'] ?? json['id'] ?? '').toString(),
      name: (json['name'] ?? '').toString(),
      email: (json['email'] ?? '').toString(),
      phone: (json['phone'] ?? '').toString(),
      company: (json['company'] ?? '').toString(),
      source: (json['source'] ?? 'website').toString(),
      status: (json['status'] ?? 'new').toString(),
      leadTemperature: (json['leadTemperature'] ?? 'cold').toString(),
      value: parsedVal,
      currency: (json['currency'] ?? 'INR').toString(),
      assignedToName: assignedName,
      notes: parsedNotes,
      followUpDate: json['followUpDate'] != null ? DateTime.tryParse(json['followUpDate'].toString()) : null,
      followUpTime: (json['followUpTime'] ?? '').toString(),
      lastRemarkContent: lastRemark?['content']?.toString(),
      createdAt: json['createdAt'] != null ? DateTime.tryParse(json['createdAt'].toString()) : null,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '_id': id,
      'name': name,
      'email': email,
      'phone': phone,
      'company': company,
      'source': source,
      'status': status,
      'leadTemperature': leadTemperature,
      'value': value,
      'currency': currency,
      if (followUpDate != null) 'followUpDate': followUpDate!.toIso8601String(),
      if (followUpTime.isNotEmpty) 'followUpTime': followUpTime,
    };
  }
}
