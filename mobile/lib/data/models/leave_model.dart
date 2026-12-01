class LeaveModel {
  final String id;
  final String type;
  final DateTime startDate;
  final DateTime endDate;
  final double days;
  final bool halfDay;
  final String reason;
  final String status;
  final String? comments;
  final String? rejectionReason;
  final DateTime? createdAt;

  LeaveModel({
    required this.id,
    required this.type,
    required this.startDate,
    required this.endDate,
    required this.days,
    this.halfDay = false,
    required this.reason,
    this.status = 'pending',
    this.comments,
    this.rejectionReason,
    this.createdAt,
  });

  factory LeaveModel.fromJson(Map<String, dynamic> json) {
    return LeaveModel(
      id: (json['_id'] ?? json['id'] ?? '').toString(),
      type: (json['type'] ?? 'casual').toString(),
      startDate: json['startDate'] != null
          ? DateTime.tryParse(json['startDate'].toString()) ?? DateTime.now()
          : DateTime.now(),
      endDate: json['endDate'] != null
          ? DateTime.tryParse(json['endDate'].toString()) ?? DateTime.now()
          : DateTime.now(),
      days: (json['days'] is num) ? (json['days'] as num).toDouble() : 1.0,
      halfDay: json['halfDay'] ?? false,
      reason: (json['reason'] ?? '').toString(),
      status: (json['status'] ?? 'pending').toString(),
      comments: json['comments']?.toString(),
      rejectionReason: json['rejectionReason']?.toString(),
      createdAt: json['createdAt'] != null
          ? DateTime.tryParse(json['createdAt'].toString())
          : null,
    );
  }
}

class LeaveBalanceModel {
  final double casual;
  final double sick;
  final double annual;
  final double used;
  final double total;

  LeaveBalanceModel({
    this.casual = 12,
    this.sick = 10,
    this.annual = 15,
    this.used = 0,
    this.total = 37,
  });

  double get totalRemaining {
    final rem = total - used;
    return rem >= 0 ? rem : 0;
  }

  static double _toDouble(dynamic val, [double fallback = 0.0]) {
    if (val is num) return val.toDouble();
    if (val is String) return double.tryParse(val) ?? fallback;
    return fallback;
  }

  factory LeaveBalanceModel.fromJson(Map<String, dynamic> json) {
    final data = json['data'] is Map ? Map<String, dynamic>.from(json['data']) : json;

    if (data['balances'] is Map) {
      final balances = Map<String, dynamic>.from(data['balances']);
      final casualMap = balances['casual'] is Map ? Map<String, dynamic>.from(balances['casual']) : <String, dynamic>{};
      final sickMap = balances['sick'] is Map ? Map<String, dynamic>.from(balances['sick']) : <String, dynamic>{};
      final annualMap = balances['annual'] is Map ? Map<String, dynamic>.from(balances['annual']) : <String, dynamic>{};

      final casualTotal = _toDouble(casualMap['total'], 12.0);
      final casualUsed = _toDouble(casualMap['used'], 0.0);
      final casualAvail = casualMap.containsKey('available')
          ? _toDouble(casualMap['available'], casualTotal - casualUsed)
          : (casualTotal - casualUsed).clamp(0.0, casualTotal);

      final sickTotal = _toDouble(sickMap['total'], 10.0);
      final sickUsed = _toDouble(sickMap['used'], 0.0);
      final sickAvail = sickMap.containsKey('available')
          ? _toDouble(sickMap['available'], sickTotal - sickUsed)
          : (sickTotal - sickUsed).clamp(0.0, sickTotal);

      final annualTotal = _toDouble(annualMap['total'], 15.0);
      final annualUsed = _toDouble(annualMap['used'], 0.0);
      final annualAvail = annualMap.containsKey('available')
          ? _toDouble(annualMap['available'], annualTotal - annualUsed)
          : (annualTotal - annualUsed).clamp(0.0, annualTotal);

      return LeaveBalanceModel(
        casual: casualAvail,
        sick: sickAvail,
        annual: annualAvail,
        used: casualUsed + sickUsed + annualUsed,
        total: casualTotal + sickTotal + annualTotal,
      );
    }

    double usedTotal = 0.0;
    if (data['used'] is num) {
      usedTotal = (data['used'] as num).toDouble();
    } else if (data['used'] is Map) {
      final usedMap = data['used'] as Map;
      usedTotal = _toDouble(usedMap['casual']) +
          _toDouble(usedMap['sick']) +
          _toDouble(usedMap['annual']) +
          _toDouble(usedMap['other']);
    }

    final casualVal = _toDouble(data['casual'], 12.0);
    final sickVal = _toDouble(data['sick'], 10.0);
    final annualVal = _toDouble(data['annual'], 15.0);
    final totalVal = _toDouble(data['total'], casualVal + sickVal + annualVal);

    return LeaveBalanceModel(
      casual: casualVal,
      sick: sickVal,
      annual: annualVal,
      used: usedTotal,
      total: totalVal,
    );
  }
}
